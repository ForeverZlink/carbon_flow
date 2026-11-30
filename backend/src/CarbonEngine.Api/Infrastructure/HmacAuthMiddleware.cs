using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using CarbonEngine.Core.Security;
using Microsoft.AspNetCore.Mvc;

namespace CarbonEngine.Api.Infrastructure;

/// <summary>
/// Middleware de integridade e autenticidade HMAC-SHA256 para rotas /api/* e /hubs/*.
/// Suporta assinatura de Path + Query String, proteção anti-replay por X-Nonce (com descarte por TTL)
/// e verificação de integridade de payload JSON via X-Content-Sha256.
/// </summary>
public sealed class HmacAuthMiddleware(
    RequestDelegate next,
    IConfiguration configuration,
    ILogger<HmacAuthMiddleware> logger)
{
    private const int MaxTrackedNonces = 50_000;
    private const long MaxBufferedJsonBytes = 2L * 1024 * 1024; // 2 MB para payloads JSON
    private static readonly ConcurrentDictionary<string, long> SeenNonces = new(StringComparer.Ordinal);
    private static long _lastPruneUnixSeconds;

    public async Task InvokeAsync(HttpContext context)
    {
        var enabled = configuration.GetValue<bool>("Security:HmacEnabled", true);
        if (!enabled)
        {
            await next(context);
            return;
        }

        var isProtectedRoute =
            context.Request.Path.StartsWithSegments("/api") ||
            context.Request.Path.StartsWithSegments("/hubs");

        // Ignora preflight CORS e rotas públicas de documentação (/swagger)
        if (HttpMethods.IsOptions(context.Request.Method) || !isProtectedRoute)
        {
            await next(context);
            return;
        }

        var secret = configuration["Security:HmacSecret"];
        if (string.IsNullOrWhiteSpace(secret))
        {
            secret = HmacSignatureHelper.DefaultDevSecret;
        }

        var maxSkewSeconds = configuration.GetValue<int>("Security:MaxSkewSeconds", 300);

        var headerSignature = context.Request.Headers["X-Signature"].FirstOrDefault();
        var isHeaderSigned = !string.IsNullOrWhiteSpace(headerSignature);

        var timestamp = isHeaderSigned
            ? context.Request.Headers["X-Timestamp"].FirstOrDefault()
            : context.Request.Query["ts"].FirstOrDefault();

        var signature = isHeaderSigned
            ? headerSignature
            : context.Request.Query["sig"].FirstOrDefault();

        var nonce = isHeaderSigned
            ? context.Request.Headers["X-Nonce"].FirstOrDefault()
            : context.Request.Query["nonce"].FirstOrDefault();

        var bodySha256Header = isHeaderSigned
            ? context.Request.Headers["X-Content-Sha256"].FirstOrDefault()
            : null;

        // Quando assinado via cabeçalho HTTP, inclui a Query String bruta exata contra adulteração de filtros;
        // em conexões EventSource/WebSocket (?ts=&nonce=&sig=), valida o Path + nonce único.
        var signableTarget = isHeaderSigned
            ? $"{context.Request.Path.Value ?? "/"}{context.Request.QueryString.Value}"
            : (context.Request.Path.Value ?? "/");

        if (!string.IsNullOrWhiteSpace(bodySha256Header))
        {
            if (context.Request.ContentLength is > MaxBufferedJsonBytes)
            {
                await WriteUnauthorizedAsync(context, "Payload excede o limite para verificação X-Content-Sha256.");
                return;
            }

            context.Request.EnableBuffering();
            byte[] actualHashBytes;
            using (var ms = new MemoryStream())
            {
                await context.Request.Body.CopyToAsync(ms, context.RequestAborted);
                if (ms.Length > MaxBufferedJsonBytes)
                {
                    await WriteUnauthorizedAsync(context, "Payload excede o limite para verificação X-Content-Sha256.");
                    return;
                }
                actualHashBytes = SHA256.HashData(ms.GetBuffer().AsSpan(0, (int)ms.Length));
            }
            context.Request.Body.Position = 0;

            byte[] declaredHashBytes;
            try
            {
                declaredHashBytes = Convert.FromHexString(bodySha256Header.Trim());
            }
            catch (FormatException)
            {
                await WriteUnauthorizedAsync(context, "Cabeçalho X-Content-Sha256 malformado.");
                return;
            }

            if (!CryptographicOperations.FixedTimeEquals(actualHashBytes, declaredHashBytes))
            {
                logger.LogWarning(
                    "Adulteração de body detectada (X-Content-Sha256 divergente) em {Method} {Path}",
                    context.Request.Method,
                    signableTarget);
                await WriteUnauthorizedAsync(context, "Integridade do corpo da requisição inválida (X-Content-Sha256 divergente).");
                return;
            }
        }

        var nowUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var validation = HmacSignatureHelper.Validate(
            secret: secret,
            method: context.Request.Method,
            path: signableTarget,
            timestampHeader: timestamp,
            signatureHex: signature,
            nowUnixSeconds: nowUnix,
            maxSkewSeconds: maxSkewSeconds,
            nonce: nonce,
            bodySha256: bodySha256Header);

        if (!validation.IsValid)
        {
            logger.LogWarning(
                "Requisição bloqueada pelo HmacAuthMiddleware em {Method} {Path}: {Reason}",
                context.Request.Method,
                signableTarget,
                validation.ErrorMessage);

            await WriteUnauthorizedAsync(context, validation.ErrorMessage);
            return;
        }

        // Proteção anti-replay para requisições que enviam X-Nonce / ?nonce= (ex.: SPA e SSE one-time token)
        // Exceto reconexão interna de transporte SignalR no mesmo id se não usar nonce novo
        if (!string.IsNullOrWhiteSpace(nonce) && !context.Request.Path.StartsWithSegments("/hubs"))
        {
            PruneExpiredNoncesIfNeeded(nowUnix);
            var cleanNonce = nonce.Trim();
            if (cleanNonce.Length > 128 || !SeenNonces.TryAdd(cleanNonce, nowUnix + maxSkewSeconds + 30))
            {
                logger.LogWarning(
                    "Replay bloqueado pelo HmacAuthMiddleware (nonce reutilizado) em {Method} {Path}",
                    context.Request.Method,
                    signableTarget);
                await WriteUnauthorizedAsync(context, "Assinatura já utilizada (replay bloqueado por X-Nonce).");
                return;
            }
        }

        await next(context);
    }

    private static void PruneExpiredNoncesIfNeeded(long nowUnix)
    {
        var lastPrune = Interlocked.Read(ref _lastPruneUnixSeconds);
        if (nowUnix - lastPrune < 30 && SeenNonces.Count < MaxTrackedNonces)
        {
            return;
        }

        if (Interlocked.CompareExchange(ref _lastPruneUnixSeconds, nowUnix, lastPrune) != lastPrune)
        {
            return;
        }

        foreach (var kvp in SeenNonces)
        {
            if (kvp.Value <= nowUnix)
            {
                SeenNonces.TryRemove(kvp.Key, out _);
            }
        }

        if (SeenNonces.Count > MaxTrackedNonces)
        {
            SeenNonces.Clear();
        }
    }

    private static async Task WriteUnauthorizedAsync(HttpContext context, string? detail)
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        context.Response.ContentType = "application/problem+json";

        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status401Unauthorized,
            Title = "Falha de autenticação HMAC.",
            Detail = detail
        };

        await context.Response.WriteAsJsonAsync(problem, context.RequestAborted);
    }
}
