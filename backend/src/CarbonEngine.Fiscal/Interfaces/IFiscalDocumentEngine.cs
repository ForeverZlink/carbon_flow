using CarbonEngine.Core;

namespace CarbonEngine.Fiscal.Interfaces;

public interface IFiscalDocumentEngine
{
    TypeDocumentBR SupportedType { get; }
    ParsedFiscalDocument? Parse(byte[] xmlBytes);
}