using CarbonEngine.Core;
using CarbonEngine.Fiscal.Interfaces;
using Microsoft.Extensions.Logging;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using CarbonEngine.Fiscal;
namespace CarbonEngine.Fiscal.Parses;

public sealed class FiscalDocumentParser : IFiscalDocumentParser
{
    private readonly ILogger<FiscalDocumentParser> _logger;
    private readonly IReadOnlyDictionary<TypeDocumentBR, IFiscalDocumentEngine> _engines;

    public FiscalDocumentParser(
        ILogger<FiscalDocumentParser> logger,
        IEnumerable<IFiscalDocumentEngine> engines)
    {
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
        _engines = engines.ToDictionary(e => e.SupportedType);
    }

    public ParsedFiscalDocument? Parse(byte[] xmlBytes)
    {
        if (xmlBytes is null || xmlBytes.Length == 0)
        {
            _logger.LogWarning("Payload XML vazio recebido no FiscalDocumentParser.");
            return null;
        }

        var typeDocument = GetTypeDocumentBR(xmlBytes);

        if (!_engines.TryGetValue(typeDocument, out var engine))
        {
            _logger.LogWarning("Tipo de documento fiscal não suportado ou não identificado ({DocumentType}).", typeDocument);
            return null;
        }

        return engine.Parse(xmlBytes);
    }

    private static TypeDocumentBR GetTypeDocumentBR(byte[] xmlBytes)
    {
        // 512 bytes garante leitura da tag raiz mesmo com BOM + cabeçalho <?xml encoding="utf-8"?> longo
        var header = Encoding.UTF8.GetString(xmlBytes, 0, Math.Min(xmlBytes.Length, 512));

        if (header.Contains("<nfeProc", StringComparison.OrdinalIgnoreCase) ||
            header.Contains("<NFe", StringComparison.OrdinalIgnoreCase))
        {
            return TypeDocumentBR.NFE55;
        }

        if (header.Contains("<cteProc", StringComparison.OrdinalIgnoreCase) ||
            header.Contains("<CTe", StringComparison.OrdinalIgnoreCase))
        {
            return TypeDocumentBR.CTE57;
        }

        return default; // Ou TypeDocumentBR.Unknown, se você tiver esse valor no enum
    }
}