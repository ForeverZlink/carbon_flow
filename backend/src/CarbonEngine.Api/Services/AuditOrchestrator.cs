using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Persistence;
using CarbonEngine.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;

namespace CarbonEngine.Api.Services;

public interface IAuditOrchestrator
{
    Task ProcessarPendentesAsync(CancellationToken ct = default);
}

public sealed class AuditOrchestrator(
    IFiscalDocumentRepository fiscalDocumentRepository,
    IAuditRepository auditRepository,
    CarbonDbContext dbContext,
    ReturnAuditProcessor returnAuditProcessor) : IAuditOrchestrator
{
    public async Task ProcessarPendentesAsync(CancellationToken ct = default)
    {
        var pendingDocs = fiscalDocumentRepository.SearchsPendingProcessing(false);
        if (pendingDocs.Count == 0) return;

        var orderedDocuments = pendingDocs
            .OrderBy(entity => entity switch
            {
                Nfe55Entity { ChavesNFeReferenciadas: null or { Count: 0 } } => 0,
                Nfe55Entity => 1,
                _ => 2
            })
            .ThenBy(entity => entity.IssuedAt)
            .ToList();

        // 1. Agrupa os documentos nos blocos (IdGuidBlockAudit)
        await auditRepository.SaveAuditBatchAsync(orderedDocuments, ct);
        // 1. Chaves das notas de saída (vendas) que acabaram de entrar neste lote
        var incomingSaleKeys = orderedDocuments
            .OfType<Nfe55Entity>()
            .Where(n => n.FinNFe != 4)
            .Select(n => n.AccessKey)
            .Distinct()
            .ToList();

        // 2. Busca blocos antigos que já tinham devoluções esperando por alguma dessas notas de venda
        var retroactiveBlockIds = incomingSaleKeys.Count == 0
            ? []
            : await dbContext.Set<AuditEntity>()
                .Where(a => a.FiscalObjectRefKeys.Any(k => incomingSaleKeys.Contains(k)))
                .Select(a => a.IdGuidBlockAudit)
                .Distinct()
                .ToListAsync(ct);

        // 3. Junta os blocos pendentes novos + os blocos antigos destravados pela chegada da venda
        var pendingBlockIds = await dbContext.Set<AuditEntity>()
            .Where(a => a.ProcessingStatus == ProcessingStatus.Pending)
            .Select(a => a.IdGuidBlockAudit)
            .Distinct()
            .ToListAsync(ct);

        var blocksToProcess = pendingBlockIds
            .Union(retroactiveBlockIds)
            .ToList();

        foreach (var blockId in blocksToProcess)
        {
            await returnAuditProcessor.ProcessBlockAsync(blockId, ct);
        }

        // 4. Marca os documentos fiscais do lote como concluídos
        foreach (var doc in orderedDocuments)
        {
            doc.ProcessingStatus = ProcessingStatus.Completed;
            doc.CalculationStatus = CarbonCalculationStatus.Completed;
            doc.CalculatedAt = DateTimeOffset.UtcNow;
            doc.CalculationEngineVersion = "v1.0.0";
        }

        await dbContext.SaveChangesAsync(ct);
    }
}