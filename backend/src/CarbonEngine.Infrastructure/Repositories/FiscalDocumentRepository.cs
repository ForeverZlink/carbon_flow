using CarbonEngine.Core;
using CarbonEngine.Core.Security;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Mappers;
using CarbonEngine.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace CarbonEngine.Infrastructure.Repositories;

public record IngestDocumentResult(
    Guid DocumentId,
    bool ReplacedPrevious,
    bool Skipped,
    bool NeedsCalculation);

public interface IFiscalDocumentRepository
{
    Task<IngestDocumentResult> SaveWithHistoryAsync(
        ParsedFiscalDocument document,
        bool forceReprocess = false,
        CancellationToken ct = default);

    Task<int> ResetCalculationsForReprocessAsync(
        string targetEngineVersion,
        CancellationToken ct = default);

    FiscalDocumentEntity? SearchDocumentFiscalDocumentByGuid(Guid guid, bool Desactivated);
    List<FiscalDocumentEntity> SearchsPendingProcessing(bool Desactivated);
}

public sealed class FiscalDocumentRepository(
    CarbonDbContext dbContext,
    ILogger<FiscalDocumentRepository> logger) : IFiscalDocumentRepository
{
    public async Task<IngestDocumentResult> SaveWithHistoryAsync(
        ParsedFiscalDocument document,
        bool forceReprocess = false,
        CancellationToken ct = default)
    {
        var incoming = document.ToEntity();
        NormalizeDates(incoming);

        if (!document.IsSuccess || string.IsNullOrWhiteSpace(incoming.AccessKey))
        {
            incoming.ProcessingStatus = ProcessingStatus.Failed;
            dbContext.FiscalDocuments.Add(incoming);
            await dbContext.SaveChangesAsync(ct);

            logger.LogWarning(
                "Documento salvo com falha de parse ou sem chave de acesso. DocumentId: {DocumentId} | Tipo: {DocumentType} | Status: {Status}",
                incoming.Id,
                incoming.DocumentType,
                incoming.Status);

            return new IngestDocumentResult(incoming.Id, ReplacedPrevious: false, Skipped: false, NeedsCalculation: false);
        }

        // Valida formato e dígito verificador Módulo 11 SEFAZ da chave de 44 dígitos ANTES de abrir transação no PostgreSQL
        var keyValidation = SefazAccessKeyValidator.Validate(incoming.AccessKey);
        var maskedKey = SefazAccessKeyValidator.MaskAccessKey(incoming.AccessKey);
        if (!keyValidation.IsValid)
        {
            logger.LogWarning(
                "Chave de acesso reprovada no Módulo 11 SEFAZ antes de abrir transação. Chave: {MaskedAccessKey} | Motivo: {Motivo}",
                maskedKey,
                keyValidation.ErrorMessage);

            var failedEntity = new FailedFiscalDocumentEntity
            {
                DocumentType = incoming.DocumentType,
                DocumentModel = incoming.DocumentModel,
                AccessKey = incoming.AccessKey,
                IssuedAt = incoming.IssuedAt,
                IssuerCnpj = incoming.IssuerCnpj,
                Status = FiscalParseStatus.InvalidStructure,
                ProcessingMessage = "Chave de acesso 44 dígitos com DV Módulo 11 inválido.",
                ErrorMessage = keyValidation.ErrorMessage,
                ProcessingStatus = ProcessingStatus.Failed,
                CalculationStatus = CarbonCalculationStatus.Failed
            };

            dbContext.FailedFiscalDocuments.Add(failedEntity);
            await dbContext.SaveChangesAsync(ct);

            return new IngestDocumentResult(failedEntity.Id, ReplacedPrevious: false, Skipped: false, NeedsCalculation: false);
        }

        // Se não for forçado, verifica se já existe uma versão ativa no banco
        if (!forceReprocess)
        {
            var existing = await dbContext.FiscalDocuments
                .AsNoTracking()
                .Where(x => x.AccessKey == incoming.AccessKey && x.Status == FiscalParseStatus.Success)
                .Select(x => new { x.Id, x.CalculationStatus })
                .FirstOrDefaultAsync(ct);

            if (existing is not null)
            {
                bool pendingCalc = existing.CalculationStatus is CarbonCalculationStatus.Pending or CarbonCalculationStatus.Failed;

                logger.LogDebug(
                    "Documento ignorado (já ativo no banco). AccessKey: {AccessKey} | DocumentId: {DocumentId} | NeedsCalculation: {NeedsCalculation}",
                    incoming.AccessKey,
                    existing.Id,
                    pendingCalc);

                return new IngestDocumentResult(
                    DocumentId: existing.Id,
                    ReplacedPrevious: false,
                    Skipped: true,
                    NeedsCalculation: pendingCalc);
            }
        }

        for (int attempt = 0; attempt < 2; attempt++)
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(ct);

            try
            {
                int deactivatedCount = await dbContext.FiscalDocuments
                    .Where(x => x.AccessKey == incoming.AccessKey && x.Status == FiscalParseStatus.Success)
                    .ExecuteUpdateAsync(setters => setters
                        .SetProperty(d => d.IsDeactivated, true)
                        .SetProperty(d => d.DeactivatedAt, DateTimeOffset.UtcNow), ct);

                dbContext.FiscalDocuments.Add(incoming);
                await dbContext.SaveChangesAsync(ct);

                await transaction.CommitAsync(ct);

                if (deactivatedCount > 0)
                {
                    logger.LogInformation(
                        "Nova versão salva substituindo {DeactivatedCount} versão(ões) anterior(es). AccessKey: {AccessKey} | DocumentId: {DocumentId}",
                        deactivatedCount,
                        incoming.AccessKey,
                        incoming.Id);
                }
                else
                {
                    logger.LogDebug(
                        "Novo documento salvo com sucesso. AccessKey: {AccessKey} | DocumentId: {DocumentId} | Tipo: {DocumentType}",
                        incoming.AccessKey,
                        incoming.Id,
                        incoming.DocumentType);
                }

                return new IngestDocumentResult(
                    DocumentId: incoming.Id,
                    ReplacedPrevious: deactivatedCount > 0,
                    Skipped: false,
                    NeedsCalculation: true);
            }
            catch (DbUpdateException ex) when (attempt == 0 && ex.InnerException is PostgresException { SqlState: "23505" })
            {
                logger.LogWarning(
                    "Conflito de concorrência (23505) ao salvar AccessKey {AccessKey}. Fazendo rollback e tentando novamente (tentativa {Attempt})...",
                    incoming.AccessKey,
                    attempt + 1);

                await transaction.RollbackAsync(ct);
                dbContext.ChangeTracker.Clear();
            }
        }

        logger.LogError(
            "Falha de concorrência persistente ao salvar a chave {AccessKey} após retries.",
            incoming.AccessKey);

        throw new InvalidOperationException($"Falha de concorrência persistente ao salvar a chave {incoming.AccessKey}.");
    }

    /// <summary>
    /// Marca todos os documentos ativos de versões antigas como Pending para serem recalculados
    /// </summary>
    public async Task<int> ResetCalculationsForReprocessAsync(string targetEngineVersion, CancellationToken ct = default)
    {
        int updated = await dbContext.FiscalDocuments
            .Where(d => d.Status == FiscalParseStatus.Success
                     && (d.CalculationEngineVersion != targetEngineVersion || d.CalculationStatus == CarbonCalculationStatus.Failed))
            .ExecuteUpdateAsync(s => s
                .SetProperty(d => d.CalculationStatus, CarbonCalculationStatus.Pending)
                .SetProperty(d => d.CalculatedAt, (DateTimeOffset?)null)
                .SetProperty(d => d.CalculationError, (string?)null), ct);

        logger.LogInformation(
            "Reset de cálculos concluído para a versão {TargetEngineVersion}. Documentos marcados como Pending: {Count}",
            targetEngineVersion,
            updated);

        return updated;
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

    public FiscalDocumentEntity? SearchDocumentFiscalDocumentByGuid(Guid guid, bool Desactivated)
    {
        var fiscalDocument = dbContext.FiscalDocuments
            .FirstOrDefault(x => x.Id == guid && x.IsDeactivated == Desactivated);

        logger.LogDebug(
            "Busca por Guid {Guid} (Desactivated: {Desactivated}) -> Encontrado: {Found}",
            guid,
            Desactivated,
            fiscalDocument is not null);

        return fiscalDocument;
    }

    public List<FiscalDocumentEntity> SearchsPendingProcessing(bool Desactivated)
    {
        var fiscalDocuments = dbContext.FiscalDocuments
            .Where(x => x.ProcessingStatus == ProcessingStatus.Pending
                     && x.Status == FiscalParseStatus.Success
                     && !string.IsNullOrEmpty(x.AccessKey))
            .ToList();

        logger.LogInformation(
            "Busca de documentos pendentes de processamento retornou {Count} registro(s).",
            fiscalDocuments.Count);

        return fiscalDocuments;
    }

    private static DateTimeOffset ToUtcSafe(DateTimeOffset value)
        => value.Year <= 1900 ? DateTimeOffset.UtcNow : value.ToUniversalTime();
}