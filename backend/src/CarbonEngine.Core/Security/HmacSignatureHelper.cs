using System.Security.Cryptography;
using System.Text;

namespace CarbonEngine.Core.Security;

public readonly record struct HmacValidationResult(bool IsValid, string? ErrorMessage = null);

/// <summary>
/// Utilitário de assinatura e verificação HMAC-SHA256 com proteção anti-replay (janela de tempo)
/// e comparação em tempo constante (CryptographicOperations.FixedTimeEquals).
/// Formato canônico: "{METHOD_UPPER}\n{PATH}\n{TIMESTAMP_UNIX}"
/// </summary>
public static class HmacSignatureHelper
{
    public const string DefaultDevSecret = "carbonflow-hmac-secret-2026-v1";

    public static string BuildCanonicalPayload(string method, string path, string timestamp)
    {
        var cleanMethod = (method ?? "GET").Trim().ToUpperInvariant();
        var cleanPath = string.IsNullOrWhiteSpace(path) ? "/" : path.Trim();
        return $"{cleanMethod}\n{cleanPath}\n{timestamp.Trim()}";
    }

    public static byte[] ComputeSignatureBytes(string secret, string method, string path, string timestamp)
    {
        var payload = BuildCanonicalPayload(method, path, timestamp);
        return HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(secret),
            Encoding.UTF8.GetBytes(payload));
    }

    public static string ComputeSignatureHex(string secret, string method, string path, string timestamp)
    {
        var bytes = ComputeSignatureBytes(secret, method, path, timestamp);
        return Convert.ToHexStringLower(bytes);
    }

    public static HmacValidationResult Validate(
        string secret,
        string method,
        string path,
        string? timestampHeader,
        string? signatureHex,
        long? nowUnixSeconds = null,
        int maxSkewSeconds = 300)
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

        var expectedBytes = ComputeSignatureBytes(secret, method, path, timestampHeader.Trim());

        if (!CryptographicOperations.FixedTimeEquals(expectedBytes, providedBytes))
        {
            return new HmacValidationResult(false, "Assinatura HMAC inválida.");
        }

        return new HmacValidationResult(true);
    }
}
