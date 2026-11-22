using System.Text.RegularExpressions;

namespace CarbonEngine.Core.Security;

public readonly record struct AccessKeyValidationResult(
    bool IsValid,
    string? ErrorMessage,
    int? ExpectedCheckDigit = null,
    int? FoundCheckDigit = null,
    string? IssuerCnpj = null,
    string? UfCode = null,
    int? Model = null);

/// <summary>
/// Validador oficial SEFAZ de Chave de Acesso (44 dígitos numéricos, Módulo 11 com pesos cíclicos de 2 a 9)
/// e utilitário de mascaramento LGPD.
/// </summary>
public static partial class SefazAccessKeyValidator
{
    [GeneratedRegex(@"\b\d{44}\b")]
    private static partial Regex RawKey44Regex();

    public static AccessKeyValidationResult Validate(string? rawKey)
    {
        if (string.IsNullOrWhiteSpace(rawKey))
        {
            return new AccessKeyValidationResult(false, "Chave de acesso ausente ou vazia.");
        }

        var trimmed = rawKey.Trim();
        if (trimmed.Length != 44 || !trimmed.All(char.IsAsciiDigit))
        {
            return new AccessKeyValidationResult(
                false,
                $"A chave de acesso deve conter exatamente 44 dígitos numéricos (recebido: {trimmed.Length}).");
        }

        var span = trimmed.AsSpan();
        int expectedDv = CalculateModulo11CheckDigit(span[..43]);
        int foundDv = span[43] - '0';
        string ufCode = trimmed[..2];
        string issuerCnpj = trimmed[6..20];
        int.TryParse(span[20..22], out int model);

        if (foundDv != expectedDv)
        {
            return new AccessKeyValidationResult(
                IsValid: false,
                ErrorMessage: $"Dígito verificador (DV Módulo 11 SEFAZ) inválido: encontrado {foundDv}, esperado {expectedDv}.",
                ExpectedCheckDigit: expectedDv,
                FoundCheckDigit: foundDv,
                IssuerCnpj: issuerCnpj,
                UfCode: ufCode,
                Model: model);
        }

        return new AccessKeyValidationResult(
            IsValid: true,
            ErrorMessage: null,
            ExpectedCheckDigit: expectedDv,
            FoundCheckDigit: foundDv,
            IssuerCnpj: issuerCnpj,
            UfCode: ufCode,
            Model: model);
    }

    public static bool IsValid(string? rawKey) => Validate(rawKey).IsValid;

    public static int CalculateModulo11CheckDigit(ReadOnlySpan<char> key43)
    {
        if (key43.Length != 43)
            throw new ArgumentException("A base da chave deve conter exatamente 43 dígitos.", nameof(key43));

        int sum = 0;
        int weight = 2;

        for (int i = 42; i >= 0; i--)
        {
            int digit = key43[i] - '0';
            sum += digit * weight;
            weight = weight == 9 ? 2 : weight + 1;
        }

        int remainder = sum % 11;
        return remainder < 2 ? 0 : 11 - remainder;
    }

    /// <summary>
    /// Mascara a chave de 44 dígitos para listagens paginadas e logs estruturados (ex: "352603...41209831").
    /// </summary>
    public static string MaskAccessKey(string? accessKey)
    {
        if (string.IsNullOrWhiteSpace(accessKey))
            return "—";

        var digits = new string(accessKey.Where(char.IsAsciiDigit).ToArray());
        if (digits.Length < 16)
            return "***";

        return $"{digits[..6]}...{digits[^8..]}";
    }

    /// <summary>
    /// Sanitiza mensagens de log/erro substituindo quaisquer chaves de 44 dígitos pela versão mascarada.
    /// </summary>
    public static string MaskKeysInText(string? text)
    {
        if (string.IsNullOrEmpty(text))
            return string.Empty;

        return RawKey44Regex().Replace(text, m => MaskAccessKey(m.Value));
    }
}

