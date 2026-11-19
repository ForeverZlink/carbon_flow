using System.Diagnostics;
using CarbonEngine.Core;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace CarbonEngine.Infrastructure.Repositories;

public interface IAuditRepository
{
    Task SaveAuditBatchAsync(IEnumerable<FiscalDocumentEntity> documents, CancellationToken ct = default);
}

public sealed class AuditRepository(
    CarbonDbContext dbContext,
    ILogger<AuditRepository> logger) : IAuditRepository
{
    public async Task SaveAuditBatchAsync(IEnumerable<FiscalDocumentEntity> documents, CancellationToken ct = default)
    {
        var allDocs = documents.ToList();
        var docList = allDocs.Where(d => !string.IsNullOrWhiteSpace(d.AccessKey)).ToList();

        int ignoredWithoutKey = allDocs.Count - docList.Count;
        if (ignoredWithoutKey > 0)
        {
            logger.LogWarning(
                "Ignorando {IgnoredCount} documento(s) sem AccessKey antes de salvar na auditoria.",
                ignoredWithoutKey);
        }

        if (docList.Count == 0)
        {
            logger.LogDebug("Nenhum documento válido recebido para salvar na auditoria.");
            return;
        }

        var sw = Stopwatch.StartNew();

        // 1. Coleta todas as chaves envolvidas (próprias + referenciadas) para fazer 1 única consulta no banco
        var allRelevantKeys = new HashSet<string>();
        foreach (var doc in docList)
        {
            allRelevantKeys.Add(doc.AccessKey);
            foreach (var refKey in GetReferencedKeys(doc))
            {
                if (!string.IsNullOrWhiteSpace(refKey))
                    allRelevantKeys.Add(refKey);
            }
        }

        // 2. Busca no banco os registros ativos existentes e monta um mapa: AccessKey -> Guids de bloco ativos
        var existingAudits = await dbContext.Set<AuditEntity>()
            .AsNoTracking()
            .Where(a => a.Active && allRelevantKeys.Contains(a.AccessKey))
            .Select(a => new { a.AccessKey, a.IdGuidBlockAudit })
            .ToListAsync(ct);

        var activeBlocksByKey = new Dictionary<string, HashSet<Guid>>();
        foreach (var item in existingAudits)
        {
            if (!activeBlocksByKey.TryGetValue(item.AccessKey, out var guids))
            {
                guids = [];
                activeBlocksByKey[item.AccessKey] = guids;
            }
            guids.Add(item.IdGuidBlockAudit);
        }

        var now = DateTime.UtcNow;
        var newAudits = new List<AuditEntity>();
        int linkedToExistingBlocks = 0;
        int newBlocksCreated = 0;
        int skippedDuplicates = 0;

        // 3. Processa cada documento respeitando a ordem em que chegou
        foreach (var doc in docList)
        {
            var refKeys = GetReferencedKeys(doc);

            // Descobre todos os blocos (Guids) já existentes para as notas referenciadas
            var matchedBlockGuids = refKeys
                .Where(activeBlocksByKey.ContainsKey)
                .SelectMany(refKey => activeBlocksByKey[refKey])
                .Distinct()
                .ToList();

            if (matchedBlockGuids.Count > 0)
            {
                // Cenário A: Referencia 1 ou mais notas que já existem na tabela -> cria 1 linha por Guid encontrado
                foreach (var blockGuid in matchedBlockGuids)
                {
                    if (AlreadyActiveInBlock(activeBlocksByKey, doc.AccessKey, blockGuid))
                    {
                        skippedDuplicates++;
                        continue;
                    }

                    var audit = CreateAuditEntity(doc, blockGuid, refKeys, now);
                    newAudits.Add(audit);
                    TrackInMemory(activeBlocksByKey, doc.AccessKey, blockGuid);
                    linkedToExistingBlocks++;

                    logger.LogDebug(
                        "Documento {AccessKey} ({DocumentType}) vinculado ao bloco existente {BlockGuid}.",
                        doc.AccessKey,
                        doc.DocumentType,
                        blockGuid);
                }
            }
            else
            {
                // Cenário B: Sem referências (ou referências ainda não existem na tabela)
                // Só insere se não houver nenhuma linha ativa para essa AccessKey
                if (activeBlocksByKey.ContainsKey(doc.AccessKey))
                {
                    skippedDuplicates++;
                    continue;
                }

                var newBlockGuid = Guid.NewGuid();
                var audit = CreateAuditEntity(doc, newBlockGuid, refKeys, now);
                newAudits.Add(audit);
                TrackInMemory(activeBlocksByKey, doc.AccessKey, newBlockGuid);
                newBlocksCreated++;

                logger.LogDebug(
                    "Novo bloco de auditoria {BlockGuid} criado para {AccessKey} ({DocumentType}).",
                    newBlockGuid,
                    doc.AccessKey,
                    doc.DocumentType);
            }
        }

        if (newAudits.Count > 0)
        {
            await dbContext.Set<AuditEntity>().AddRangeAsync(newAudits, ct);
            await dbContext.SaveChangesAsync(ct);
        }

        sw.Stop();
        logger.LogInformation(
            "Lote de auditoria finalizado em {ElapsedMs}ms. Recebidos: {TotalDocs} | Inseridos: {Inserted} (Novos blocos: {NewBlocks}, Vinculados: {Linked}) | Duplicados ignorados: {Skipped}",
            sw.ElapsedMilliseconds,
            docList.Count,
            newAudits.Count,
            newBlocksCreated,
            linkedToExistingBlocks,
            skippedDuplicates);
    }

    private static List<string> GetReferencedKeys(FiscalDocumentEntity doc) => doc switch
    {
        Nfe55Entity nfe => nfe.ChavesNFeReferenciadas ?? [],
        Cte57Entity cte => cte.ChavesNFe ?? [],
        _ => []
    };

    private static bool AlreadyActiveInBlock(
        Dictionary<string, HashSet<Guid>> map,
        string accessKey,
        Guid blockGuid)
    {
        return map.TryGetValue(accessKey, out var guids) && guids.Contains(blockGuid);
    }

    private static void TrackInMemory(
        Dictionary<string, HashSet<Guid>> map,
        string accessKey,
        Guid blockGuid)
    {
        if (!map.TryGetValue(accessKey, out var guids))
        {
            guids = [];
            map[accessKey] = guids;
        }
        guids.Add(blockGuid);
    }

    private static AuditEntity CreateAuditEntity(
        FiscalDocumentEntity doc,
        Guid blockGuid,
        List<string> refKeys,
        DateTime now) => new()
        {
            Id = Guid.NewGuid(),
            IdGuidBlockAudit = blockGuid,
            AccessKey = doc.AccessKey,
            DocumentModel = doc.DocumentModel,
            DocumentType = doc.DocumentType,
            DateInserted = now,
            Active = true,
            FiscalObjectRefKeys = [.. refKeys]
        };
}