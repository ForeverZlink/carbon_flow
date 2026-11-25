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
/// Validador estrutural de Chave de Acesso SEFAZ (44 dígitos numéricos, Módulo 11 + consistência contra tags internas do XML)
/// e utilitário de mascaramento LGPD.
/// </summary>
public static partial class SefazAccessKeyValidator
{
    private static readonly IReadOnlyDictionary<string, string> UfToIbgeCode =
        new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["RO"] = "11", ["AC"] = "12", ["AM"] = "13", ["RR"] = "14", ["PA"] = "15", ["AP"] = "16", ["TO"] = "17",
            ["MA"] = "21", ["PI"] = "22", ["CE"] = "23", ["RN"] = "24", ["PB"] = "25", ["PE"] = "26", ["AL"] = "27",
            ["SE"] = "28", ["BA"] = "29", ["MG"] = "31", ["ES"] = "32", ["RJ"] = "33", ["SP"] = "35",
            ["PR"] = "41", ["SC"] = "42", ["RS"] = "43", ["MS"] = "50", ["MT"] = "51", ["GO"] = "52", ["DF"] = "53"
        };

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
                ErrorMessage: $"Dígito verificador (DV Módulo 11) inválido: encontrado {foundDv}, esperado {expectedDv}.",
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

    /// <summary>
    /// Validação estrutural estendida: além do DV Módulo 11, confere se os segmentos internos da chave
    /// (cUF [0..2], AAMM [2..6], CNPJ [6..20], mod [20..22] e nNF [25..34]) batem com os campos do XML.
    /// </summary>
    public static AccessKeyValidationResult ValidateStructuralConsistency(
        string? rawKey,
        string? issuerUf,
        DateTimeOffset? dhEmi,
        string? issuerCnpjCpf,
        int expectedModel = 55,
        long? nNF = null)
    {
        var mod11 = Validate(rawKey);
        if (!mod11.IsValid)
            return mod11;

        var key = rawKey!.Trim();
        var keyUf = key[..2];
        var keyAamm = key[2..6];
        var keyCnpj = key[6..20];
        int.TryParse(key.AsSpan(20, 2), out int keyModel);
        long.TryParse(key.AsSpan(25, 9), out long keyNnf);

        if (!string.IsNullOrWhiteSpace(issuerUf))
        {
            var trimmedUf = issuerUf.Trim();
            var expectedUfCode = trimmedUf.Length == 2 && char.IsAsciiDigit(trimmedUf[0])
                ? trimmedUf
                : (UfToIbgeCode.TryGetValue(trimmedUf, out var mapped) ? mapped : null);

            if (expectedUfCode is not null && !string.Equals(keyUf, expectedUfCode, StringComparison.Ordinal))
            {
                return mod11 with
                {
                    IsValid = false,
                    ErrorMessage = $"Inconsistência estrutural na chave: UF da chave ({keyUf}) difere da UF do emitente no XML ({trimmedUf}/{expectedUfCode})."
                };
            }
        }

        if (expectedModel > 0 && keyModel != expectedModel)
        {
            return mod11 with
            {
                IsValid = false,
                ErrorMessage = $"Inconsistência estrutural na chave: modelo na chave ({keyModel}) difere do documento XML ({expectedModel})."
            };
        }

        if (!string.IsNullOrWhiteSpace(issuerCnpjCpf))
        {
            var cleanDoc = new string(issuerCnpjCpf.Where(char.IsAsciiDigit).ToArray());
            if (cleanDoc.Length == 14 && !string.Equals(keyCnpj, cleanDoc, StringComparison.Ordinal))
            {
                return mod11 with
                {
                    IsValid = false,
                    ErrorMessage = $"Inconsistência estrutural na chave: CNPJ na chave ({keyCnpj}) difere do <emit><CNPJ> do XML ({cleanDoc})."
                };
            }
        }

        if (nNF is > 0 && keyNnf != nNF.Value)
        {
            return mod11 with
            {
                IsValid = false,
                ErrorMessage = $"Inconsistência estrutural na chave: nNF na chave ({keyNnf}) difere da tag <nNF> do XML ({nNF.Value})."
            };
        }

        if (dhEmi.HasValue && dhEmi.Value.Year >= 2006)
        {
            var brtTime = dhEmi.Value.ToOffset(TimeSpan.FromHours(-3));
            var expectedAammBrt = $"{brtTime.Year % 100:D2}{brtTime.Month:D2}";
            var expectedAammUtc = $"{dhEmi.Value.UtcDateTime.Year % 100:D2}{dhEmi.Value.UtcDateTime.Month:D2}";
            if (!string.Equals(keyAamm, expectedAammBrt, StringComparison.Ordinal) &&
                !string.Equals(keyAamm, expectedAammUtc, StringComparison.Ordinal))
            {
                return mod11 with
                {
                    IsValid = false,
                    ErrorMessage = $"Inconsistência estrutural na chave: competência AAMM na chave ({keyAamm}) difere de <dhEmi> ({expectedAammBrt})."
                };
            }
        }

        return mod11;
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

