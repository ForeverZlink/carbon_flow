using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Repositories;

namespace CarbonEngine.Api.Services;

public interface IAuditOrchestrator
{
    Task ProcessarPendentesAsync(CancellationToken ct = default);
}

public sealed class AuditOrchestrator(
    IFiscalDocumentRepository fiscalDocumentRepository,
    IAuditRepository auditRepository) : IAuditOrchestrator
{
    public async Task ProcessarPendentesAsync(CancellationToken ct = default)
    {
        var pendingDocs = fiscalDocumentRepository.SearchsPendingProcessing(false);
        if (pendingDocs.Count == 0) return;

        var orderedDocuments = pendingDocs
            .OrderBy(entity => entity switch
            {
                Nfe55Entity { ChavesNFeReferenciadas: null or { Count: 0 } } => 0, // 1º: NF-e sem referências
                Nfe55Entity => 1,                                                  // 2º: NF-e com referências
                _ => 2                                                             // 3º: CT-e e outros
            })
            .ThenBy(entity => entity.IssuedAt)
            .ToList();

        await auditRepository.SaveAuditBatchAsync(orderedDocuments, ct);

        // Marca como processado pra não puxar de novo na próxima rodada
        // await fiscalDocumentRepository.MarkAsProcessedAsync(orderedDocuments.Select(x => x.Id), ct);
    }
}