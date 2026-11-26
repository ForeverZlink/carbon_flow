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

        // Pré-calcula a massa dos itens que já possuem peso explícito (KG/G/TON ou peso no texto XProd),
        // evitando que um <pesoL> parcial da nota (comum em ERPs que só somam itens em KG e deixam itens UN zerados)
        // distorça os itens vendidos em UN!
        var saleExplicitWeightSum = SumExplicitWeightsKg(originalSale?.Items);
        var returnExplicitWeightSum = SumExplicitWeightsKg(returnNote.Items);

        // Rastreia quanto já foi consumido nesta mesma nota (caso o cliente quebre 1 item em 2 linhas)
        var consumedWeightInCurrentAudit = new Dictionary<Guid, decimal>();
        var isBranchDifferent = originalSale is not null && IsDifferentBranch(originalSale, returnNote);

        foreach (var retItem in returnNote.Items)
        {
            var (matchedSaleItem, strategy) = FindBestMatch(
                retItem,
                availableSaleItems,
                originalSale?.AccessKey,
                config.StopWords);
            var factor = ResolveEmissionFactor(retItem.Ncm, emissionFactors);
            var normalizedRetUnit = retItem.UCom.Trim().ToUpperInvariant();

            decimal soldQty = 0m, soldWeightKg = 0m, soldUnitPrice = 0m, soldTotalValue = 0m;
            decimal returnedWeightKg;
            decimal effectiveReturnedUnitPrice;
            string soldUnit = string.Empty;
            var flags = AuditDiscrepancyFlags.None;
            if (isBranchDifferent)
                flags |= AuditDiscrepancyFlags.BranchDifferent;

            if (matchedSaleItem is null)
            {
                flags |= AuditDiscrepancyFlags.OrphanItem;
                returnedWeightKg = NormalizeToKg(
                    retItem,
                    returnNote.TotalNetWeightKg,
                    returnExplicitWeightSum,
                    returnTotalValue,
                    factor.AverageWeightPerBoxKg);
                effectiveReturnedUnitPrice = retItem.NetUnitPrice;
            }
            else
            {
                soldQty = matchedSaleItem.QCom;
                soldUnit = matchedSaleItem.UCom.Trim().ToUpperInvariant();
                soldTotalValue = matchedSaleItem.NetLineTotal;

                bool sameCommercialUnit = string.Equals(soldUnit, normalizedRetUnit, StringComparison.OrdinalIgnoreCase);

                if (sameCommercialUnit)
                {
                    // MESMA UNIDADE COMERCIAL (ex: UN -> UN, KG -> KG, CX -> CX):
                    // 1) A massa unitária física (kg por unidade) DEVE ser idêntica na venda e na devolução
                    //    (impede que <pesoL> parcial na venda crie preço fictício de R$ 68,31/kg ou falso OverReturn em UN).
                    var unitWeightKg = ResolveConsistentUnitWeightKg(
                        matchedSaleItem,
                        retItem,
                        factor.AverageWeightPerBoxKg);

                    soldWeightKg = Math.Round(matchedSaleItem.QCom * unitWeightKg, 4);
                    returnedWeightKg = Math.Round(retItem.QCom * unitWeightKg, 4);

                    // 2) Preço unitário comparado e exibido diretamente na unidade comercial nativa (ex: R$ 2,90/UN vs R$ 2,90/UN)
                    decimal soldGrossUnit = matchedSaleItem.UnitPrice;
                    decimal soldNetUnit = matchedSaleItem.NetUnitPrice;
                    decimal retNetUnit = retItem.NetUnitPrice;

                    soldUnitPrice = soldNetUnit;
                    effectiveReturnedUnitPrice = retNetUnit;

                    decimal tolerance = Math.Max(0.03m, Math.Max(soldGrossUnit, soldNetUnit) * 0.005m);
                    decimal minAcceptable = Math.Min(soldGrossUnit, soldNetUnit) - tolerance;
                    decimal maxAcceptable = Math.Max(soldGrossUnit, soldNetUnit) + tolerance;

                    if (retNetUnit < minAcceptable || retNetUnit > maxAcceptable)
                        flags |= AuditDiscrepancyFlags.PriceMismatch;
                }
                else
                {
                    // UNIDADES DISTINTAS (ex: vendeu CX 15KG a R$ 75,00/CX e devolveu em KG a R$ 7,00/KG):
                    flags |= AuditDiscrepancyFlags.UnitConverted;

                    soldWeightKg = NormalizeToKg(
                        matchedSaleItem,
                        originalSale?.TotalNetWeightKg,
                        saleExplicitWeightSum,
                        saleTotalValue,
                        factor.AverageWeightPerBoxKg);

                    returnedWeightKg = NormalizeToKg(
                        retItem,
                        returnNote.TotalNetWeightKg,
                        returnExplicitWeightSum,
                        returnTotalValue,
                        factor.AverageWeightPerBoxKg);

                    decimal soldGrossPerKg = soldWeightKg > 0m ? Math.Round(matchedSaleItem.VProd / soldWeightKg, 4) : matchedSaleItem.UnitPrice;
                    decimal soldNetPerKg = soldWeightKg > 0m ? Math.Round(matchedSaleItem.NetLineTotal / soldWeightKg, 4) : matchedSaleItem.NetUnitPrice;
                    decimal retNetPerKg = returnedWeightKg > 0m ? Math.Round(retItem.NetLineTotal / returnedWeightKg, 4) : retItem.NetUnitPrice;

                    soldUnitPrice = soldNetPerKg;
                    effectiveReturnedUnitPrice = retNetPerKg;

                    decimal tolerance = Math.Max(0.03m, Math.Max(soldGrossPerKg, soldNetPerKg) * 0.005m);
                    decimal minAcceptablePerKg = Math.Min(soldGrossPerKg, soldNetPerKg) - tolerance;
                    decimal maxAcceptablePerKg = Math.Max(soldGrossPerKg, soldNetPerKg) + tolerance;

                    if (retNetPerKg < minAcceptablePerKg || retNetPerKg > maxAcceptablePerKg)
                        flags |= AuditDiscrepancyFlags.PriceMismatch;
                }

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
        string? defaultParentAccessKey,
        IReadOnlySet<string> stopWords)
    {
        if (candidates.Count == 0)
            return (null, ItemMatchStrategy.Unmatched);

        // Nível 0 (PRIMEIRA BUSCA): Vínculo determinístico via <DFeReferenciado><chaveAcesso> + <nItem>
        var cleanRefKey = OnlyDigits(retItem.RefNfeKey);
        var scopedCandidates = candidates;

        if (!string.IsNullOrEmpty(cleanRefKey))
        {
            var matchingKeyCandidates = candidates
                .Where(c =>
                {
                    var candKey = OnlyDigits(c.SaleAccessKey ?? defaultParentAccessKey);
                    return string.IsNullOrEmpty(candKey) ||
                           string.Equals(candKey, cleanRefKey, StringComparison.Ordinal);
                })
                .ToList();

            // Se o item declarou <DFeReferenciado><chaveAcesso>, restringe a busca aos itens daquela NF-e referenciada
            if (matchingKeyCandidates.Count == 0)
                return (null, ItemMatchStrategy.Unmatched);

            scopedCandidates = matchingKeyCandidates;
        }

        if (retItem.RefNfeItem is > 0)
        {
            var dfeItemMatch = scopedCandidates.FirstOrDefault(c => c.NItem == retItem.RefNfeItem.Value);
            if (dfeItemMatch is not null)
                return (dfeItemMatch, ItemMatchStrategy.DfeReferenciado);

            // Se os itens da venda carregada possuem numeração <det nItem="..."> e o nItem referenciado não existe (ou já foi 100% devolvido),
            // não faz fallback cego para outro item de número diferente!
            if (scopedCandidates.Any(c => c.NItem > 0))
                return (null, ItemMatchStrategy.Unmatched);
        }

        // Nível 1: EAN / GTIN válido (dentro do escopo da chave referenciada)
        if (IsValidEan(retItem.Ean))
        {
            var eanMatches = scopedCandidates
                .Where(c => IsValidEan(c.Ean) && string.Equals(c.Ean.Trim(), retItem.Ean.Trim(), StringComparison.OrdinalIgnoreCase))
                .ToList();

            if (eanMatches.Count == 1)
                return (eanMatches[0], ItemMatchStrategy.ExactEan);

            if (eanMatches.Count > 1)
            {
                var exactCode = eanMatches.FirstOrDefault(c =>
                    !string.IsNullOrWhiteSpace(c.CProd) &&
                    string.Equals(c.CProd.Trim(), retItem.CProd?.Trim(), StringComparison.OrdinalIgnoreCase));
                return (exactCode ?? eanMatches[0], ItemMatchStrategy.ExactEan);
            }
        }

        // Nível 2: Código de produto (cProd) exato + mesmo prefixo NCM (muito comum em devolução própria ou ERP integrado)
        if (!string.IsNullOrWhiteSpace(retItem.CProd))
        {
            var cprodMatch = scopedCandidates.FirstOrDefault(c =>
                !string.IsNullOrWhiteSpace(c.CProd) &&
                string.Equals(c.CProd.Trim(), retItem.CProd.Trim(), StringComparison.OrdinalIgnoreCase) &&
                (string.IsNullOrWhiteSpace(c.Ncm) || string.IsNullOrWhiteSpace(retItem.Ncm) ||
                 string.Equals(c.Ncm.Trim(), retItem.Ncm.Trim(), StringComparison.Ordinal)));

            if (cprodMatch is not null)
                return (cprodMatch, ItemMatchStrategy.ExactEan);
        }

        var sameNcm = scopedCandidates
            .Where(c => string.Equals(c.Ncm?.Trim(), retItem.Ncm?.Trim(), StringComparison.Ordinal))
            .ToList();

        if (sameNcm.Count > 0)
        {
            // Nível 3: Mesmo NCM + Similaridade de descrição XProd (Jaccard >= 0.4) — DEVE vir ANTES de NCM+Preço,
            // pois em FLV vários itens distintos (Bertalha, Hortelã, Alecrim, Cheiro Verde) têm o MESMO NCM e o MESMO preço (ex: R$ 2,90)!
            var retTokens = Tokenize(retItem.XProd, stopWords);
            var textMatch = sameNcm
                .Select(c => new
                {
                    Item = c,
                    Score = ComputeJaccard(retTokens, Tokenize(c.XProd, stopWords)),
                    PriceDiff = Math.Abs(c.NetUnitPrice - retItem.NetUnitPrice)
                })
                .Where(x => x.Score >= 0.4m)
                .OrderByDescending(x => x.Score)
                .ThenBy(x => x.PriceDiff)
                .FirstOrDefault();

            if (textMatch is not null)
                return (textMatch.Item, ItemMatchStrategy.NcmAndText);

            // Nível 4: Mesmo NCM + Preço unitário idêntico (quando o cliente abreviou/trocou toda a descrição)
            var priceMatch = sameNcm
                .OrderBy(c => Math.Abs(c.NetUnitPrice - retItem.NetUnitPrice))
                .FirstOrDefault(c => Math.Abs(c.NetUnitPrice - retItem.NetUnitPrice) <= 0.02m);

            if (priceMatch is not null)
                return (priceMatch, ItemMatchStrategy.NcmAndPrice);

            // Nível 5: Fallback pelo mesmo NCM
            return (sameNcm[0], ItemMatchStrategy.NcmFallback);
        }

        // Fallback por similaridade textual caso o cliente tenha usado NCM levemente diferente (ex: 07099990 vs 07051900)
        var globalRetTokens = Tokenize(retItem.XProd, stopWords);
        var strongTextMatch = scopedCandidates
            .Select(c => new { Item = c, Score = ComputeJaccard(globalRetTokens, Tokenize(c.XProd, stopWords)) })
            .Where(x => x.Score >= 0.6m)
            .OrderByDescending(x => x.Score)
            .FirstOrDefault();

        if (strongTextMatch is not null)
            return (strongTextMatch.Item, ItemMatchStrategy.NcmAndText);

        // Fallback extremo: prefixo SH4 (4 primeiros dígitos do NCM)
        if (retItem.Ncm?.Length >= 4)
        {
            var prefix = retItem.Ncm[..4];
            var sh4Match = scopedCandidates.FirstOrDefault(c => c.Ncm?.StartsWith(prefix) == true);
            if (sh4Match is not null)
                return (sh4Match, ItemMatchStrategy.NcmFallback);
        }

        return (null, ItemMatchStrategy.Unmatched);
    }

    private static decimal SumExplicitWeightsKg(IReadOnlyList<FiscalItemInput>? items)
    {
        if (items is null || items.Count == 0)
            return 0m;

        decimal sum = 0m;
        foreach (var item in items)
        {
            var explicitUnitKg = TryGetExplicitUnitWeightKg(item);
            if (explicitUnitKg.HasValue)
                sum += item.QCom * explicitUnitKg.Value;
        }
        return sum;
    }

    private static decimal? TryGetExplicitUnitWeightKg(FiscalItemInput item)
    {
        var unit = item.UCom.Trim().ToUpperInvariant();
        if (unit is "KG" or "KGS" or "QUILO") return 1m;
        if (unit is "G" or "GR" or "GRAMA") return 0.001m;
        if (unit is "TON" or "T") return 1000m;

        var match = WeightRegex().Match(item.XProd ?? string.Empty);
        if (match.Success &&
            decimal.TryParse(match.Groups[1].Value.Replace(',', '.'), NumberStyles.Any, CultureInfo.InvariantCulture, out var parsedWeight) &&
            parsedWeight > 0m)
        {
            var unitInText = match.Groups[2].Value.ToUpperInvariant();
            return unitInText is "G" or "GR" ? parsedWeight / 1000m : parsedWeight;
        }

        return null;
    }

    /// <summary>
    /// Resolve um fator único e simétrico de kg/unidade quando venda e devolução estão na MESMA unidade comercial.
    /// </summary>
    private static decimal ResolveConsistentUnitWeightKg(
        FiscalItemInput saleItem,
        FiscalItemInput retItem,
        decimal? avgBoxWeightKg)
    {
        var explicitSale = TryGetExplicitUnitWeightKg(saleItem);
        if (explicitSale.HasValue) return explicitSale.Value;

        var explicitRet = TryGetExplicitUnitWeightKg(retItem);
        if (explicitRet.HasValue) return explicitRet.Value;

        var unit = saleItem.UCom.Trim().ToUpperInvariant();
        if (unit is "CX" or "CAIXA" or "FD" or "FARDO" or "SC" or "SACO" or "ENG" or "ENGRADADO")
            return avgBoxWeightKg is > 0 ? avgBoxWeightKg.Value : 15m;

        return EstimateDefaultUnitWeightKg(saleItem.Ncm, saleItem.XProd, unit);
    }

    private static decimal EstimateDefaultUnitWeightKg(string? ncm, string? xProd, string unit)
    {
        var cleanNcm = (ncm ?? string.Empty).Trim();
        var upperDesc = (xProd ?? string.Empty).ToUpperInvariant();

        if (unit is "DZ" or "DUZIA")
            return 2.4m;

        // Brássicas maiores vendidas por unidade (Brócolis, Couve-flor, Repolho, Acelga)
        if (cleanNcm.StartsWith("0704", StringComparison.Ordinal) ||
            upperDesc.Contains("BROCOLIS") ||
            upperDesc.Contains("COUVE FLOR") ||
            upperDesc.Contains("COUVE-FLOR") ||
            upperDesc.Contains("ACELGA"))
        {
            return 0.45m;
        }

        // Folhosas, ervas frescas e maços vendidos em UN / MC / BDJ (Alface, Cheiro Verde, Hortelã, Bertalha, Couve, Manjericão, Alecrim)
        if (cleanNcm.StartsWith("0705", StringComparison.Ordinal) ||
            cleanNcm.StartsWith("0709", StringComparison.Ordinal) ||
            cleanNcm.StartsWith("0910", StringComparison.Ordinal) ||
            cleanNcm.StartsWith("1211", StringComparison.Ordinal) ||
            upperDesc.Contains("ALFACE") ||
            upperDesc.Contains("CHEIRO VERDE") ||
            upperDesc.Contains("HORTELA") ||
            upperDesc.Contains("BERTALHA") ||
            upperDesc.Contains("COUVE") ||
            upperDesc.Contains("MANJERICAO") ||
            upperDesc.Contains("ALECRIM") ||
            upperDesc.Contains("RUCULA") ||
            upperDesc.Contains("AGRIAO") ||
            upperDesc.Contains("COENTRO") ||
            upperDesc.Contains("SALSA") ||
            upperDesc.Contains("ESPINAFRE"))
        {
            return 0.25m;
        }

        // Frutas grandes vendidas em UN (Melancia, Abóbora, Melão, Abacaxi, Mamão Formosa)
        if (upperDesc.Contains("MELANCIA")) return 8.0m;
        if (upperDesc.Contains("ABACAXI") || upperDesc.Contains("MELAO") || upperDesc.Contains("MAMAO")) return 1.4m;

        return 0.35m;
    }

    private static decimal NormalizeToKg(
        FiscalItemInput item,
        decimal? noteTotalNetWeightKg,
        decimal noteExplicitWeightSumKg,
        decimal noteTotalValue,
        decimal? avgBoxWeightKg)
    {
        var explicitUnitKg = TryGetExplicitUnitWeightKg(item);
        if (explicitUnitKg.HasValue)
            return item.QCom * explicitUnitKg.Value;

        var unit = item.UCom.Trim().ToUpperInvariant();

        // Peso médio padrão da caixa configurado no catálogo de NCM
        if (unit is "CX" or "CAIXA" or "FD" or "FARDO" or "SC" or "SACO" or "ENG" or "ENGRADADO")
            return item.QCom * (avgBoxWeightKg is > 0 ? avgBoxWeightKg.Value : 15m);

        // Rateio pelo peso líquido residual (<vol><pesoL> descontando os itens já em KG!),
        // apenas se sobrar peso residual real e plausível para os itens sem peso explícito
        decimal residualWeightKg = (noteTotalNetWeightKg ?? 0m) - noteExplicitWeightSumKg;
        if (residualWeightKg > 0.5m && noteTotalValue > 0m && item.QCom > 0m)
        {
            var allocatedKg = residualWeightKg * (item.VProd / noteTotalValue);
            var perUnitKg = allocatedKg / item.QCom;
            if (perUnitKg is >= 0.08m and <= 25m)
                return allocatedKg;
        }

        // Estimativa física realista por categoria NCM / unidade (UN, MC, BDJ, PCT)
        return item.QCom * EstimateDefaultUnitWeightKg(item.Ncm, item.XProd, unit);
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