using CarbonEngine.Core.Enums;
using CarbonEngine.Intelligence.Models;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace CarbonEngine.Intelligence.Services;

public partial class ReturnAuditAnalyzer
{
    [GeneratedRegex(@"(\d+(?:[.,]\d+)?)\s*(KG|G|GR)\b", RegexOptions.IgnoreCase)]
    private static partial Regex WeightRegex();

    public IReadOnlyList<AuditedItemOutput> Analyze(
        FiscalNoteInput? originalSale,
        FiscalNoteInput returnNote,
        IReadOnlyDictionary<Guid, decimal> previouslyReturnedWeightsBySaleItemId,
        IReadOnlyList<EmissionFactorInput> emissionFactors,
        AuditAnalysisConfigInput config,
        decimal routeDistanceKm)
    {
        var results = new List<AuditedItemOutput>();

        // Pool mutável de itens da venda para evitar casar o mesmo item duas vezes sem controle
        var availableSaleItems = originalSale?.Items.ToList() ?? [];
        var saleTotalValue = originalSale?.Items.Sum(i => i.VProd) ?? 0m;
        var returnTotalValue = returnNote.Items.Sum(i => i.VProd);

        // Rastreia quanto já foi consumido nesta mesma nota (caso o cliente quebre 1 item em 2 linhas)
        var consumedWeightInCurrentAudit = new Dictionary<Guid, decimal>();
        var isBranchDifferent = originalSale is not null && IsDifferentBranch(originalSale, returnNote);

        foreach (var retItem in returnNote.Items)
        {
            var (matchedSaleItem, strategy) = FindBestMatch(retItem, availableSaleItems, config.StopWords);
            var factor = ResolveEmissionFactor(retItem.Ncm, emissionFactors);

            // 1. Normaliza pesos para KG
            var returnedWeightKg = NormalizeToKg(
                retItem, returnNote.TotalNetWeightKg, returnTotalValue, factor.AverageWeightPerBoxKg);

            decimal soldQty = 0m, soldWeightKg = 0m, soldUnitPrice = 0m, soldTotalValue = 0m;
            string soldUnit = string.Empty;
            var flags = AuditDiscrepancyFlags.None;
            if (isBranchDifferent)
                flags |= AuditDiscrepancyFlags.BranchDifferent;
            if (matchedSaleItem is null)
            {
                flags |= AuditDiscrepancyFlags.OrphanItem;
            }
            else
            {
                soldQty = matchedSaleItem.QCom;
                soldUnit = matchedSaleItem.UCom.Trim().ToUpperInvariant();
                soldUnitPrice = matchedSaleItem.NetUnitPrice;
                soldTotalValue = matchedSaleItem.NetLineTotal;
                soldWeightKg = NormalizeToKg(
                    matchedSaleItem, originalSale?.TotalNetWeightKg, saleTotalValue, factor.AverageWeightPerBoxKg);

                var normalizedRetUnit = retItem.UCom.Trim().ToUpperInvariant();

                // 2. Identifica inconsistências (comparando valor líquido proporcional por KG para evitar falso positivo
                //    por rateio de vDesc, vFrete, vSeg, vOutro, vIPI, vICMSST ou conversão CX -> KG)
                if (!string.Equals(soldUnit, normalizedRetUnit, StringComparison.OrdinalIgnoreCase))
                    flags |= AuditDiscrepancyFlags.UnitConverted;

                decimal soldGrossPerKg = soldWeightKg > 0m ? Math.Round(matchedSaleItem.VProd / soldWeightKg, 4) : matchedSaleItem.UnitPrice;
                decimal soldNetPerKg = soldWeightKg > 0m ? Math.Round(matchedSaleItem.NetLineTotal / soldWeightKg, 4) : matchedSaleItem.NetUnitPrice;
                decimal retNetPerKg = returnedWeightKg > 0m ? Math.Round(retItem.NetLineTotal / returnedWeightKg, 4) : retItem.NetUnitPrice;

                soldUnitPrice = soldNetPerKg;
                decimal minAcceptablePerKg = Math.Min(soldGrossPerKg, soldNetPerKg) - 0.03m;
                decimal maxAcceptablePerKg = Math.Max(soldGrossPerKg, soldNetPerKg) + 0.03m;

                if (retNetPerKg < minAcceptablePerKg || retNetPerKg > maxAcceptablePerKg)
                    flags |= AuditDiscrepancyFlags.PriceMismatch;

                previouslyReturnedWeightsBySaleItemId.TryGetValue(matchedSaleItem.Id, out var prevWeight);
                consumedWeightInCurrentAudit.TryGetValue(matchedSaleItem.Id, out var currentBatchWeight);

                var totalReturnedSoFar = prevWeight + currentBatchWeight + returnedWeightKg;
                consumedWeightInCurrentAudit[matchedSaleItem.Id] = currentBatchWeight + returnedWeightKg;

                // Tolerância de 0.5% para arredondamento de balança
                if (soldWeightKg > 0 && totalReturnedSoFar > soldWeightKg * 1.005m)
                    flags |= AuditDiscrepancyFlags.OverReturn;

                // Se já devolveu 100% ou mais desse item, remove do pool para os próximos itens da nota
                if (totalReturnedSoFar >= soldWeightKg * 0.995m)
                    availableSaleItems.Remove(matchedSaleItem);
            }

            var lossPercent = soldWeightKg > 0
                ? Math.Round((returnedWeightKg / soldWeightKg) * 100m, 2)
                : 100m;

            decimal effectiveReturnedUnitPrice = returnedWeightKg > 0m
                ? Math.Round(retItem.NetLineTotal / returnedWeightKg, 4)
                : retItem.NetUnitPrice;

            // 3. Calcula emissões por parcela (kg CO2e)
            var embeddedCo2 = Math.Round(returnedWeightKg * factor.ProductionCo2ePerKg, 4);

            // Frete morto base (com retorno ao CD): ida + volta (2x distância) da carga perdida em toneladas
            var truckFactor = factor.RequiresRefrigeration
                ? config.RefrigeratedTruckFactorPerTonKm
                : config.DryTruckFactorPerTonKm;
            var deadFreightCo2 = Math.Round((returnedWeightKg / 1000m) * (routeDistanceKm * 2m) * truckFactor, 4);

            // Descarte padrão: Aterro sanitário (pode ser alterado depois na doca para Compostagem/Doação)
            var disposalCo2 = Math.Round(returnedWeightKg * factor.LandfillCo2ePerKg, 4);

            results.Add(new AuditedItemOutput(
                OriginalSaleItemId: matchedSaleItem?.Id,
                ReturnItemId: retItem.Id,
                Ncm: retItem.Ncm,
                Ean: IsValidEan(retItem.Ean) ? retItem.Ean.Trim() : matchedSaleItem?.Ean,
                ProductDescription: matchedSaleItem?.XProd ?? retItem.XProd,
                EmissionCategoryName: factor.CategoryName,
                RequiresRefrigeration: factor.RequiresRefrigeration,
                SoldQuantity: soldQty,
                SoldUnit: soldUnit,
                ReturnedQuantity: retItem.QCom,
                ReturnedUnit: retItem.UCom.Trim().ToUpperInvariant(),
                SoldWeightKg: Math.Round(soldWeightKg, 4),
                ReturnedWeightKg: Math.Round(returnedWeightKg, 4),
                PhysicalLossPercent: lossPercent,
                SoldUnitPrice: soldUnitPrice,
                ReturnedUnitPrice: effectiveReturnedUnitPrice,
                UnitPriceDifference: Math.Round(effectiveReturnedUnitPrice - soldUnitPrice, 4),
                SoldTotalValue: soldTotalValue,
                ReturnedTotalValue: retItem.NetLineTotal,
                MatchStrategy: strategy,
                DiscrepancyFlags: flags,
                EmbeddedFoodCo2eKg: embeddedCo2,
                DeadFreightCo2eKg: deadFreightCo2,
                DisposalCo2eKg: disposalCo2
            ));
        }

        return results;
    }

