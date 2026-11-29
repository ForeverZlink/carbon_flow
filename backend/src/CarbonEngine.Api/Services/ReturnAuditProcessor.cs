using CarbonEngine.Core.Enums;
using CarbonEngine.Core.Interfaces;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Persistence;
using CarbonEngine.Intelligence.Models;
using CarbonEngine.Intelligence.Services;
using Microsoft.EntityFrameworkCore;
using RouteEndpoint = CarbonEngine.Core.Interfaces.RouteEndpoint;

namespace CarbonEngine.Api.Services;

public class ReturnAuditProcessor(
    CarbonDbContext dbContext,
    ReturnAuditAnalyzer analyzer,
    IRouteDistanceService routeDistanceService)
{
    public async Task ProcessBlockAsync(Guid blockAuditId, CancellationToken ct = default)
    {
        // 1. Carrega todos os registros de auditoria ativos desse bloco
        var blockAudits = await dbContext.Set<AuditEntity>()
            .Include(a => a.Items)
            .Where(a => a.IdGuidBlockAudit == blockAuditId)
            .ToListAsync(ct);

        if (blockAudits.Count == 0) return;

        var blockKeys = blockAudits.Select(a => a.AccessKey).Distinct().ToList();

        // 2. Carrega todas as NF-es e CT-es do bloco de uma vez
        var blockNfes = await dbContext.Set<Nfe55Entity>()
            .Include(n => n.Itens)
            .Include(n => n.Volumes)
            .Where(n => blockKeys.Contains(n.AccessKey))
            .ToListAsync(ct);

        var blockCtes = await dbContext.Set<Cte57Entity>()
            .AsNoTracking()
            .Where(c => blockKeys.Contains(c.AccessKey))
            .ToListAsync(ct);

        // Separa notas de saída (venda) e notas de devolução (finNFe == 4) em ordem cronológica determinística
        var saleNotes = blockNfes.Where(n => n.FinNFe != 4).ToList();
        var blockSaleKeysSet = saleNotes.Select(s => s.AccessKey).ToHashSet(StringComparer.Ordinal);
        var returnNotes = blockNfes
            .Where(n => n.FinNFe == 4)
            .OrderBy(n => n.DhEmi)
            .ThenBy(n => n.AccessKey, StringComparer.Ordinal)
            .ToList();

        // Se o bloco só tem venda/CT-e (sem devolução ainda), apenas marca o bloco como concluído
        if (returnNotes.Count == 0)
        {
            foreach (var audit in blockAudits)
            {
                audit.ProcessingStatus = ProcessingStatus.Completed;
                audit.DateUpdated = DateTime.UtcNow;
            }
            await dbContext.SaveChangesAsync(ct);
            return;
        }

        // 3. Carrega configurações e fatores do banco uma única vez para o bloco
        var factors = await dbContext.Set<EmissionFactorEntity>()
            .AsNoTracking()
            .Select(f => new EmissionFactorInput(
                f.NcmPrefix, f.CategoryName, f.ProductionCo2ePerKg,
                f.RequiresRefrigeration, f.LandfillCo2ePerKg,
                f.CompostingCo2ePerKg, f.AverageWeightPerBoxKg))
            .ToListAsync(ct);

        var transportFactors = await dbContext.Set<TransportEmissionFactorEntity>()
            .AsNoTracking()
            .ToDictionaryAsync(t => t.Code, t => t.Co2ePerTonKm, ct);

        var stopWordsList = await dbContext.Set<AuditStopWordEntity>()
            .AsNoTracking()
            .Select(s => s.Word)
            .ToListAsync(ct);

        var analysisConfig = new AuditAnalysisConfigInput(
            DryTruckFactorPerTonKm: transportFactors.GetValueOrDefault("DRY_TRUCK", 0.13m),
            RefrigeratedTruckFactorPerTonKm: transportFactors.GetValueOrDefault("REFRIGERATED_TRUCK", 0.21m),
            StopWords: new HashSet<string>(stopWordsList, StringComparer.OrdinalIgnoreCase)
        );

        // Rastreia devoluções acumuladas dentro do próprio bloco (caso haja 2+ devoluções no mesmo lote)
        var runningReturnedWeights = new Dictionary<Guid, decimal>();
        var routesToWarmup = returnNotes.Select(ret =>
        {
            var sale = saleNotes.FirstOrDefault(s => ret.ChavesNFeReferenciadas.Contains(s.AccessKey));
            var cte = blockCtes.FirstOrDefault(c =>
                c.ChavesNFe.Contains(ret.AccessKey) ||
                (sale is not null && c.ChavesNFe.Contains(sale.AccessKey)));

            return ResolveEndpoints(cte, sale, ret);
        });

        await routeDistanceService.WarmupRoutesAsync(routesToWarmup, ct);
        // 4. Analisa cada NF-e de devolução dentro do bloco
        foreach (var returnNote in returnNotes)
        {
            var returnAudit = blockAudits.First(a => a.AccessKey == returnNote.AccessKey);

            // Coleta todas as chaves de NF-e referenciadas (tanto no cabeçalho <NFref> quanto por item em <DFeReferenciado><chaveAcesso>)
            var allReferencedSaleKeys = returnNote.ChavesNFeReferenciadas
                .Concat(returnNote.Itens
                    .Where(i => !string.IsNullOrWhiteSpace(i.RefNfeKey))
                    .Select(i => i.RefNfeKey!.Trim()))
                .Where(k => !string.IsNullOrWhiteSpace(k))
                .Distinct(StringComparer.Ordinal)
                .ToList();

            var matchedSalesInBlock = saleNotes
                .Where(s => allReferencedSaleKeys.Contains(s.AccessKey))
                .ToList();

            var missingSaleKeys = allReferencedSaleKeys
                .Where(k => matchedSalesInBlock.All(s => s.AccessKey != k))
                .ToList();

            var extraSalesFromDb = missingSaleKeys.Count == 0
                ? []
                : await dbContext.Set<Nfe55Entity>()
                    .Include(n => n.Itens)
                    .Include(n => n.Volumes)
                    .Where(n => missingSaleKeys.Contains(n.AccessKey) && n.FinNFe != 4)
                    .ToListAsync(ct);

            // Se este bloco já possui NF-e(s) de venda próprias e a devolução consolida itens de múltiplas vendas via <DFeReferenciado>,
            // descobre quais outras vendas referenciadas possuem seus PRÓPRIOS blocos ativos para não duplicar itens de outra venda neste bloco.
            var otherActiveBlockSaleKeys = blockSaleKeysSet.Count == 0 || missingSaleKeys.Count == 0
                ? new HashSet<string>(StringComparer.Ordinal)
                : (await dbContext.Set<AuditEntity>()
                    .AsNoTracking()
                    .Where(a => a.Active && a.IdGuidBlockAudit != blockAuditId && missingSaleKeys.Contains(a.AccessKey))
                    .Select(a => a.AccessKey)
                    .ToListAsync(ct))
                    .ToHashSet(StringComparer.Ordinal);

            var allMatchedSales = matchedSalesInBlock
                .Concat(extraSalesFromDb.Where(s => !otherActiveBlockSaleKeys.Contains(s.AccessKey)))
                .GroupBy(s => s.AccessKey)
                .Select(g => g.First())
                .ToList();

            var originalSale = allMatchedSales.FirstOrDefault();

            // Prioriza a rota do CT-e vinculado à venda/devolução; se não houver, usa os municípios da NF-e
            var linkedCte = blockCtes.FirstOrDefault(c =>
                c.ChavesNFe.Contains(returnNote.AccessKey) ||
                allMatchedSales.Any(s => c.ChavesNFe.Contains(s.AccessKey)));

            // Sempre mantém OriginMun = CD do Distribuidor e DestMun = Loja do Cliente (mesmo quando o CT-e de retorno vem no sentido Loja -> CD)
            var originMun = originalSale?.Emit.CMun ?? returnNote.Dest?.CMun ?? linkedCte?.CMunFim;
            var destMun = originalSale?.Dest?.CMun ?? returnNote.Emit.CMun ?? linkedCte?.CMunIni;
            var (originEndpoint, destEndpoint) = ResolveEndpoints(linkedCte, originalSale, returnNote);
            var distanceKm = await routeDistanceService.CalculateDistanceKmAsync(originEndpoint, destEndpoint, ct);

            // Filtra os itens da nota de devolução que pertencem a este bloco (ignora itens cujo <DFeReferenciado> aponta p/ venda de outro bloco ativo)
            var scopedReturnInput = ToInput(returnNote, otherActiveBlockSaleKeys, blockSaleKeysSet)!;
            var currentReturnItemIds = returnNote.Itens.Select(i => i.Id).ToHashSet();

            // Busca APENAS devoluções cronologicamente ANTERIORES de OUTRAS NF-es de devolução (nunca soma a própria nota contra ela mesma se existir em 2 blocos,
            // nem soma devoluções futuras contra uma devolução parcial anterior legítima, deduplicando por ReturnItemId).
            var saleItemIds = allMatchedSales.SelectMany(s => s.Itens).Select(i => i.Id).ToList();
            var previousReturnRows = saleItemIds.Count == 0
                ? []
                : await dbContext.Set<AuditItemEntity>()
                    .AsNoTracking()
                    .Where(ai => ai.Audit.Active
                                 && ai.Audit.IdGuidBlockAudit != blockAuditId
                                 && ai.OriginalSaleItemId != null
                                 && saleItemIds.Contains(ai.OriginalSaleItemId.Value)
                                 && !currentReturnItemIds.Contains(ai.ReturnItemId)
                                 && ai.ReturnItem.Nfe55.AccessKey != returnNote.AccessKey
                                 && (ai.ReturnItem.Nfe55.DhEmi < returnNote.DhEmi ||
                                     (ai.ReturnItem.Nfe55.DhEmi == returnNote.DhEmi &&
                                      string.Compare(ai.ReturnItem.Nfe55.AccessKey, returnNote.AccessKey) < 0)))
                    .Select(ai => new
                    {
                        ai.ReturnItemId,
                        SaleItemId = ai.OriginalSaleItemId!.Value,
                        ai.ReturnedWeightKg
                    })
                    .ToListAsync(ct);

            var previousReturns = previousReturnRows
                .GroupBy(x => x.ReturnItemId)
                .Select(g => g.First())
                .GroupBy(x => x.SaleItemId)
                .ToDictionary(g => g.Key, g => g.Sum(x => x.ReturnedWeightKg));

            foreach (var (itemId, weight) in runningReturnedWeights)
                previousReturns[itemId] = previousReturns.GetValueOrDefault(itemId) + weight;

            var analyzedItems = analyzer.Analyze(
                ToConsolidatedSaleInput(allMatchedSales),
                scopedReturnInput,
                previousReturns,
                factors,
                analysisConfig,
                distanceKm
            );

            var returnCfopsById = returnNote.Itens.ToDictionary(i => i.Id, i => i.CFOP.ToString());
            var previousDestinationsByReturnItemId = returnAudit.Items
                .GroupBy(i => i.ReturnItemId)
                .ToDictionary(g => g.Key, g => g.First().DisposalDestination);
            dbContext.Set<AuditItemEntity>().RemoveRange(returnAudit.Items);

            var isStoreDisposalNoReturn = linkedCte is null && (
                returnNote.ModFrete == 9 ||
                returnNote.InfCpl.Contains("DESCARTE EM LOJA", StringComparison.OrdinalIgnoreCase) ||
                returnNote.InfCpl.Contains("SEM RETORNO", StringComparison.OrdinalIgnoreCase) ||
                returnNote.InfCpl.Contains("SIMBOLIC", StringComparison.OrdinalIgnoreCase));

            foreach (var item in analyzedItems)
            {
                if (item.OriginalSaleItemId.HasValue)
                    runningReturnedWeights[item.OriginalSaleItemId.Value] =
                        runningReturnedWeights.GetValueOrDefault(item.OriginalSaleItemId.Value) + item.ReturnedWeightKg;

                returnCfopsById.TryGetValue(item.ReturnItemId, out var cfop);

                var defaultDest = isStoreDisposalNoReturn
                    ? DisposalDestination.StoreDisposalNoReturn
                    : DisposalDestination.Landfill;

                // Preserva triagem manual anterior (Compostagem / Doação / Revenda Rápida) caso o histórico seja reprocessado
                var resolvedDest = previousDestinationsByReturnItemId.TryGetValue(item.ReturnItemId, out var prevDest) &&
                                   prevDest is DisposalDestination.Composting or DisposalDestination.FoodBankDonation or DisposalDestination.DiscountRedirection
                    ? prevDest
                    : defaultDest;

                var itemFactor = factors
                    .Where(f => !string.Equals(f.NcmPrefix, "DEFAULT", StringComparison.OrdinalIgnoreCase) &&
                                item.Ncm.StartsWith(f.NcmPrefix, StringComparison.Ordinal))
                    .OrderByDescending(f => f.NcmPrefix.Length)
                    .FirstOrDefault()
                    ?? factors.FirstOrDefault(f => string.Equals(f.NcmPrefix, "DEFAULT", StringComparison.OrdinalIgnoreCase));

                decimal resolvedDisposalCo2 = resolvedDest switch
                {
                    DisposalDestination.FoodBankDonation or DisposalDestination.DiscountRedirection => 0m,
                    DisposalDestination.Composting => Math.Round(item.ReturnedWeightKg * (itemFactor?.CompostingCo2ePerKg ?? 0.08m), 4),
                    _ => item.DisposalCo2eKg
                };

                decimal resolvedDeadFreightCo2 = resolvedDest == DisposalDestination.StoreDisposalNoReturn || isStoreDisposalNoReturn
                    ? Math.Round(item.DeadFreightCo2eKg * 0.5m, 4)
                    : item.DeadFreightCo2eKg;

                returnAudit.Items.Add(new AuditItemEntity
                {
                    AuditId = returnAudit.Id,
                    OriginalSaleItemId = item.OriginalSaleItemId,
                    ReturnItemId = item.ReturnItemId,
                    Ncm = item.Ncm,
                    CFOP = cfop,
                    Ean = item.Ean,
                    ProductDescription = item.ProductDescription,
                    EmissionCategoryName = item.EmissionCategoryName,
                    RequiresRefrigeration = item.RequiresRefrigeration,
                    SoldQuantity = item.SoldQuantity,
                    SoldUnit = item.SoldUnit,
                    ReturnedQuantity = item.ReturnedQuantity,
                    ReturnedUnit = item.ReturnedUnit,
                    SoldWeightKg = item.SoldWeightKg,
                    ReturnedWeightKg = item.ReturnedWeightKg,
                    PhysicalLossPercent = item.PhysicalLossPercent,
                    SoldUnitPrice = item.SoldUnitPrice,
                    ReturnedUnitPrice = item.ReturnedUnitPrice,
                    UnitPriceDifference = item.UnitPriceDifference,
                    SoldTotalValue = item.SoldTotalValue,
                    ReturnedTotalValue = item.ReturnedTotalValue,
                    MatchStrategy = item.MatchStrategy,
                    DiscrepancyFlags = item.DiscrepancyFlags,
                    EmbeddedFoodCo2eKg = item.EmbeddedFoodCo2eKg,
                    DeadFreightCo2eKg = resolvedDeadFreightCo2,
                    DisposalCo2eKg = resolvedDisposalCo2,
                    DisposalDestination = resolvedDest
                });
            }

            returnAudit.OriginMunCode = originMun;
            returnAudit.DestinationMunCode = destMun;
            returnAudit.RouteDistanceKm = distanceKm;
            returnAudit.TotalReturnedWeightKg = returnAudit.Items.Sum(x => x.ReturnedWeightKg);
            returnAudit.TotalFinancialLossBrl = returnAudit.Items.Sum(x => x.ReturnedTotalValue);
            returnAudit.TotalEmbeddedFoodCo2eKg = returnAudit.Items.Sum(x => x.EmbeddedFoodCo2eKg);
            returnAudit.TotalDeadFreightCo2eKg = returnAudit.Items.Sum(x => x.DeadFreightCo2eKg);
            returnAudit.TotalDisposalCo2eKg = returnAudit.Items.Sum(x => x.DisposalCo2eKg);
            // GHG Protocol: TotalCo2eKg operacional soma apenas Frete + Descarte (sem dupla contagem com Cat. 1 Produção Embutida)
            returnAudit.TotalCo2eKg = returnAudit.TotalDeadFreightCo2eKg
                                    + returnAudit.TotalDisposalCo2eKg;
        }

        // 5. Marca todos os registros do bloco como concluídos
        foreach (var audit in blockAudits)
        {
            audit.ProcessingStatus = ProcessingStatus.Completed;
            audit.DateUpdated = DateTime.UtcNow;
        }

        await dbContext.SaveChangesAsync(ct);
    }

    private static FiscalNoteInput? ToConsolidatedSaleInput(IReadOnlyList<Nfe55Entity> sales)
    {
        if (sales.Count == 0) return null;
        if (sales.Count == 1) return ToInput(sales[0]);

        var primary = sales[0];
        var totalNetWeight = sales
            .SelectMany(s => s.Volumes)
            .Where(v => v.PesoL.HasValue)
            .Sum(v => v.PesoL!.Value);

        var allItems = sales
            .SelectMany(s => s.Itens.Select(i => new FiscalItemInput(
                i.Id, i.CProd, i.NCM, i.CEAN, i.XProd, i.UCom, i.QCom, i.VProd,
                i.VDesc, i.VFrete, i.VSeg, i.VOutro, i.VIpi, i.VIcmsSt,
                NItem: i.NItem,
                RefNfeKey: i.RefNfeKey,
                RefNfeItem: i.RefNfeItem,
                SaleAccessKey: s.AccessKey
            )))
            .ToList();

        return new FiscalNoteInput(
            primary.Id,
            primary.AccessKey,
            totalNetWeight > 0 ? totalNetWeight : null,
            allItems,
            EmitCnpj: primary.Emit?.CnpjCpf,
            DestCnpj: primary.Dest?.CnpjCpf
        );
    }

    private static FiscalNoteInput? ToInput(
        Nfe55Entity? note,
        IReadOnlySet<string>? excludedRefSaleKeys = null,
        IReadOnlySet<string>? blockSaleKeys = null)
    {
        if (note is null) return null;

        var filteredItems = note.Itens
            .Where(i =>
            {
                if (excludedRefSaleKeys is null || excludedRefSaleKeys.Count == 0)
                    return true;
                if (string.IsNullOrWhiteSpace(i.RefNfeKey))
                    return true;

                var cleanRef = i.RefNfeKey.Trim();
                if (blockSaleKeys is not null && blockSaleKeys.Contains(cleanRef))
                    return true;

                return !excludedRefSaleKeys.Contains(cleanRef);
            })
            .ToList();

        var totalNetWeight = note.Volumes
            .Where(v => v.PesoL.HasValue)
            .Sum(v => v.PesoL!.Value);

        // Se apenas uma fração dos itens pertence a este bloco, ajusta proporcionalmente o peso líquido total da nota caso exista
        decimal? scopedTotalNetWeight = totalNetWeight > 0 ? totalNetWeight : null;
        if (scopedTotalNetWeight.HasValue && filteredItems.Count < note.Itens.Count)
        {
            var fullVal = note.Itens.Sum(x => x.VProd);
            var scopedVal = filteredItems.Sum(x => x.VProd);
            scopedTotalNetWeight = fullVal > 0m
                ? Math.Round(scopedTotalNetWeight.Value * (scopedVal / fullVal), 4)
                : null;
        }

        return new FiscalNoteInput(
            note.Id,
            note.AccessKey,
            scopedTotalNetWeight,
            filteredItems.Select(i => new FiscalItemInput(
                i.Id, i.CProd, i.NCM, i.CEAN, i.XProd, i.UCom, i.QCom, i.VProd,
                i.VDesc, i.VFrete, i.VSeg, i.VOutro, i.VIpi, i.VIcmsSt,
                NItem: i.NItem,
                RefNfeKey: i.RefNfeKey,
                RefNfeItem: i.RefNfeItem,
                SaleAccessKey: note.AccessKey
            )).ToList(),
            EmitCnpj: note.Emit?.CnpjCpf,
            DestCnpj: note.Dest?.CnpjCpf
        );
    }
    private static (RouteEndpoint Origin, RouteEndpoint Destination) ResolveEndpoints(
        Cte57Entity? cte,
        Nfe55Entity? sale,
        Nfe55Entity returnNote)
    {
        var origIbge = cte?.CMunIni ?? sale?.Emit.CMun ?? returnNote.Dest?.CMun;
        var destIbge = cte?.CMunFim ?? sale?.Dest?.CMun ?? returnNote.Emit.CMun;

        // Só aproveita o CEP da NF-e se bater com o município do trecho
        var saleOrigCep = sale?.Emit.CMun == origIbge ? sale?.Emit.CEP : null;
        var saleDestCep = sale?.Dest?.CMun == destIbge ? sale?.Dest?.CEP : null;

        return (
            new RouteEndpoint(saleOrigCep ?? (returnNote.Dest?.CMun == origIbge ? returnNote.Dest?.CEP : null), origIbge),
            new RouteEndpoint(saleDestCep ?? (returnNote.Emit.CMun == destIbge ? returnNote.Emit.CEP : null), destIbge)
        );
    }
}