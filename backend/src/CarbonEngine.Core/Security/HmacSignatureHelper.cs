using System.Security.Cryptography;
using System.Text;

namespace CarbonEngine.Core.Security;

public readonly record struct HmacValidationResult(bool IsValid, string? ErrorMessage = null);

/// <summary>
/// Utilitário de assinatura e verificação HMAC-SHA256 com proteção anti-replay (janela temporal + nonce opcional),
/// integridade de Query String / JSON Body (SHA-256 opcional) e comparação em tempo constante.
/// Formatos canônicos:
/// - Básico (legado/CLI): "{METHOD_UPPER}\n{PATH_AND_QUERY}\n{TIMESTAMP_UNIX}"
/// - Estendido (SPA/anti-replay): "{METHOD_UPPER}\n{PATH_AND_QUERY}\n{TIMESTAMP_UNIX}\n{NONCE}\n{BODY_SHA256_LOWER}"
/// </summary>
public static class HmacSignatureHelper
{
    public const string DefaultDevSecret = "carbonflow-hmac-secret-2026-v1";

    public static string BuildCanonicalPayload(
        string method,
        string path,
        string timestamp,
        string? nonce = null,
        string? bodySha256 = null)
    {
        var cleanMethod = (method ?? "GET").Trim().ToUpperInvariant();
        var cleanPath = string.IsNullOrWhiteSpace(path) ? "/" : path.Trim();
        var cleanTs = timestamp.Trim();
        var cleanNonce = nonce?.Trim() ?? string.Empty;
        var cleanBodyHash = bodySha256?.Trim().ToLowerInvariant() ?? string.Empty;

        if (cleanNonce.Length == 0 && cleanBodyHash.Length == 0)
        {
            return $"{cleanMethod}\n{cleanPath}\n{cleanTs}";
        }

        return $"{cleanMethod}\n{cleanPath}\n{cleanTs}\n{cleanNonce}\n{cleanBodyHash}";
    }

    public static byte[] ComputeSignatureBytes(
        string secret,
        string method,
        string path,
        string timestamp,
        string? nonce = null,
        string? bodySha256 = null)
    {
        var payload = BuildCanonicalPayload(method, path, timestamp, nonce, bodySha256);
        return HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(secret),
            Encoding.UTF8.GetBytes(payload));
    }

    public static string ComputeSignatureHex(
        string secret,
        string method,
        string path,
        string timestamp,
        string? nonce = null,
        string? bodySha256 = null)
    {
        var bytes = ComputeSignatureBytes(secret, method, path, timestamp, nonce, bodySha256);
        return Convert.ToHexStringLower(bytes);
    }

    public static HmacValidationResult Validate(
        string secret,
        string method,
        string path,
        string? timestampHeader,
        string? signatureHex,
        long? nowUnixSeconds = null,
        int maxSkewSeconds = 300,
        string? nonce = null,
        string? bodySha256 = null)
    {
        if (string.IsNullOrWhiteSpace(timestampHeader) || string.IsNullOrWhiteSpace(signatureHex))
        {
            return new HmacValidationResult(false, "Cabeçalhos de autenticação HMAC (X-Timestamp / X-Signature) ausentes.");
        }

        if (!long.TryParse(timestampHeader.Trim(), out var requestUnixSeconds))
        {
            return new HmacValidationResult(false, "Formato de X-Timestamp inválido.");
        }

        var currentUnix = nowUnixSeconds ?? DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        if (Math.Abs(currentUnix - requestUnixSeconds) > maxSkewSeconds)
        {
            return new HmacValidationResult(false, "Assinatura HMAC expirada (fora da janela anti-replay permitida).");
        }

        byte[] providedBytes;
        try
        {
            providedBytes = Convert.FromHexString(signatureHex.Trim());
        }
        catch (FormatException)
        {
            return new HmacValidationResult(false, "Assinatura X-Signature malformada (hexadecimal inválido).");
        }

        var expectedBytes = ComputeSignatureBytes(secret, method, path, timestampHeader.Trim(), nonce, bodySha256);

        if (!CryptographicOperations.FixedTimeEquals(expectedBytes, providedBytes))
        {
            return new HmacValidationResult(false, "Assinatura HMAC inválida.");
        }

        return new HmacValidationResult(true);
    }
}
