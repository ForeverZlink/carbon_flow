using CarbonEngine.Core;
using CarbonEngine.Core.Security;
using CarbonEngine.Fiscal.Interfaces;
using Microsoft.Extensions.Logging;
using NFe.Classes;
using NFe.Classes.Informacoes.Destinatario;
using NFe.Classes.Informacoes.Emitente;
using NFe.Classes.Informacoes.Identificacao;
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Xml.Linq;

namespace CarbonEngine.Fiscal.Engine
{
    internal sealed class NFE55Engine(ILogger<NFE55Engine> logger) : IFiscalDocumentEngine
    {
        public TypeDocumentBR SupportedType => TypeDocumentBR.NFE55;

        public ParsedFiscalDocument Parse(byte[] xmlBytes)
        {
            if (xmlBytes is null || xmlBytes.Length == 0)
            {
                logger.LogWarning("Payload XML vazio recebido na NFE55Engine.");
                return new FailedFiscalDocument(
                    SupportedType,
                    FiscalParseStatus.EmptyPayload,
                    ProcessingMessage: "Arquivo XML vazio.",
                    ErrorMessage: "Payload XML nulo ou com 0 bytes recebido na NFE55Engine.");
            }

            nfeProc? nfeProc;
            string xmlString;
            try
            {
                xmlString = Encoding.UTF8.GetString(xmlBytes).TrimStart('\uFEFF');
                nfeProc = new nfeProc().CarregarDeXmlString(xmlString);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Falha ao desserializar o XML de NF-e 55 ({ByteCount} bytes).", xmlBytes.Length);
                return new FailedFiscalDocument(
                    SupportedType,
                    FiscalParseStatus.DeserializationError,
                    ProcessingMessage: "XML inválido ou corrompido.",
                    ErrorMessage: $"Erro de desserialização ({xmlBytes.Length} bytes): {ex.Message}");
            }

            var infNFe = nfeProc?.NFe?.infNFe;
            if (infNFe is null)
            {
                logger.LogWarning("Estrutura infNFe ausente ou inválida. Abortando extração.");
                return new FailedFiscalDocument(
                    SupportedType,
                    FiscalParseStatus.InvalidStructure,
                    ProcessingMessage: "Estrutura da NF-e inválida.",
                    ErrorMessage: "Tag raiz <infNFe> ausente ou nula após desserialização.");
            }

            var ide = infNFe.ide;
            if (ide is null)
            {
                logger.LogWarning("Tag <ide> não encontrada na NF-e.");
                return new FailedFiscalDocument(
                    SupportedType,
                    FiscalParseStatus.InvalidStructure,
                    ProcessingMessage: "Identificação da NF-e ausente.",
                    ErrorMessage: "Tag <ide> não encontrada dentro de <infNFe>.");
            }

            var infProt = nfeProc?.protNFe?.infProt;
            int? cStat = infProt?.cStat;

            var accessKey = infProt?.chNFe
                            ?? infNFe.Id?.Replace("NFe", string.Empty, StringComparison.OrdinalIgnoreCase)
                            ?? string.Empty;

            var emit = ExtractEmit(infNFe.emit);
            var dest = ExtractDest(infNFe.dest);
            var volumes = ExtractVolumes(nfeProc!);
            var items = ExtractProducts(nfeProc!, xmlString);
            var referencedKeys = ExtractReferencedNfeKeys(ide.NFref, items);

            int modFrete = (int)(infNFe.transp?.modFrete ?? 0);

            var dhEmi = !string.IsNullOrWhiteSpace(ide.ProxyDhEmi) &&
                    DateTimeOffset.TryParse(ide.ProxyDhEmi, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var parsedEmi)
            ? parsedEmi.ToUniversalTime()
            : (ide.dhEmi.Year > 1900 ? ide.dhEmi.ToUniversalTime() : DateTimeOffset.UtcNow);

            var status = FiscalParseStatus.Success;
            string? processingMessage = "NF-e 55 validada estruturalmente (cStat 100/150).";
            string? errorMessage = null;

            if (cStat is not (100 or 150))
            {
                status = FiscalParseStatus.IgnoredDocumentType;
                processingMessage = $"NF-e ignorada (cStat {cStat?.ToString() ?? "N/A"}).";
                errorMessage = $"NF-e {ide.nNF} não autorizada: cStat={cStat?.ToString() ?? "N/A"} ({infProt?.xMotivo ?? "Sem protocolo"}).";
                logger.LogWarning("{Err}", errorMessage);
            }
            else if (string.IsNullOrWhiteSpace(accessKey))
            {
                status = FiscalParseStatus.InvalidStructure;
                processingMessage = "Chave de acesso ausente.";
                errorMessage = $"Chave de acesso não encontrada no protNFe nem no atributo Id da NF-e {ide.nNF}.";
                logger.LogWarning("{Err}", errorMessage);
            }
            else
            {
                var keyCheck = SefazAccessKeyValidator.ValidateStructuralConsistency(
                    accessKey,
                    emit.UF,
                    dhEmi,
                    emit.CnpjCpf,
                    expectedModel: 55,
                    nNF: ide.nNF);

                if (!keyCheck.IsValid)
                {
                    status = FiscalParseStatus.InvalidStructure;
                    processingMessage = "Inconsistência estrutural na chave de 44 dígitos.";
                    errorMessage = keyCheck.ErrorMessage;
                    logger.LogWarning("Falha de validação estrutural na NF-e {NumeroNF}: {Err}", ide.nNF, errorMessage);
                }
            }

            DateTimeOffset? dhSaiEnt = null;
            if (!string.IsNullOrWhiteSpace(ide.ProxydhSaiEnt) &&
                DateTimeOffset.TryParse(ide.ProxydhSaiEnt, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var parsedSaiEnt))
            {
                dhSaiEnt = parsedSaiEnt.ToUniversalTime();
            }
            else if (ide.dhSaiEnt.HasValue && ide.dhSaiEnt.Value.Year > 1900)
            {
                dhSaiEnt = ide.dhSaiEnt.Value.ToUniversalTime();
            }
            var parsedNfe = new ParsedNfe55(
                AccessKey: accessKey,
                natOp: ide.natOp ?? string.Empty,
                nNF: ide.nNF,
                dhEmi: dhEmi,
                dhSaiEnt: dhSaiEnt,
                emit: emit,
                dest: dest,
                modFrete: modFrete,
                vol: volumes,
                prod: items,
                finNFe: (int)ide.finNFe,
                infCpl: infNFe.infAdic?.infCpl ?? string.Empty,
                infAdFisco: infNFe.infAdic?.infAdFisco ?? string.Empty,
                cStat: cStat ?? 0,
                ChavesNFeReferenciadas: referencedKeys,
                Status: status,
                ProcessingMessage: processingMessage,
                ErrorMessage: errorMessage
            );

            if (status == FiscalParseStatus.Success)
            {
                logger.LogInformation(
                    "NF-e {NumeroNF} (Chave: {ChaveNFe}, finNFe: {FinNFe}, cStat: {CStat}) processada. Itens: {QtdItens}, Volumes: {QtdVol}, Refs: {QtdRefs}.",
                    parsedNfe.nNF,
                    parsedNfe.AccessKey,
                    parsedNfe.finNFe,
                    parsedNfe.cStat,
                    items.Count,
                    volumes.Count,
                    referencedKeys.Count);
            }

            return parsedNfe;
        }

