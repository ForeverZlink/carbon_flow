using CarbonEngine.Core;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Mappers;
using CarbonEngine.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace CarbonEngine.Infrastructure.Repositories;

public record IngestDocumentResult(Guid DocumentId, bool ReplacedPrevious);

public interface IFiscalDocumentRepository
{
    Task<IngestDocumentResult> SaveWithHistoryAsync(ParsedFiscalDocument document, CancellationToken ct = default);
}

public sealed class FiscalDocumentRepository(CarbonDbContext dbContext) : IFiscalDocumentRepository
{
    public async Task<IngestDocumentResult> SaveWithHistoryAsync(ParsedFiscalDocument document, CancellationToken ct = default)
    {
        var incoming = document.ToEntity();
        NormalizeDates(incoming);

        // Documentos que falharam no parse não têm chave única ativa para substituir; apenas registra a falha
        if (!document.IsSuccess || string.IsNullOrWhiteSpace(incoming.AccessKey))
        {
            dbContext.FiscalDocuments.Add(incoming);
            await dbContext.SaveChangesAsync(ct);
            return new IngestDocumentResult(incoming.Id, ReplacedPrevious: false);
        }

        // Retry curto caso duas threads paralelas enviem a exata mesma AccessKey no mesmo milissegundo
        for (int attempt = 0; attempt < 2; attempt++)
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(ct);

            try
            {
                // 1. Desativa qualquer versão ativa anterior dessa AccessKey direto no banco (1 comando SQL)
                int deactivatedCount = await dbContext.FiscalDocuments
                    .Where(x => x.AccessKey == incoming.AccessKey
                             && x.Status == FiscalParseStatus.Success
                             && !x.IsDeactivated)
                    .ExecuteUpdateAsync(setters => setters
                        .SetProperty(d => d.IsDeactivated, true)
                        .SetProperty(d => d.DeactivatedAt, DateTimeOffset.UtcNow), ct);

                // 2. Insere o novo documento completo (NF-e + Itens + Volumes ou CT-e) como ativo
                dbContext.FiscalDocuments.Add(incoming);
                await dbContext.SaveChangesAsync(ct);

                await transaction.CommitAsync(ct);
                return new IngestDocumentResult(incoming.Id, ReplacedPrevious: deactivatedCount > 0);
            }
            catch (DbUpdateException ex) when (attempt == 0 && ex.InnerException is PostgresException { SqlState: "23505" })
            {
                // Outra thread inseriu no exato instante entre o UPDATE e o INSERT; dá rollback e refaz o ciclo
                await transaction.RollbackAsync(ct);
                dbContext.ChangeTracker.Clear();
            }
        }

        throw new InvalidOperationException($"Falha de concorrência persistente ao salvar a chave {incoming.AccessKey}.");
    }

    private static void NormalizeDates(FiscalDocumentEntity entity)
    {
        entity.IssuedAt = ToUtcSafe(entity.IssuedAt);
        entity.CreatedAt = DateTimeOffset.UtcNow;

        switch (entity)
        {
            case Nfe55Entity nfe:
                nfe.DhEmi = ToUtcSafe(nfe.DhEmi);
                if (nfe.DhSaiEnt.HasValue)
                    nfe.DhSaiEnt = ToUtcSafe(nfe.DhSaiEnt.Value);
                break;

            case Cte57Entity cte:
                cte.DhEmi = ToUtcSafe(cte.DhEmi);
                break;
        }
    }

    private static DateTimeOffset ToUtcSafe(DateTimeOffset value)
        => value.Year <= 1900 ? DateTimeOffset.UtcNow : value.ToUniversalTime();
}