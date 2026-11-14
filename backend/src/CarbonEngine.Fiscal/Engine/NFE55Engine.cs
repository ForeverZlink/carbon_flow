using CarbonEngine.Core;
using CarbonEngine.Fiscal.Interfaces;
using Microsoft.Extensions.Logging;
using NFe.Classes;
using NFe.Classes.Informacoes.Destinatario;
using NFe.Classes.Informacoes.Emitente;
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

namespace CarbonEngine.Fiscal.Engine
{
    internal sealed class NFE55Engine(ILogger<NFE55Engine> logger) : IFiscalDocumentEngine
    {
        public TypeDocumentBR SupportedType => TypeDocumentBR.NFE55;

        public ParsedFiscalDocument? Parse(byte[] xmlBytes)
        {
            if (xmlBytes is null || xmlBytes.Length == 0)
            {
                logger.LogWarning("Payload XML vazio recebido na NFE55Engine.");
                return null;
            }

            nfeProc? nfeProc;
            try
            {
                using var ms = new MemoryStream(xmlBytes);
                using var reader = new StreamReader(ms, Encoding.UTF8);
                nfeProc = new nfeProc().CarregardeStream(reader);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Falha ao desserializar o XML de NF-e 55 ({ByteCount} bytes).", xmlBytes.Length);
                return null;
            }

            var infNFe = nfeProc?.NFe?.infNFe;
            if (infNFe is null)
            {
                logger.LogWarning("Estrutura infNFe ausente ou inválida. Abortando extração.");
                return null;
            }

            var ide = infNFe.ide;
            if (ide is null)
            {
                logger.LogWarning("Tag <ide> não encontrada na NF-e.");
                return null;
            }

            var infProt = nfeProc?.protNFe?.infProt;
            int? cStat = infProt?.cStat;

            if (cStat is not (100 or 150))
            {
                logger.LogWarning(
                    "NF-e {NumeroNF} com cStat={CStat} ({Motivo}). Verifique se a nota está cancelada, denegada ou sem protocolo.",
                    ide.nNF,
                    cStat?.ToString() ?? "N/A",
                    infProt?.xMotivo ?? "Sem protocolo");
            }

            var accessKey = infProt?.chNFe
                            ?? infNFe.Id?.Replace("NFe", string.Empty, StringComparison.OrdinalIgnoreCase)
                            ?? string.Empty;

            if (string.IsNullOrWhiteSpace(accessKey))
            {
                logger.LogWarning("Chave de acesso não encontrada na NF-e {NumeroNF}.", ide.nNF);
            }

            var emit = ExtractEmit(infNFe.emit);
            var dest = ExtractDest(infNFe.dest);
            var volumes = ExtractVolumes(nfeProc!);
            var items = ExtractProducts(nfeProc!);

            int modFrete = (int)(infNFe.transp?.modFrete ?? 0);

            var parsedNfe = new ParsedNfe55(
                AccessKey: accessKey,
                natOp: ide.natOp ?? string.Empty,
                nNF: ide.nNF,
                dhEmi: ide.dEmi,
                dhSaiEnt: ide.dSaiEnt,
                emit: emit,
                dest: dest,
                modFrete: modFrete,
                vol: volumes,
                prod: items,
                finNFe: (int)ide.finNFe,
                infCpl: infNFe.infAdic?.infCpl,
                infAdFisco: infNFe.infAdic?.infAdFisco,
                cStat: cStat ?? 0
            );

            logger.LogInformation(
                "NF-e {NumeroNF} (Chave: {ChaveNFe}, cStat: {CStat}) processada. Itens: {QtdItens}, Volumes: {QtdVol}.",
                parsedNfe.nNF,
                parsedNfe.AccessKey,
                parsedNfe.cStat,
                items.Count,
                volumes.Count);

            return parsedNfe;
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

        private List<NfeItemRaw> ExtractProducts(nfeProc nfeProc)
        {
            var detList = nfeProc.NFe?.infNFe?.det;
            if (detList is null || detList.Count == 0)
            {
                logger.LogWarning("Nenhum item (<det>) encontrado na NF-e.");
                return [];
            }

            var listItemRaw = new List<NfeItemRaw>(detList.Count);

            foreach (var item in detList)
            {
                var prod = item.prod;
                if (prod is null)
                {
                    logger.LogWarning("Item nItem={NumeroItem} sem tag <prod>. Ignorando.", item.nItem);
                    continue;
                }

                listItemRaw.Add(new NfeItemRaw(
                    cProd: prod.cProd ?? string.Empty,
                    NCM: prod.NCM ?? string.Empty,
                    xProd: prod.xProd ?? string.Empty,
                    CFOP: prod.CFOP,
                    uCom: prod.uCom ?? string.Empty,
                    qCom: prod.qCom,
                    vProd: prod.vProd
                ));
            }

            return listItemRaw;
        }
    }
}