        private static IReadOnlyList<string> ExtractReferencedNfeKeys(
            IEnumerable<NFref>? nfRefList,
            IReadOnlyList<NfeItemRaw> items)
        {
            var headerRefs = nfRefList?
                .Where(r => !string.IsNullOrWhiteSpace(r.refNFe))
                .Select(r => r.refNFe.Trim())
                ?? [];

            var itemDfeRefs = items
                .Where(i => !string.IsNullOrWhiteSpace(i.refNfeKey))
                .Select(i => i.refNfeKey!.Trim());

            return headerRefs
                .Concat(itemDfeRefs)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
        }

        private static NfeActorRaw ExtractEmit(emit? emitXml)
        {
            if (emitXml is null)
                return new NfeActorRaw(null, null, null, null, null, null, null);

            var ender = emitXml.enderEmit;
            return new NfeActorRaw(
                CnpjCpf: emitXml.CNPJ ?? emitXml.CPF,
                xNome: emitXml.xNome,
                cMun: ender?.cMun.ToString(),
                xMun: ender?.xMun,
                UF: ender?.UF.ToString(),
                CEP: ender?.CEP,
                xPais: ender?.xPais
            );
        }

        private static NfeActorRaw? ExtractDest(dest? destXml)
        {
            if (destXml is null) return null;

            var ender = destXml.enderDest;
            return new NfeActorRaw(
                CnpjCpf: destXml.CNPJ ?? destXml.CPF ?? destXml.idEstrangeiro,
                xNome: destXml.xNome,
                cMun: ender?.cMun.ToString(),
                xMun: ender?.xMun,
                UF: ender?.UF.ToString(),
                CEP: ender?.CEP,
                xPais: ender?.xPais
            );
        }

        private static List<NfeVolRaw> ExtractVolumes(nfeProc nfeProc)
        {
            var volList = nfeProc.NFe?.infNFe?.transp?.vol;
            if (volList is null || volList.Count == 0)
                return [];

            var result = new List<NfeVolRaw>(volList.Count);
            foreach (var v in volList)
            {
                result.Add(new NfeVolRaw(
                    qVol: v.qVol,
                    esp: v.esp,
                    pesoL: v.pesoL,
                    pesoB: v.pesoB
                ));
            }

            return result;
        }

