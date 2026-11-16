using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using CarbonEngine.Core;
using CarbonEngine.Fiscal.Interfaces;
using CTe.Classes;
using CTe.Classes.Informacoes.Identificacao;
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

        public ParsedFiscalDocument Parse(byte[] xmlBytes)
        {
            if (xmlBytes is null || xmlBytes.Length == 0)
            {
                logger.LogWarning("Payload XML vazio recebido na CTE57Engine.");
                return new FailedFiscalDocument(
                    SupportedType,
                    FiscalParseStatus.EmptyPayload,
                    ProcessingMessage: "Arquivo XML vazio.",
                    ErrorMessage: "Payload XML nulo ou com 0 bytes recebido na CTE57Engine.");
            }

            cteProc? cteProc;
            try
            {
                // Nota: XMLs vindos de alguns ERPs podem ter BOM UTF-8; TrimStart('\uFEFF') evita falha no parser XML
                var xmlString = Encoding.UTF8.GetString(xmlBytes).TrimStart('\uFEFF');
                cteProc = new cteProc().CarregarDeXmlString(xmlString);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Falha ao desserializar o XML de CT-e 57 ({ByteCount} bytes).", xmlBytes.Length);
                return new FailedFiscalDocument(
                    SupportedType,
                    FiscalParseStatus.DeserializationError,
                    ProcessingMessage: "XML inválido ou corrompido.",
                    ErrorMessage: $"Erro de desserialização ({xmlBytes.Length} bytes): {ex.Message}");
            }

            var infCte = cteProc?.CTe?.infCte;
            if (infCte is null)
            {
                logger.LogWarning("Estrutura <infCte> ausente ou inválida. Abortando extração.");
                return new FailedFiscalDocument(
                    SupportedType,
                    FiscalParseStatus.InvalidStructure,
                    ProcessingMessage: "Estrutura do CT-e inválida.",
                    ErrorMessage: "Tag raiz <infCte> ausente ou nula após desserialização.");
            }

            var ide = infCte.ide;
            if (ide is null)
            {
                logger.LogWarning("Tag <ide> não encontrada no CT-e.");
                return new FailedFiscalDocument(
                    SupportedType,
                    FiscalParseStatus.InvalidStructure,
                    ProcessingMessage: "Identificação do CT-e ausente.",
                    ErrorMessage: "Tag <ide> não encontrada dentro de <infCte>.");
            }

            var accessKey = cteProc!.protCTe?.infProt?.chCTe
                            ?? infCte.Id?.Replace("CTe", string.Empty, StringComparison.OrdinalIgnoreCase)
                            ?? string.Empty;

            var emitDoc = infCte.emit?.CNPJ ?? infCte.emit?.CNPJ ?? string.Empty;
            var remDoc = infCte.rem?.CNPJ ?? infCte.rem?.CPF ?? string.Empty;
            var destDoc = infCte.dest?.CNPJ ?? infCte.dest?.CPF ?? string.Empty;
            var toma = ExtractTomador(ide);

            var infCarga = infCte.infCTeNorm?.infCarga;
            var qCargaKg = ExtractCargoWeightKg(infCarga);
            var proPred = infCarga?.proPred?.Trim() ?? string.Empty;
            var vCarga = infCarga?.vCarga ?? 0m;

            var chavesNfe = ExtractLinkedNfeKeys(infCte.infCTeNorm?.infDoc?.infNFe);
            var vTPrest = infCte.vPrest?.vTPrest ?? 0m;
            var modal = (int)ide.modal;
            var tpCTe = (int)ide.tpCTe;
            var tpServ = (int)ide.tpServ;

            var status = FiscalParseStatus.Success;
            string? processingMessage = "CT-e 57 processado com sucesso.";
            string? errorMessage = null;

            if(string.IsNullOrWhiteSpace(accessKey))
            {
                processingMessage = "Processado com alerta.";
                errorMessage = $"Chave de acesso não encontrada no protCTe nem no atributo Id do CT-e {ide.nCT}.";
                logger.LogWarning("{Err}", errorMessage);
            }

            var parsedCte = new ParsedCte57(
                AccessKey: accessKey,
                dhEmi: ide.dhEmi,
                tpCTe: tpCTe,
                tpServ: tpServ,
                Toma: toma,
                emitDoc: emitDoc,
                remDoc: remDoc,
                destDoc: destDoc,
                cMunIni: ide.cMunIni.ToString(),
                UfIni: ide.UFIni.ToString(),
                cMunFim: ide.cMunFim.ToString(),
                UfFim: ide.UFFim.ToString(),
                proPred: proPred,
                vCarga: vCarga,
                qCargaKg: qCargaKg,
                vTPrest: vTPrest,
                modal: modal,
                ChavesNFe: chavesNfe,
                Status: status,
                ProcessingMessage: processingMessage,
                ErrorMessage: errorMessage
            );

            if (status == FiscalParseStatus.Success)
            {
                logger.LogInformation(
                    "CT-e {NumeroCTe} (Chave: {ChaveCTe}) processado. Rota: {UfIni}->{UfFim}, Carga: {CargaKg} kg, Frete: R$ {Frete}, NF-es vinculadas: {QtdNfes}.",
                    ide.nCT,
                    parsedCte.AccessKey,
                    parsedCte.UfIni,
                    parsedCte.UfFim,
                    parsedCte.qCargaKg,
                    parsedCte.vTPrest,
                    chavesNfe.Count);
            }

            return parsedCte;
        }

        private static int? ExtractTomador(ide ide)
        {
            if (ide.tomaBase3 is not null)
                return (int)ide.tomaBase3.toma;

            if (ide.toma4 is not null)
                return (int)ide.toma4.toma;

            return null;
        }

        private decimal ExtractCargoWeightKg(infCarga? carga)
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