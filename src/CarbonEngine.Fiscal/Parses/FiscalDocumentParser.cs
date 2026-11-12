using CarbonEngine.Core;
using CTe.Classes;
using CTe.Utils.CTe;
using DFe.Utils;
using Microsoft.Extensions.Logging;
using NFe.Classes;
using System.IO;
using System.Linq;
using System.Text;

namespace CarbonEngine.Fiscal.Parses;

public class FiscalDocumentParser : IFiscalDocumentParser
{
    private readonly ILogger<FiscalDocumentParser> _logger;
    public FiscalDocumentParser(
        ILogger<FiscalDocumentParser> logger
    )
    {
        _logger = logger;
    }
    private TypeDocumentBR GetTypeDocumentBR(byte[] xmlBytes)
    {
        _logger.LogInformation("teste");
        var header = Encoding.UTF8.GetString(xmlBytes, 0, Math.Min(xmlBytes.Length, 300));
        var typeDocument = new TypeDocumentBR();
        if (header.Contains("<nfeProc") || header.Contains("<NFe"))
        {
            typeDocument = TypeDocumentBR.NFE55;

            // TODO: Mapear para seu objeto de retorno
        }
        else if (header.Contains("<cteProc") || header.Contains("<CTe"))
        {
            typeDocument = TypeDocumentBR.CTE57;

            // TODO: Mapear para seu objeto de retorno
        }
        return typeDocument;
    }
    public void Parse(byte[] xmlBytes)
    {
        if (xmlBytes is null || xmlBytes.Length == 0)
            return;

        // Espia apenas os primeiros 300 bytes para identificar o documento
        TypeDocumentBR typeDocument = GetTypeDocumentBR(xmlBytes);
        switch (typeDocument)
        {
            case TypeDocumentBR.CTE57:
                {
                    var xmlString = Encoding.UTF8.GetString(xmlBytes);
                    var cteProc = new cteProc().CarregarDeXmlString(xmlString);

                    var chave = cteProc?.protCTe?.infProt?.chCTe;
                    var pesoEmKg = cteProc?.CTe?.infCte?.infCTeNorm?.infCarga?.infQ?
                        .Where(q => q.cUnid == CTe.Classes.Informacoes.Tipos.cUnid.KG)
                        .Sum(q => q.qCarga) ?? 0m;

                }
                break;
            case TypeDocumentBR.NFE55:
                {
                    using var ms = new MemoryStream(xmlBytes);
                    using var reader = new StreamReader(ms, Encoding.UTF8);

                    var nfeProc = new nfeProc().CarregardeStream(reader);

                    var chave = nfeProc?.protNFe?.infProt?.chNFe;
                    var pesoBruto = nfeProc?.NFe?.infNFe?.transp?.vol?.FirstOrDefault()?.pesoB ?? 0m;
                }
                break;
        }
    }
}