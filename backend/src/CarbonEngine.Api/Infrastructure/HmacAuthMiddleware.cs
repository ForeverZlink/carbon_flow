using CarbonEngine.Core.Security;
using Microsoft.AspNetCore.Mvc;

namespace CarbonEngine.Api.Infrastructure;

/// <summary>
/// Middleware leve de autenticação/integridade HMAC-SHA256 para as rotas /api/*.
/// Aceita cabeçalhos X-Timestamp e X-Signature (ou query ?ts=&amp;sig= para conexões SSE EventSource).
/// </summary>
public sealed class HmacAuthMiddleware(
    RequestDelegate next,
    IConfiguration configuration,
    ILogger<HmacAuthMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var enabled = configuration.GetValue<bool>("Security:HmacEnabled", true);
        if (!enabled)
        {
            await next(context);
            return;
        }

        // Ignora preflight CORS e rotas fora de /api (ex.: /swagger, /hubs/ingestao)
        if (HttpMethods.IsOptions(context.Request.Method) ||
            !context.Request.Path.StartsWithSegments("/api"))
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

        var timestamp = context.Request.Headers["X-Timestamp"].FirstOrDefault()
                        ?? context.Request.Query["ts"].FirstOrDefault();

        var signature = context.Request.Headers["X-Signature"].FirstOrDefault()
                        ?? context.Request.Query["sig"].FirstOrDefault();

        var path = context.Request.Path.Value ?? "/";
        var validation = HmacSignatureHelper.Validate(
            secret: secret,
            method: context.Request.Method,
            path: path,
            timestampHeader: timestamp,
            signatureHex: signature,
            maxSkewSeconds: maxSkewSeconds);

        if (!validation.IsValid)
        {
            logger.LogWarning(
                "Requisição bloqueada pelo HmacAuthMiddleware em {Method} {Path}: {Reason}",
                context.Request.Method,
                path,
                validation.ErrorMessage);

            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            context.Response.ContentType = "application/problem+json";

            var problem = new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Falha de autenticação HMAC.",
                Detail = validation.ErrorMessage
            };

            await context.Response.WriteAsJsonAsync(problem, context.RequestAborted);
            return;
        }

        await next(context);
    }
}
