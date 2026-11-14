using CarbonEngine.Core;

namespace CarbonEngine.Fiscal;

internal interface IFiscalDocumentEngine
{
    TypeDocumentBR SupportedType { get; }
    ParsedFiscalDocument? Parse(byte[] xmlBytes);
}