    private static (FiscalItemInput? Item, ItemMatchStrategy Strategy) FindBestMatch(
        FiscalItemInput retItem,
        List<FiscalItemInput> candidates,
        IReadOnlySet<string> stopWords)
    {
        if (candidates.Count == 0)
            return (null, ItemMatchStrategy.Unmatched);

        // Nível 1: EAN / GTIN válido
        if (IsValidEan(retItem.Ean))
        {
            var eanMatch = candidates.FirstOrDefault(c =>
                IsValidEan(c.Ean) && string.Equals(c.Ean.Trim(), retItem.Ean.Trim(), StringComparison.OrdinalIgnoreCase));

            if (eanMatch is not null)
                return (eanMatch, ItemMatchStrategy.ExactEan);
        }

        var sameNcm = candidates
            .Where(c => string.Equals(c.Ncm?.Trim(), retItem.Ncm?.Trim(), StringComparison.Ordinal))
            .ToList();

        if (sameNcm.Count > 0)
        {
            // Nível 2: Mesmo NCM + Preço unitário idêntico (tolerância R$ 0,02)
            var priceMatch = sameNcm
                .OrderBy(c => Math.Abs(c.UnitPrice - retItem.UnitPrice))
                .FirstOrDefault(c => Math.Abs(c.UnitPrice - retItem.UnitPrice) <= 0.02m);

            if (priceMatch is not null)
                return (priceMatch, ItemMatchStrategy.NcmAndPrice);

            // Nível 3: Mesmo NCM + Similaridade de descrição (Jaccard >= 0.4)
            var retTokens = Tokenize(retItem.XProd, stopWords);
            var textMatch = sameNcm
                .Select(c => new { Item = c, Score = ComputeJaccard(retTokens, Tokenize(c.XProd, stopWords)) })
                .Where(x => x.Score >= 0.4m)
                .OrderByDescending(x => x.Score)
                .FirstOrDefault();

            if (textMatch is not null)
                return (textMatch.Item, ItemMatchStrategy.NcmAndText);

            // Nível 4: Fallback pelo mesmo NCM
            return (sameNcm[0], ItemMatchStrategy.NcmFallback);
        }

        // Fallback extremo: prefixo SH4 (4 primeiros dígitos do NCM)
        if (retItem.Ncm?.Length >= 4)
        {
            var prefix = retItem.Ncm[..4];
            var sh4Match = candidates.FirstOrDefault(c => c.Ncm?.StartsWith(prefix) == true);
            if (sh4Match is not null)
                return (sh4Match, ItemMatchStrategy.NcmFallback);
        }

        return (null, ItemMatchStrategy.Unmatched);
    }

