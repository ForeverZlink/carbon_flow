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

        // Separa notas de saída (venda) e notas de devolução (finNFe == 4) em ordem cronológica
        var saleNotes = blockNfes.Where(n => n.FinNFe != 4).ToList();
        var returnNotes = blockNfes.Where(n => n.FinNFe == 4).OrderBy(n => n.DhEmi).ToList();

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

            // Acha a venda original referenciada pela devolução (dentro do bloco ou já no banco)
            var originalSale = saleNotes.FirstOrDefault(s => returnNote.ChavesNFeReferenciadas.Contains(s.AccessKey))
                ?? await dbContext.Set<Nfe55Entity>()
                    .Include(n => n.Itens)
                    .Include(n => n.Volumes)
                    .FirstOrDefaultAsync(n => returnNote.ChavesNFeReferenciadas.Contains(n.AccessKey) && n.FinNFe != 4, ct);

            // Prioriza a rota do CT-e vinculado à venda/devolução; se não houver, usa os municípios da NF-e
            var linkedCte = blockCtes.FirstOrDefault(c =>
                c.ChavesNFe.Contains(returnNote.AccessKey) ||
                (originalSale is not null && c.ChavesNFe.Contains(originalSale.AccessKey)));

            var originMun = linkedCte?.CMunIni ?? originalSale?.Emit.CMun ?? returnNote.Dest?.CMun;
            var destMun = linkedCte?.CMunFim ?? originalSale?.Dest?.CMun ?? returnNote.Emit.CMun;
            var (originEndpoint, destEndpoint) = ResolveEndpoints(linkedCte, originalSale, returnNote);
            var distanceKm = await routeDistanceService.CalculateDistanceKmAsync(originEndpoint, destEndpoint, ct);

            // Busca devoluções anteriores no banco (de outros blocos) + acumula com o que já rodou neste bloco
            var saleItemIds = originalSale?.Itens.Select(i => i.Id).ToList() ?? [];
            var previousReturns = saleItemIds.Count == 0
                ? new Dictionary<Guid, decimal>()
                : await dbContext.Set<AuditItemEntity>()
                    .Where(ai => ai.Audit.IdGuidBlockAudit != blockAuditId
                                 && ai.OriginalSaleItemId != null
                                 && saleItemIds.Contains(ai.OriginalSaleItemId.Value))
                    .GroupBy(ai => ai.OriginalSaleItemId!.Value)
                    .Select(g => new { SaleItemId = g.Key, TotalReturnedKg = g.Sum(x => x.ReturnedWeightKg) })
                    .ToDictionaryAsync(x => x.SaleItemId, x => x.TotalReturnedKg, ct);

            foreach (var (itemId, weight) in runningReturnedWeights)
                previousReturns[itemId] = previousReturns.GetValueOrDefault(itemId) + weight;

            var analyzedItems = analyzer.Analyze(
                ToInput(originalSale),
                ToInput(returnNote)!,
                previousReturns,
                factors,
                analysisConfig,
                distanceKm
            );

            var returnCfopsById = returnNote.Itens.ToDictionary(i => i.Id, i => i.CFOP.ToString());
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
                    // No descarte em loja sem retorno físico, a volta não ocorre, mas a ida (1x) da carga perdida ocorreu (50% do ida+volta)
                    DeadFreightCo2eKg = isStoreDisposalNoReturn
                        ? Math.Round(item.DeadFreightCo2eKg * 0.5m, 4)
                        : item.DeadFreightCo2eKg,
                    DisposalCo2eKg = item.DisposalCo2eKg,
                    DisposalDestination = isStoreDisposalNoReturn
                        ? DisposalDestination.StoreDisposalNoReturn
                        : DisposalDestination.Landfill
                });
            }

            returnAudit.OriginMunCode = originMun;
            returnAudit.DestinationMunCode = destMun;
            returnAudit.RouteDistanceKm = distanceKm;
            returnAudit.TotalReturnedWeightKg = analyzedItems.Sum(x => x.ReturnedWeightKg);
            returnAudit.TotalFinancialLossBrl = analyzedItems.Sum(x => x.ReturnedTotalValue);
            returnAudit.TotalEmbeddedFoodCo2eKg = analyzedItems.Sum(x => x.EmbeddedFoodCo2eKg);
            returnAudit.TotalDeadFreightCo2eKg = isStoreDisposalNoReturn
                ? Math.Round(analyzedItems.Sum(x => x.DeadFreightCo2eKg) * 0.5m, 4)
                : analyzedItems.Sum(x => x.DeadFreightCo2eKg);
            returnAudit.TotalDisposalCo2eKg = analyzedItems.Sum(x => x.DisposalCo2eKg);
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

    private static FiscalNoteInput? ToInput(Nfe55Entity? note)
    {
        if (note is null) return null;

        var totalNetWeight = note.Volumes
            .Where(v => v.PesoL.HasValue)
            .Sum(v => v.PesoL!.Value);

        return new FiscalNoteInput(
            note.Id,
            note.AccessKey,
            totalNetWeight > 0 ? totalNetWeight : null,
            note.Itens.Select(i => new FiscalItemInput(
                i.Id, i.CProd, i.NCM, i.CEAN, i.XProd, i.UCom, i.QCom, i.VProd,
                i.VDesc, i.VFrete, i.VSeg, i.VOutro, i.VIpi, i.VIcmsSt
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