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

        // 1. Coleta chaves próprias e referenciadas
        var incomingAccessKeys = new HashSet<string>();
        var allRelevantKeys = new HashSet<string>();

        foreach (var doc in docList)
        {
            incomingAccessKeys.Add(doc.AccessKey);
            allRelevantKeys.Add(doc.AccessKey);

            foreach (var refKey in GetReferencedKeys(doc))
            {
                if (!string.IsNullOrWhiteSpace(refKey))
                    allRelevantKeys.Add(refKey);
            }
        }

        // 2. Busca DIRETA: registros ativos cuja AccessKey está envolvida no lote
        var existingAudits = await dbContext.Set<AuditEntity>()
            .AsNoTracking()
            .Where(a => a.Active && allRelevantKeys.Contains(a.AccessKey))
            .Select(a => new { a.AccessKey, a.IdGuidBlockAudit })
            .ToListAsync(ct);

        var activeBlocksByKey = new Dictionary<string, HashSet<Guid>>();
        foreach (var item in existingAudits)
            TrackInMemory(activeBlocksByKey, item.AccessKey, item.IdGuidBlockAudit);

        // 3. Busca REVERSA (usa o índice GIN): registros que já estão no banco referenciando alguma nota deste lote
        var incomingKeysArray = incomingAccessKeys.ToArray();
        var reverseMatches = await dbContext.Set<AuditEntity>()
            .AsNoTracking()
            .Where(a => a.Active && a.FiscalObjectRefKeys.Any(k => incomingKeysArray.Contains(k)))
            .ToListAsync(ct);

        // Descobre quantos registros ativos existem em cada bloco encontrado na busca reversa
        // (para saber se o bloco é órfão ou se já pertence a outra nota pai)
        var reverseBlockGuids = reverseMatches.Select(r => r.IdGuidBlockAudit).Distinct().ToList();
        var blockMembersByGuid = reverseBlockGuids.Count > 0
            ? (await dbContext.Set<AuditEntity>()
                .AsNoTracking()
                .Where(a => a.Active && reverseBlockGuids.Contains(a.IdGuidBlockAudit))
                .Select(a => new BlockMember(a.IdGuidBlockAudit, a.AccessKey, a.FiscalObjectRefKeys))
                .ToListAsync(ct))
                .GroupBy(x => x.IdGuidBlockAudit)
                .ToDictionary(g => g.Key, g => g.ToList())
            : new Dictionary<Guid, List<BlockMember>>();

        // Indexa os reverseMatches por chave referenciada para lookup O(1) no loop
        var reverseByRefKey = new Dictionary<string, List<AuditEntity>>();
        foreach (var match in reverseMatches)
        {
            foreach (var refKey in match.FiscalObjectRefKeys)
            {
                if (!incomingAccessKeys.Contains(refKey)) continue;
                if (!reverseByRefKey.TryGetValue(refKey, out var list))
                {
                    list = [];
                    reverseByRefKey[refKey] = list;
                }
                list.Add(match);
            }
        }

        var now = DateTime.UtcNow;
        var newAudits = new List<AuditEntity>();
        int linkedToExistingBlocks = 0;
        int adoptedOrphanBlocks = 0;
        int newBlocksCreated = 0;
        int skippedDuplicates = 0;

        // 4. Processa cada documento respeitando a ordem em que chegou
        foreach (var doc in docList)
        {
            var refKeys = GetReferencedKeys(doc);

            var matchedBlockGuids = refKeys
                .Where(activeBlocksByKey.ContainsKey)
                .SelectMany(refKey => activeBlocksByKey[refKey])
                .Distinct()
                .ToList();

            if (matchedBlockGuids.Count > 0)
            {
                // Cenário A: Referencia 1 ou mais notas que já existem na tabela
                foreach (var blockGuid in matchedBlockGuids)
                {
                    if (AlreadyActiveInBlock(activeBlocksByKey, doc.AccessKey, blockGuid))
                    {
                        skippedDuplicates++;
                        continue;
                    }

                    newAudits.Add(CreateAuditEntity(doc, blockGuid, refKeys, now));
                    TrackInMemory(activeBlocksByKey, doc.AccessKey, blockGuid);
                    linkedToExistingBlocks++;
                }
            }
            else if (reverseByRefKey.TryGetValue(doc.AccessKey, out var waitingDocs))
            {
                // Cenário B (Vínculo tardio): Já existem notas no banco (ex: devolução/CT-e) esperando por esta AccessKey
                if (activeBlocksByKey.ContainsKey(doc.AccessKey))
                {
                    skippedDuplicates++;
                    continue;
                }

                // Tenta achar um bloco órfão (onde todos os membros já referenciam esta nota)
                var orphanBlockGuid = waitingDocs
                    .Select(w => w.IdGuidBlockAudit)
                    .Distinct()
                    .FirstOrDefault(bg =>
                        blockMembersByGuid.TryGetValue(bg, out var members) &&
                        members.All(m => m.FiscalObjectRefKeys.Contains(doc.AccessKey)));

                Guid targetBlockGuid;
                if (orphanBlockGuid != Guid.Empty)
                {
                    // Adota o bloco órfão da devolução/CT-e
                    targetBlockGuid = orphanBlockGuid;
                    adoptedOrphanBlocks++;
                }
                else
                {
                    // Os docs que esperavam já pertencem a blocos de outras vendas -> cria bloco próprio
                    targetBlockGuid = Guid.NewGuid();
                    newBlocksCreated++;
                }

                newAudits.Add(CreateAuditEntity(doc, targetBlockGuid, refKeys, now));
                TrackInMemory(activeBlocksByKey, doc.AccessKey, targetBlockGuid);

                // Garante que qualquer doc que estava esperando em OUTRO bloco também seja vinculado ao targetBlockGuid
                foreach (var waiting in waitingDocs.DistinctBy(w => w.AccessKey))
                {
                    if (AlreadyActiveInBlock(activeBlocksByKey, waiting.AccessKey, targetBlockGuid))
                        continue;

                    newAudits.Add(new AuditEntity
                    {
                        Id = Guid.NewGuid(),
                        IdGuidBlockAudit = targetBlockGuid,
                        AccessKey = waiting.AccessKey,
                        DocumentModel = waiting.DocumentModel,
                        DocumentType = waiting.DocumentType,
                        DateInserted = now,
                        Active = true,
                        FiscalObjectRefKeys = [.. waiting.FiscalObjectRefKeys]
                    });
                    TrackInMemory(activeBlocksByKey, waiting.AccessKey, targetBlockGuid);
                    linkedToExistingBlocks++;
                }
            }
            else
            {
                // Cenário C: Nota nova sem referências e sem ninguém esperando por ela
                if (activeBlocksByKey.ContainsKey(doc.AccessKey))
                {
                    skippedDuplicates++;
                    continue;
                }

                var newBlockGuid = Guid.NewGuid();
                newAudits.Add(CreateAuditEntity(doc, newBlockGuid, refKeys, now));
                TrackInMemory(activeBlocksByKey, doc.AccessKey, newBlockGuid);
                newBlocksCreated++;
            }
        }

        if (newAudits.Count > 0)
        {
            await dbContext.Set<AuditEntity>().AddRangeAsync(newAudits, ct);
            await dbContext.SaveChangesAsync(ct);
        }

        sw.Stop();
        logger.LogInformation(
            "Lote de auditoria finalizado em {ElapsedMs}ms. Recebidos: {TotalDocs} | Inseridos: {Inserted} (Novos blocos: {NewBlocks}, Órfãos adotados: {Adopted}, Vinculados: {Linked}) | Duplicados ignorados: {Skipped}",
            sw.ElapsedMilliseconds,
            docList.Count,
            newAudits.Count,
            newBlocksCreated,
            adoptedOrphanBlocks,
            linkedToExistingBlocks,
            skippedDuplicates);
    }

    private static List<string> GetReferencedKeys(FiscalDocumentEntity doc) => doc switch
    {
        Nfe55Entity nfe => (nfe.ChavesNFeReferenciadas ?? [])
            .Concat(nfe.Itens
                .Where(i => !string.IsNullOrWhiteSpace(i.RefNfeKey))
                .Select(i => i.RefNfeKey!.Trim()))
            .Where(k => !string.IsNullOrWhiteSpace(k))
            .Distinct(StringComparer.Ordinal)
            .ToList(),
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
            FiscalObjectRefKeys = [.. refKeys],
            ProcessingStatus = ProcessingStatus.Pending
        };
}
// No final da classe AuditRepository:
public sealed record BlockMember(
    Guid IdGuidBlockAudit,
    string AccessKey,
    List<string> FiscalObjectRefKeys);