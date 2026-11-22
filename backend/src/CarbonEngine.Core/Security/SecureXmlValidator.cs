using System.Text;
using System.Text.RegularExpressions;
using System.Xml;

namespace CarbonEngine.Core.Security;

public readonly record struct XmlSecurityCheckResult(bool IsSafe, string? ErrorMessage);

/// <summary>
/// Proteção contra XXE (XML External Entity) e XML Bomb / DoS (OWASP) na leitura de XMLs fiscais.
/// </summary>
public static partial class SecureXmlValidator
{
    public const long MaxCharactersPerXml = 5_000_000; // 5 MB por XML

    [GeneratedRegex(@"<Signature\b[^>]*>[\s\S]*?</Signature>", RegexOptions.IgnoreCase)]
    private static partial Regex XmlSignatureRegex();

    public static XmlReaderSettings CreateSecureReaderSettings() => new()
    {
        DtdProcessing = DtdProcessing.Prohibit,
        XmlResolver = null,
        MaxCharactersInDocument = MaxCharactersPerXml,
        MaxCharactersFromEntities = 0,
        IgnoreComments = true,
        IgnoreProcessingInstructions = true,
        Async = false
    };

    public static XmlSecurityCheckResult ValidateXmlPayload(byte[]? xmlBytes)
    {
        if (xmlBytes is null || xmlBytes.Length == 0)
            return new XmlSecurityCheckResult(false, "Payload XML vazio.");

        if (xmlBytes.Length > MaxCharactersPerXml)
            return new XmlSecurityCheckResult(false, $"Documento XML excede o limite de {MaxCharactersPerXml:N0} bytes.");

        try
        {
            using var ms = new MemoryStream(xmlBytes, writable: false);
            var settings = CreateSecureReaderSettings();
            using var reader = XmlReader.Create(ms, settings);

            while (reader.Read())
            {
                // Percorre o stream garantindo ausência de DTD/XXE e limite de caracteres
            }

            return new XmlSecurityCheckResult(true, null);
        }
        catch (XmlException ex)
        {
            return new XmlSecurityCheckResult(false, $"Violação estrutural ou de segurança no XML (XXE/DTD proibido): {ex.Message}");
        }
    }

    /// <summary>
    /// Remove blocos de assinatura digital e dados sensíveis desnecessários para exibição segura em inspeção.
    /// </summary>
    public static string SanitizeXmlForInspection(string? rawXml)
    {
        if (string.IsNullOrWhiteSpace(rawXml))
            return string.Empty;

        return XmlSignatureRegex().Replace(rawXml.Trim(), "<!-- Assinatura Digital Omitida (LGPD/Segurança) -->");
    }
}