        private List<NfeItemRaw> ExtractProducts(nfeProc nfeProc, string xmlString)
        {
            var detList = nfeProc.NFe?.infNFe?.det;
            if (detList is null || detList.Count == 0)
            {
                logger.LogWarning("Nenhum item (<det>) encontrado na NF-e.");
                return [];
            }

            var extrasByItem = ExtractItemXmlExtras(xmlString);
            var listItemRaw = new List<NfeItemRaw>(detList.Count);

            foreach (var item in detList)
            {
                var prod = item.prod;
                if (prod is null)
                {
                    logger.LogWarning("Item nItem={NumeroItem} sem tag <prod>. Ignorando.", item.nItem);
                    continue;
                }

                extrasByItem.TryGetValue(item.nItem, out var itemExtras);

                listItemRaw.Add(new NfeItemRaw(
                    cProd: prod.cProd ?? string.Empty,
                    NCM: prod.NCM ?? string.Empty,
                    xProd: prod.xProd ?? string.Empty,
                    CFOP: prod.CFOP,
                    uCom: prod.uCom ?? string.Empty,
                    qCom: prod.qCom,
                    vProd: prod.vProd,
                    cEAN: prod.cEAN,
                    det: item.nItem,
                    vDesc: prod.vDesc ?? 0m,
                    vFrete: prod.vFrete ?? 0m,
                    vSeg: prod.vSeg ?? 0m,
                    vOutro: prod.vOutro ?? 0m,
                    vIpi: itemExtras.VIpi,
                    vIcmsSt: itemExtras.VIcmsSt,
                    refNfeKey: itemExtras.RefNfeKey,
                    refNfeItem: itemExtras.RefNfeItem
                ));
            }

            return listItemRaw;
        }

        private readonly record struct DetXmlExtras(
            decimal VIpi,
            decimal VIcmsSt,
            string? RefNfeKey,
            int? RefNfeItem);

        /// <summary>
        /// Extrai campos estendidos de cada &lt;det nItem="..."&gt; diretamente do XML (incluindo o grupo
        /// &lt;DFeReferenciado&gt;&lt;chaveAcesso&gt;...&lt;/chaveAcesso&gt;&lt;nItem&gt;...&lt;/nItem&gt;&lt;/DFeReferenciado&gt; da NT 2025.002
        /// e tributos IPI/ICMS-ST para rateio líquido).
        /// </summary>
        private static Dictionary<int, DetXmlExtras> ExtractItemXmlExtras(string xmlString)
        {
            var dict = new Dictionary<int, DetXmlExtras>();
            try
            {
                var doc = XDocument.Parse(xmlString);
                foreach (var detEl in doc.Descendants().Where(e => e.Name.LocalName == "det"))
                {
                    var nItemAttr = detEl.Attribute("nItem")?.Value;
                    if (!int.TryParse(nItemAttr, out var nItem))
                        continue;

                    decimal vIpi = 0m, vIcmsSt = 0m;
                    var impostoEl = detEl.Elements().FirstOrDefault(e => e.Name.LocalName == "imposto");
                    if (impostoEl is not null)
                    {
                        vIpi = ParseFirstElementDecimal(impostoEl, "vIPI");
                        vIcmsSt = ParseFirstElementDecimal(impostoEl, "vICMSST");
                    }

                    string? refKey = null;
                    int? refItem = null;
                    var dfeRefEl = detEl
                        .Descendants()
                        .FirstOrDefault(e => e.Name.LocalName.Equals("DFeReferenciado", StringComparison.OrdinalIgnoreCase));

                    if (dfeRefEl is not null)
                    {
                        var rawKey = dfeRefEl
                            .Elements()
                            .FirstOrDefault(e => e.Name.LocalName.Equals("chaveAcesso", StringComparison.OrdinalIgnoreCase))
                            ?.Value;

                        if (!string.IsNullOrWhiteSpace(rawKey))
                        {
                            var cleanDigits = new string(rawKey.Where(char.IsAsciiDigit).ToArray());
                            refKey = cleanDigits.Length > 0 ? cleanDigits : rawKey.Trim();
                        }

                        var rawRefItem = dfeRefEl
                            .Elements()
                            .FirstOrDefault(e => e.Name.LocalName.Equals("nItem", StringComparison.OrdinalIgnoreCase))
                            ?.Value;

                        if (!string.IsNullOrWhiteSpace(rawRefItem) &&
                            int.TryParse(rawRefItem.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsedRefItem) &&
                            parsedRefItem > 0)
                        {
                            refItem = parsedRefItem;
                        }
                    }

                    dict[nItem] = new DetXmlExtras(vIpi, vIcmsSt, refKey, refItem);
                }
            }
            catch
            {
                // Ignora silenciosamente falha auxiliar mantendo defaults
            }

            return dict;
        }

        private static decimal ParseFirstElementDecimal(XElement parent, string localName)
        {
            var raw = parent.Descendants().FirstOrDefault(e => e.Name.LocalName == localName)?.Value;
            return !string.IsNullOrWhiteSpace(raw) &&
                   decimal.TryParse(raw.Trim(), NumberStyles.Any, CultureInfo.InvariantCulture, out var val)
                ? val
                : 0m;
        }
    }
}