    private static decimal NormalizeToKg(
        FiscalItemInput item,
        decimal? noteTotalNetWeightKg,
        decimal noteTotalValue,
        decimal? avgBoxWeightKg)
    {
        var unit = item.UCom.Trim().ToUpperInvariant();

        // 1. Unidade já explícita de massa
        if (unit is "KG" or "KGS" or "QUILO") return item.QCom;
        if (unit is "G" or "GR" or "GRAMA") return item.QCom / 1000m;
        if (unit is "TON" or "T") return item.QCom * 1000m;

        // 2. Peso embutido na descrição (ex: "TOMATE CX 20KG" ou "ALHO 500G")
        var match = WeightRegex().Match(item.XProd);
        if (match.Success &&
            decimal.TryParse(match.Groups[1].Value.Replace(',', '.'), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsedWeight))
        {
            var unitInText = match.Groups[2].Value.ToUpperInvariant();
            var weightPerUnitKg = unitInText is "G" or "GR" ? parsedWeight / 1000m : parsedWeight;
            return item.QCom * weightPerUnitKg;
        }

        // 3. Peso médio padrão da caixa configurado no catálogo de NCM
        if (avgBoxWeightKg is > 0 && unit is "CX" or "FD" or "SC" or "PCT")
            return item.QCom * avgBoxWeightKg.Value;

        // 4. Rateio proporcional pelo peso líquido total do XML (<vol><pesoL>)
        if (noteTotalNetWeightKg is > 0 && noteTotalValue > 0)
            return noteTotalNetWeightKg.Value * (item.VProd / noteTotalValue);

        // 5. Fallback 1:1
        return item.QCom;
    }

    private static bool IsDifferentBranch(FiscalNoteInput originalSale, FiscalNoteInput returnNote)
    {
        var saleBranchCnpj = OnlyDigits(originalSale.EmitCnpj);
        var returnEmitCnpj = OnlyDigits(returnNote.EmitCnpj);
        var returnDestCnpj = OnlyDigits(returnNote.DestCnpj);


        // O CNPJ da filial que vendeu precisa constar como emitente (tpNF=0) ou destinatário (tpNF=1) na devolução
        var matchesExactBranch =
            string.Equals(saleBranchCnpj, returnEmitCnpj, StringComparison.Ordinal) ||
            string.Equals(saleBranchCnpj, returnDestCnpj, StringComparison.Ordinal);

        return !matchesExactBranch;
    }

    private static string OnlyDigits(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        return new string(value.Where(char.IsDigit).ToArray());
    }
    private static EmissionFactorInput ResolveEmissionFactor(
        string? ncm,
        IReadOnlyList<EmissionFactorInput> factors)
    {
        var clean = ncm?.Trim() ?? string.Empty;

        return factors.FirstOrDefault(f => f.NcmPrefix == clean)
            ?? (clean.Length >= 4 ? factors.FirstOrDefault(f => f.NcmPrefix == clean[..4]) : null)
            ?? (clean.Length >= 2 ? factors.FirstOrDefault(f => f.NcmPrefix == clean[..2]) : null)
            ?? factors.FirstOrDefault(f => f.NcmPrefix == "DEFAULT")
            ?? new EmissionFactorInput("DEFAULT", "Hortifrúti Geral", 0.80m, false, 0.85m, 0.08m, 15m);
    }

    private static bool IsValidEan(string? ean)
    {
        if (string.IsNullOrWhiteSpace(ean)) return false;
        var clean = ean.Trim();
        return !clean.Equals("SEM GTIN", StringComparison.OrdinalIgnoreCase)
               && clean.Any(c => c != '0');
    }

    private static HashSet<string> Tokenize(string text, IReadOnlySet<string> stopWords)
    {
        var normalized = text.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(normalized.Length);

        foreach (var c in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sb.Append(char.IsLetterOrDigit(c) ? char.ToUpperInvariant(c) : ' ');
        }

        return sb.ToString()
            .Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length > 1 && !stopWords.Contains(t))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    private static decimal ComputeJaccard(HashSet<string> a, HashSet<string> b)
    {
        if (a.Count == 0 || b.Count == 0) return 0m;
        var intersection = a.Intersect(b).Count();
        var union = a.Union(b).Count();
        return union == 0 ? 0m : (decimal)intersection / union;
    }
}