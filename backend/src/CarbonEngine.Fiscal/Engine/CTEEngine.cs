using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using CarbonEngine.Core;
using CarbonEngine.Fiscal.Interfaces;
using CTe.Classes;
using CTe.Classes.Informacoes.infCTeNormal;
using CTe.Classes.Informacoes.infCTeNormal.infCargas;
using CTe.Classes.Informacoes.Tipos;
using CTe.Utils.CTe;
using Microsoft.Extensions.Logging;

namespace CarbonEngine.Fiscal.Engine
{
    internal sealed class CTE57Engine(ILogger<CTE57Engine> logger) : IFiscalDocumentEngine
    {
        public TypeDocumentBR SupportedType => TypeDocumentBR.CTE57;

        public ParsedFiscalDocument? Parse(byte[] xmlBytes)
        {
            if (xmlBytes is null || xmlBytes.Length == 0)
            {
                logger.LogWarning("Payload XML vazio recebido na CTE57Engine.");
                return null;
            }

            cteProc? cteProc;
            try
            {
                // Nota: XMLs vindos de alguns ERPs podem ter BOM UTF-8; Trim('\uFEFF') evita falha no parser XML
                var xmlString = Encoding.UTF8.GetString(xmlBytes).TrimStart('\uFEFF');
                cteProc = new cteProc().CarregarDeXmlString(xmlString);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Falha ao desserializar o XML de CT-e 57 ({ByteCount} bytes).", xmlBytes.Length);
                return null;
            }

            var infCte = cteProc?.CTe?.infCte;
            if (infCte is null)
            {
                logger.LogWarning("Estrutura <infCte> ausente ou inválida. Abortando extração.");
                return null;
            }

            var ide = infCte.ide;
            if (ide is null)
            {
                logger.LogWarning("Tag <ide> não encontrada no CT-e.");
                return null;
            }

            var accessKey = cteProc!.protCTe?.infProt?.chCTe
                            ?? infCte.Id?.Replace("CTe", string.Empty, StringComparison.OrdinalIgnoreCase)
                            ?? string.Empty;

            if (string.IsNullOrWhiteSpace(accessKey))
            {
                logger.LogWarning("Chave de acesso não encontrada no CT-e {NumeroCTe}.", ide.nCT);
            }

            var emitCnpj = infCte.emit?.CNPJ ?? infCte.emit?.CNPJ ?? string.Empty;
            var qCargaKg = ExtractCargoWeightKg(infCte.infCTeNorm?.infCarga);
            var chavesNfe = ExtractLinkedNfeKeys(infCte.infCTeNorm?.infDoc?.infNFe);
            var vTPrest = infCte.vPrest?.vTPrest ?? 0m;
            var modal = (int)ide.modal;

            var parsedCte = new ParsedCte57(
                AccessKey: accessKey,
                dhEmi: ide.dhEmi,
                emitCNPJ: emitCnpj,
                cMunIni: ide.cMunIni.ToString(),
                UfIni: ide.UFIni.ToString(),
                cMunFim: ide.cMunFim.ToString(),
                UfFim: ide.UFFim.ToString(),
                qCargaKg: qCargaKg,
                vTPrest: vTPrest,
                modal: modal,
                ChavesNFe: chavesNfe
            );

            logger.LogInformation(
                "CT-e {NumeroCTe} (Chave: {ChaveCTe}) processado. Rota: {UfIni}->{UfFim}, Carga: {CargaKg} kg, NF-es vinculadas: {QtdNfes}.",
                ide.nCT,
                parsedCte.AccessKey,
                parsedCte.UfIni,
                parsedCte.UfFim,
                parsedCte.qCargaKg,
                chavesNfe.Count);

            return parsedCte;
        }

        private decimal ExtractCargoWeightKg(infCarga carga)
        {
            if (carga?.infQ is null || carga.infQ.Count == 0)
            {
                logger.LogDebug("Bloco <infCarga>/<infQ> ausente no CT-e.");
                return 0m;
            }

            // Filtra apenas medidas de peso (01 = KG, 02 = TON) ignorando M3 (00), UNIDADE (03), LITROS (04), MMBTU (05)
            var weightEntries = carga.infQ
                .Where(q => q.cUnid is cUnid.KG or cUnid.TON)
                .ToList();

            if (weightEntries.Count == 0)
            {
                // Fallback: se o emitente preencheu o peso total direto na tag vCargaAverb ou não usou cUnid padrão
                return 0m;
            }

            // Se houver mais de uma entrada de peso (ex: Peso Bruto vs Peso Base de Cálculo), pega a maior para não somar duplicado
            decimal maxWeightKg = 0m;
            foreach (var entry in weightEntries)
            {
                var weightInKg = entry.cUnid == cUnid.TON
                    ? entry.qCarga * 1000m
                    : entry.qCarga;

                if (weightInKg > maxWeightKg)
                    maxWeightKg = weightInKg;
            }

            return maxWeightKg;
        }

        private static IReadOnlyList<string> ExtractLinkedNfeKeys(IEnumerable<CTe.Classes.Informacoes.infCTeNormal.infDocumentos.infNFe>? infNfeList)
        {
            if (infNfeList is null) return [];

            return infNfeList
                .Where(n => !string.IsNullOrWhiteSpace(n.chave))
                .Select(n => n.chave.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
        }
    }
}