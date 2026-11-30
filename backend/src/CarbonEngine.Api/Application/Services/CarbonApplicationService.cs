using System.Globalization;
using System.Text.RegularExpressions;
using System.Threading.Channels;
using CarbonEngine.Api.Application.DTOs;
using CarbonEngine.Api.Application.Validators;
using CarbonEngine.Api.Hubs;
using CarbonEngine.Api.Services;
using CarbonEngine.Core;
using CarbonEngine.Core.Enums;
using CarbonEngine.Core.Security;
using CarbonEngine.Infrastructure.Entities;
using CarbonEngine.Infrastructure.Persistence;
using CarbonEngine.Intelligence.Services;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace CarbonEngine.Api.Application.Services;

public interface ICarbonApplicationService
{
    Task<DashboardKpisResponse> GetDashboardKpisAsync(CancellationToken ct = default);
    Task<IReadOnlyList<FiscalLineageBlockDto>> GetLineageBlocksAsync(CancellationToken ct = default);
    Task<PaginatedReturnsMatrixResponse> GetReturnsMatrixAsync(ReturnAuditFilterQuery query, CancellationToken ct = default);
    Task<ReturnAuditInspectionDto?> GetReturnInspectionByIdAsync(Guid returnNfeId, CancellationToken ct = default);
    Task<FiscalLineageBlockDto> UpdateAuditItemDestinationAsync(Guid auditItemId, UpdateAuditItemDestinationRequest request, CancellationToken ct = default);
    Task<DockCheckinResponse> RegisterDockCheckinAsync(Guid auditId, DockCheckinRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<DockCheckinDto>> GetDockCheckinsAsync(CancellationToken ct = default);
    Task<NfeSaidaByKeyResponse?> GetNfeSaidaByKeyAsync(string accessKey44, CancellationToken ct = default);
    Task<(DockRefusalCreatedResponse? Response, RequestValidationResult Validation)> RegisterDockRefusalAsync(CreateDockRefusalRequest request, CancellationToken ct = default);
    Task<IsochroneMapResponse> GetIsochroneMapAsync(double lat, double lon, string? ncm, decimal tempAtualC, decimal horasDecorridas, CancellationToken ct = default);
    Task<SystemParametersResponse> GetParametersAsync(CancellationToken ct = default);
    Task<EmissionFactorDto> CreateEmissionFactorAsync(CreateEmissionFactorRequest request, CancellationToken ct = default);
    Task<EmissionFactorDto?> UpdateEmissionFactorAsync(Guid id, UpdateEmissionFactorRequest request, CancellationToken ct = default);
    Task<bool> DeleteEmissionFactorAsync(Guid id, CancellationToken ct = default);
    Task<TransportEmissionFactorDto> CreateTransportFactorAsync(UpsertTransportEmissionFactorRequest request, CancellationToken ct = default);
    Task<TransportEmissionFactorDto?> UpdateTransportFactorAsync(Guid id, UpsertTransportEmissionFactorRequest request, CancellationToken ct = default);
    Task<bool> DeleteTransportFactorAsync(Guid id, CancellationToken ct = default);
    Task<AuditStopWordDto> CreateStopWordAsync(UpsertAuditStopWordRequest request, CancellationToken ct = default);
    Task<AuditStopWordDto?> UpdateStopWordAsync(Guid id, UpsertAuditStopWordRequest request, CancellationToken ct = default);
    Task<bool> DeleteStopWordAsync(Guid id, CancellationToken ct = default);
    Task<SystemSettingsDto> UpdateSystemSettingsAsync(SystemSettingsDto request, CancellationToken ct = default);
    Task<IReadOnlyList<ReceiverDto>> GetReceiversAsync(CancellationToken ct = default);
    Task<ReceiverDto> CreateReceiverAsync(UpsertReceiverRequest request, CancellationToken ct = default);
    Task<ReceiverDto?> UpdateReceiverAsync(Guid id, UpsertReceiverRequest request, CancellationToken ct = default);
    Task<bool> DeleteReceiverAsync(Guid id, CancellationToken ct = default);
    Task<ReprocessHistoryResponse> ReprocessAuditHistoryAsync(CancellationToken ct = default);
    Task<PaginatedImportedDocumentsResponse> GetImportedDocumentsAsync(ImportedDocumentsFilterQuery query, CancellationToken ct = default);
    Task<ImportedDocumentDetailDto?> GetImportedDocumentDetailAsync(Guid documentId, CancellationToken ct = default);
}

/// <summary>
/// Broadcaster em memória para Server-Sent Events (SSE) em tempo real de recusas na doca (DEMO_RECUSA_DOCA).
/// </summary>
public interface IDockRefusalSseBroadcaster
{
    void Publish(DockRefusalCreatedResponse payload);
    IAsyncEnumerable<DockRefusalCreatedResponse> SubscribeAsync(CancellationToken ct);
}

public sealed class DockRefusalSseBroadcaster : IDockRefusalSseBroadcaster
{
    private readonly List<Channel<DockRefusalCreatedResponse>> _subscribers = [];
    private readonly object _lock = new();

    public void Publish(DockRefusalCreatedResponse payload)
    {
        List<Channel<DockRefusalCreatedResponse>> snapshot;
        lock (_lock)
        {
            snapshot = [.. _subscribers];
        }

        foreach (var ch in snapshot)
        {
            ch.Writer.TryWrite(payload);
        }
    }

    public async IAsyncEnumerable<DockRefusalCreatedResponse> SubscribeAsync(
        [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken ct)
    {
        var channel = Channel.CreateBounded<DockRefusalCreatedResponse>(new BoundedChannelOptions(32)
        {
            FullMode = BoundedChannelFullMode.DropOldest
        });

        lock (_lock)
        {
            _subscribers.Add(channel);
        }

        try
        {
            await foreach (var msg in channel.Reader.ReadAllAsync(ct))
            {
                yield return msg;
            }
        }
        finally
        {
            lock (_lock)
            {
                _subscribers.Remove(channel);
            }
            channel.Writer.TryComplete();
        }
    }
}

public sealed partial class CarbonApplicationService(
    CarbonDbContext dbContext,
    IMemoryCache memoryCache,
    IHubContext<IngestionHub> hubContext,
    IDockRefusalSseBroadcaster sseBroadcaster,
    ReturnAuditProcessor returnAuditProcessor,
    ILogger<CarbonApplicationService> logger) : ICarbonApplicationService
{
    private const string ParametersCacheKey = "CarbonEngine:SystemParameters:v1";
    private const decimal DefaultUrbanSpeedKmh = 38.0m;

    [GeneratedRegex(@"(\d+(?:[.,]\d+)?)\s*(?:KG|QUILOS?)\b", RegexOptions.IgnoreCase)]
    private static partial Regex InfCplWeightKgRegex();

    private static readonly IReadOnlyList<ReceiverDto> SecondaryReceiversCatalog =
    [
        new("rec-cps-01", "CEASA Campinas — Entreposto Secundário FLV", "ATACAREJO", -22.8428, -47.1058, "Campinas", "Rod. Dom Pedro I, km 140,5 - Jardim Santa Mônica, Campinas - SP", 4500m),
        new("rec-cps-02", "Atacarejo BomPreço Sumaré (Venda Rápida Doca)", "ATACAREJO", -22.8219, -47.1668, "Campinas", "Av. Rebouças, 1890 - Centro, Sumaré - SP", 2800m),
        new("rec-cps-03", "Rede HortiMais Valinhos — Loja Outlet", "ATACAREJO", -22.9708, -46.9958, "Campinas", "Av. dos Esportes, 640 - Vila Bissoto, Valinhos - SP", 1900m),
        new("rec-cps-05", "Cozinha Central Sabor & Saúde (Refeições Coletivas)", "COZINHA", -22.9185, -47.0812, "Campinas", "Av. John Boyd Dunlop, 2110 - Jardim Ipaussurama, Campinas - SP", 1600m),
        new("rec-cps-06", "Processadora Polpas & Molhos Anhanguera", "COZINHA", -22.8914, -47.1294, "Campinas", "Via Anhanguera, km 99 - Distrito Industrial, Campinas - SP", 3500m),
        new("rec-cps-09", "Banco Municipal de Alimentos de Campinas (ISA)", "BANCO_ALIMENTOS", -22.8452, -47.1032, "Campinas", "Rod. Dom Pedro I, km 140,5 (Pavilhão ISA) - Campinas - SP", 5000m),
        new("rec-cps-10", "Programa Sesc Mesa Brasil — Unidade Campinas", "BANCO_ALIMENTOS", -22.9056, -47.0512, "Campinas", "Rua Dom José I, 270 - Bonfim, Campinas - SP", 3000m),
        new("rec-cps-12", "Pátio de Compostagem Termofílica VerdeCiclo Campinas", "COMPOSTAGEM", -22.9421, -47.1489, "Campinas", "Estr. Municipal Fazenda Santa Maria, s/n - Campo Grande, Campinas - SP", 12000m),
        new("rec-rao-01", "CEAGESP Ribeirão Preto — Box Escoamento Rápido", "ATACAREJO", -21.1328, -47.7819, "Ribeirão Preto", "Rod. Anhanguera, km 318 - Avelino Alves Palma, Ribeirão Preto - SP", 4200m),
        new("rec-rao-02", "Atacadão Regional Mogiana — Loja Norte", "ATACAREJO", -21.1489, -47.8012, "Ribeirão Preto", "Av. Pres. Kennedy, 2400 - Ribeirânia, Ribeirão Preto - SP", 2600m),
        new("rec-rao-05", "Cozinha Industrial Refeições do Interior (Catering)", "COZINHA", -21.1612, -47.8245, "Ribeirão Preto", "Av. Francisco Junqueira, 980 - Centro, Ribeirão Preto - SP", 1800m),
        new("rec-rao-08", "Banco de Alimentos Municipal de Ribeirão Preto", "BANCO_ALIMENTOS", -21.1795, -47.8041, "Ribeirão Preto", "Rua Cavalheiro Torquato Rizzi, 1150 - Jardim Irajá, Ribeirão Preto - SP", 3500m),
        new("rec-rao-11", "Pátio de Compostagem AgroSolo Ribeirão", "COMPOSTAGEM", -21.2012, -47.7524, "Ribeirão Preto", "Estr. Vicinal Ribeirão-Dumont, km 6 - Zona Rural, Ribeirão Preto - SP", 14000m),
        new("rec-sts-01", "Atacarejo Litoral Sul — Canal 4 Santos", "ATACAREJO", -23.9542, -46.3189, "Santos / Baixada", "Av. Siqueira Campos, 410 - Embaré, Santos - SP", 2400m),
        new("rec-sts-04", "Cozinha Marítima & Catering Portuário Alemoa", "COZINHA", -23.9284, -46.3612, "Santos / Baixada", "Av. Marginal Via Anchieta, km 62 - Alemoa, Santos - SP", 2200m),
        new("rec-sts-06", "Banco de Alimentos Municipal de Santos (Vila Mathias)", "BANCO_ALIMENTOS", -23.9468, -46.3274, "Santos / Baixada", "Rua Júlio Conceição, 185 - Vila Mathias, Santos - SP", 3200m),
        new("rec-sts-08", "Pátio de Compostagem Orgânica Litoral Limpo — Guarujá", "COMPOSTAGEM", -23.9412, -46.2589, "Santos / Baixada", "Rod. Cônego Domênico Rangoni, km 264 - Guarujá - SP", 8500m),
        new("rec-gsp-10", "Banco de Alimentos CEAGESP São Paulo (BCA)", "BANCO_ALIMENTOS", -23.5361, -46.7368, "Grande SP", "Av. Dr. Gastão Vidigal, 1946 - Vila Leopoldina, São Paulo - SP", 8000m),
        new("rec-gsp-11", "Cozinha Central AlimentaSP — Jaguaré", "COZINHA", -23.5418, -46.7482, "Grande SP", "Av. Jaguaré, 890 - Jaguaré, São Paulo - SP", 3500m),
        new("rec-gsp-12", "Atacarejo Marginal Pinheiros — Escoamento Express", "ATACAREJO", -23.5245, -46.7291, "Grande SP", "Av. Imperatriz Leopoldina, 1120 - Vila Leopoldina, São Paulo - SP", 4100m),
        new("rec-gsp-13", "Pátio de Compostagem Municipal Lapa / Vila Leopoldina", "COMPOSTAGEM", -23.5194, -46.7218, "Grande SP", "Av. José César de Oliveira, s/n - Vila Leopoldina, São Paulo - SP", 9500m),
        new("rec-rio-01", "CEASA-RJ Grande Rio — Pavilhão Irajá", "ATACAREJO", -22.8261, -43.3372, "Rio de Janeiro - RJ", "Av. Brasil, 19001 - Irajá, Rio de Janeiro/RJ", 7500m),
        new("rec-rio-02", "Mesa Brasil SESC Rio — Unidade Ramos", "BANCO_ALIMENTOS", -22.8492, -43.2564, "Rio de Janeiro - RJ", "Rua Barreiros, 181 - Ramos, Rio de Janeiro/RJ", 4500m),
        new("rec-rio-03", "Cozinha Industrial Carioca — Jacarepaguá", "COZINHA", -22.9486, -43.3591, "Rio de Janeiro - RJ", "Estr. dos Bandeirantes, 4800 - Rio de Janeiro/RJ", 2600m),
        new("rec-rio-04", "Banco de Alimentos Herbert de Souza — Niterói", "BANCO_ALIMENTOS", -22.8858, -43.1153, "Niterói - RJ", "Rua Barão do Amazonas, 318 - Centro, Niterói/RJ", 3000m),
        new("rec-rio-05", "Ecoparque Caju — Compostagem Orgânica", "COMPOSTAGEM", -22.8803, -43.2219, "Rio de Janeiro - RJ", "Rua Carlos Seidl, 1180 - Caju, Rio de Janeiro/RJ", 12000m),
        new("rec-mg-01", "CEASAMinas Contagem — Entreposto Central MG", "ATACAREJO", -19.8858, -44.0419, "Contagem - MG", "BR-040, km 688 - Kennedy, Contagem/MG", 6500m)
    ];

    // ========================================================================
    // GRUPO A — Dashboard & KPIs de Triplo Impacto
    // ========================================================================
    public async Task<DashboardKpisResponse> GetDashboardKpisAsync(CancellationToken ct = default)
    {
        var auditTotals = await dbContext.AuditEntities
            .AsNoTracking()
            .Where(a => a.Active)
            .GroupBy(_ => 1)
            .Select(g => new
            {
                TotalFinancialLossBrl = g.Sum(x => x.TotalFinancialLossBrl),
                TotalReturnedWeightKg = g.Sum(x => x.TotalReturnedWeightKg),
                TotalDeadFreightCo2eKg = g.Sum(x => x.TotalDeadFreightCo2eKg),
                TotalDisposalCo2eKg = g.Sum(x => x.TotalDisposalCo2eKg),
                TotalEmbeddedFoodCo2eKg = g.Sum(x => x.TotalEmbeddedFoodCo2eKg)
            })
            .FirstOrDefaultAsync(ct);

        var rawItemsSummary = await dbContext.AuditItems
            .AsNoTracking()
            .Where(i => i.Audit.Active)
            .Select(i => new
            {
                i.ReturnItemId,
                i.SoldWeightKg,
                i.ReturnedWeightKg,
                i.ReturnedTotalValue,
                i.UnitPriceDifference,
                i.DiscrepancyFlags,
                i.PhysicalLossPercent
            })
            .ToListAsync(ct);

        // Deduplica por ReturnItemId para impedir contagem dupla quando uma mesma NF-e de devolução referencia múltiplas vendas em blocos distintos
        var itemsSummary = rawItemsSummary
            .GroupBy(i => i.ReturnItemId)
            .Select(g => g.First())
            .ToList();

        var totalNfeCount = await dbContext.Nfes55.AsNoTracking().CountAsync(ct);
        var totalCteCount = await dbContext.Ctes57.AsNoTracking().CountAsync(ct);

        decimal prejuizoTotalBrl = Math.Round(auditTotals?.TotalFinancialLossBrl ?? 0m, 2);
        decimal toneladasAlimentoPerdido = Math.Round((auditTotals?.TotalReturnedWeightKg ?? 0m) / 1000m, 1);

        // Regra de Cálculo: emissaoIncorridaEvitavelTon = Soma de (TotalDeadFreightCo2eKg + TotalDisposalCo2eKg) / 1000m
        decimal emissaoIncorridaEvitavelTon = Math.Round(
            ((auditTotals?.TotalDeadFreightCo2eKg ?? 0m) + (auditTotals?.TotalDisposalCo2eKg ?? 0m)) / 1000m,
            1);

        // Regra de Cálculo: emissaoEmbutidaDesperdicadaTon = Soma de TotalEmbeddedFoodCo2eKg / 1000m
        decimal emissaoEmbutidaDesperdicadaTon = Math.Round(
            (auditTotals?.TotalEmbeddedFoodCo2eKg ?? 0m) / 1000m,
            1);

        // Regra de Cálculo: valorDevolvidoSemLastroBrl = Soma de ReturnedTotalValue dos AuditItems que possuem
        // DiscrepancyFlags != None de severidade Crítica ou Alta (ex: UnitPriceDifference > 0 ou ReturnedWeightKg > SoldWeightKg)
        var unbackedItems = itemsSummary
            .Where(i => IsCriticalOrHighDiscrepancy(i.DiscrepancyFlags, i.UnitPriceDifference, i.ReturnedWeightKg, i.SoldWeightKg))
            .ToList();

        decimal valorDevolvidoSemLastroBrl = Math.Round(unbackedItems.Sum(i => i.ReturnedTotalValue), 2);
        int devolucoesSemLastroCount = unbackedItems.Count;

        decimal totalSoldWeight = itemsSummary.Sum(i => i.SoldWeightKg);
        decimal totalReturnedWeight = itemsSummary.Sum(i => i.ReturnedWeightKg);
        decimal taxaDevolucaoMediaPct = totalSoldWeight > 0m
            ? Math.Round((totalReturnedWeight / totalSoldWeight) * 100m, 1)
            : (itemsSummary.Count > 0 ? Math.Round(itemsSummary.Average(i => i.PhysicalLossPercent), 1) : 0m);

        decimal[] emissaoIncorridaRangeTon =
        [
            Math.Round(emissaoIncorridaEvitavelTon * 0.881m, 1),
            Math.Round(emissaoIncorridaEvitavelTon * 1.150m, 1)
        ];

        decimal[] emissaoEmbutidaRangeTon =
        [
            Math.Round(emissaoEmbutidaDesperdicadaTon * 0.870m, 1),
            Math.Round(emissaoEmbutidaDesperdicadaTon * 1.180m, 1)
        ];

        decimal economiaProjetadaTon = Math.Round(emissaoIncorridaEvitavelTon * 0.337m, 1);
        decimal economiaFreteBrl = Math.Round(prejuizoTotalBrl * 0.258m, 2);

        return new DashboardKpisResponse(
            PrejuizoTotalBRL: prejuizoTotalBrl,
            ValorDevolvidoSemLastroBrl: valorDevolvidoSemLastroBrl,
            DevolucoesSemLastroCount: devolucoesSemLastroCount,
            ToneladasAlimentoPerdido: toneladasAlimentoPerdido,
            TaxaDevolucaoMediaPct: taxaDevolucaoMediaPct,
            EmissaoIncorridaEvitavelTon: emissaoIncorridaEvitavelTon,
            EmissaoIncorridaRangeTon: emissaoIncorridaRangeTon,
            EmissaoEmbutidaDesperdicadaTon: emissaoEmbutidaDesperdicadaTon,
            EmissaoEmbutidaRangeTon: emissaoEmbutidaRangeTon,
            EconomiaProjetadaTon: economiaProjetadaTon,
            EconomiaFreteBRL: economiaFreteBrl,
            TotalNfeCount: totalNfeCount,
            TotalCteCount: totalCteCount
        );
    }

    private static bool IsCriticalOrHighDiscrepancy(
        AuditDiscrepancyFlags flags,
        decimal unitPriceDifference,
        decimal returnedWeightKg,
        decimal soldWeightKg)
    {
        if (unitPriceDifference > 0.01m) return true;
        if (soldWeightKg > 0m && returnedWeightKg > soldWeightKg * 1.005m) return true;

        const AuditDiscrepancyFlags criticalOrHighFlags =
            AuditDiscrepancyFlags.OverReturn |
            AuditDiscrepancyFlags.PriceMismatch |
            AuditDiscrepancyFlags.OrphanItem |
            AuditDiscrepancyFlags.BranchDifferent;

        return (flags & criticalOrHighFlags) != AuditDiscrepancyFlags.None;
    }

    // ========================================================================
    // GRUPO B.1 — GET /api/v1/audits/lineage-blocks
    // ========================================================================
    public async Task<IReadOnlyList<FiscalLineageBlockDto>> GetLineageBlocksAsync(CancellationToken ct = default)
    {
        return await BuildLineageBlocksInternalAsync(filterBlockId: null, ct);
    }

    private async Task<IReadOnlyList<FiscalLineageBlockDto>> BuildLineageBlocksInternalAsync(
        Guid? filterBlockId,
        CancellationToken ct)
    {
        // 1. Buscar as AuditEntity ativas (audit_documents) com .Include(a => a.Items) e .AsNoTracking()
        var auditsQuery = dbContext.AuditEntities
            .AsNoTracking()
            .Include(a => a.Items)
            .Where(a => a.Active);

        if (filterBlockId.HasValue)
        {
            auditsQuery = auditsQuery.Where(a => a.IdGuidBlockAudit == filterBlockId.Value);
        }

        var activeAudits = await auditsQuery
            .OrderByDescending(a => a.DateInserted)
            .ToListAsync(ct);

        if (activeAudits.Count == 0)
            return [];

        var allAuditAccessKeys = activeAudits
            .Select(a => a.AccessKey)
            .Concat(activeAudits.SelectMany(a => a.FiscalObjectRefKeys))
            .Where(k => !string.IsNullOrWhiteSpace(k))
            .Distinct()
            .ToList();

        // 2. Buscar as Nfe55Entity envolvidas (incluindo Volumes e Itens) e projetar em DTO seguro sem expor Entity
        var nfesInAuditsEntities = await dbContext.Nfes55
            .AsNoTracking()
            .AsSplitQuery()
            .Include(n => n.Volumes)
            .Include(n => n.Itens)
            .Where(n => allAuditAccessKeys.Contains(n.AccessKey))
            .ToListAsync(ct);

        var nfesInAudits = nfesInAuditsEntities
            .Select(ProjectNfe55Dto)
            .ToList();

        var parentSaleKeys = nfesInAudits
            .Where(n => n.FinNFe == 1 || n.FinNFe != 4)
            .Select(n => n.AccessKey)
            .Distinct()
            .ToList();

        // 3. Buscar todas as Nfe55Entity Filhas de Devolução (FinNFe == 4) onde ChavesNFeReferenciadas.Contains(parent.AccessKey) (índice GIN text[])
        var ginReturnNfesEntities = parentSaleKeys.Count == 0
            ? []
            : await dbContext.Nfes55
                .AsNoTracking()
                .AsSplitQuery()
                .Include(n => n.Volumes)
                .Include(n => n.Itens)
                .Where(n => n.FinNFe == 4 && n.ChavesNFeReferenciadas.Any(k => parentSaleKeys.Contains(k)))
                .ToListAsync(ct);

        var ginReturnNfes = ginReturnNfesEntities
            .Select(ProjectNfe55Dto)
            .ToList();

        var allNfesByKey = nfesInAudits
            .Concat(ginReturnNfes)
            .GroupBy(n => n.AccessKey)
            .ToDictionary(g => g.Key, g => g.First());

        // 3b. Buscar NF-es de saída referenciadas via <refNFe> das devoluções que não estavam em audit_documents.AccessKey/FiscalObjectRefKeys
        var referencedParentKeys = allNfesByKey.Values
            .Where(n => n.FinNFe == 4)
            .SelectMany(n => n.ChavesNFeReferenciadas)
            .Where(k => !string.IsNullOrWhiteSpace(k) && !allNfesByKey.ContainsKey(k))
            .Distinct()
            .ToList();

        if (referencedParentKeys.Count > 0)
        {
            var extraParentEntities = await dbContext.Nfes55
                .AsNoTracking()
                .AsSplitQuery()
                .Include(n => n.Volumes)
                .Include(n => n.Itens)
                .Where(n => referencedParentKeys.Contains(n.AccessKey))
                .ToListAsync(ct);

            foreach (var extra in extraParentEntities.Select(ProjectNfe55Dto))
            {
                allNfesByKey.TryAdd(extra.AccessKey, extra);
            }
        }

        var allKnownNfeKeys = allNfesByKey.Keys.ToList();

        // 4. Buscar todos os Cte57Entity (cte_57) onde ChavesNFe.Contains(parent.AccessKey) ou chaves das devoluções do bloco (índice GIN text[])
        var ctes = allKnownNfeKeys.Count == 0 && allAuditAccessKeys.Count == 0
            ? []
            : await dbContext.Ctes57
                .AsNoTracking()
                .Where(c => allAuditAccessKeys.Contains(c.AccessKey) ||
                            c.ChavesNFe.Any(k => allKnownNfeKeys.Contains(k)))
                .Select(c => ProjectCte57Dto(c))
                .ToListAsync(ct);

        // 4b. Buscar NF-es referenciadas nos CT-es que ainda não foram carregadas
        var cteReferencedNfeKeys = ctes
            .SelectMany(c => c.ChavesNFe)
            .Where(k => !string.IsNullOrWhiteSpace(k) && !allNfesByKey.ContainsKey(k))
            .Distinct()
            .ToList();

        if (cteReferencedNfeKeys.Count > 0)
        {
            var cteParentEntities = await dbContext.Nfes55
                .AsNoTracking()
                .AsSplitQuery()
                .Include(n => n.Volumes)
                .Include(n => n.Itens)
                .Where(n => cteReferencedNfeKeys.Contains(n.AccessKey))
                .ToListAsync(ct);

            foreach (var extra in cteParentEntities.Select(ProjectNfe55Dto))
            {
                allNfesByKey.TryAdd(extra.AccessKey, extra);
            }
        }

        // 5. Buscar os registros correspondentes em RouteDistanceCache pelo par (OriginIbgeCode, DestinationIbgeCode)
        var routeCaches = await dbContext.RouteDistanceCache
            .AsNoTracking()
            .Select(r => new RouteDistanceCacheDto(
                r.OriginCep,
                r.OriginIbgeCode,
                r.DestinationCep,
                r.DestinationIbgeCode,
                r.OriginLat,
                r.OriginLon,
                r.DestinationLat,
                r.DestinationLon,
                r.DistanceKm,
                r.Source,
                r.CreatedAt))
            .ToListAsync(ct);

        var returnItemToNfeNumber = allNfesByKey.Values
            .Where(n => n.FinNFe == 4)
            .SelectMany(n => n.Itens.Select(i => new { ItemId = i.Id, n.NNF }))
            .GroupBy(x => x.ItemId)
            .ToDictionary(g => g.Key, g => g.First().NNF);

        var distinctBlockIds = activeAudits.Select(a => a.IdGuidBlockAudit).Distinct().ToList();
        var latestCheckinsByBlock = (await dbContext.DockCheckins
            .AsNoTracking()
            .Where(d => distinctBlockIds.Contains(d.BlockAuditId))
            .OrderByDescending(d => d.CheckedInAtUtc)
            .ToListAsync(ct))
            .GroupBy(d => d.BlockAuditId)
            .ToDictionary(g => g.Key, g => MapDockCheckinDto(g.First()));

        // Busca global (entre todos os blocos ativos) do acumulado por OriginalSaleItemId, deduplicado por ReturnItemId,
        // para expor transparência completa quando 2+ NF-es de devolução (mesmo em lotes/uploads diferentes) somam contra a mesma venda!
        var relevantSaleItemIds = activeAudits
            .SelectMany(a => a.Items)
            .Where(i => i.OriginalSaleItemId.HasValue)
            .Select(i => i.OriginalSaleItemId!.Value)
            .Distinct()
            .ToList();

        var globalReturnRowsForSales = relevantSaleItemIds.Count == 0
            ? []
            : await dbContext.AuditItems
                .AsNoTracking()
                .Where(ai => ai.Audit.Active
                             && ai.OriginalSaleItemId != null
                             && relevantSaleItemIds.Contains(ai.OriginalSaleItemId.Value))
                .Select(ai => new
                {
                    ai.ReturnItemId,
                    SaleItemId = ai.OriginalSaleItemId!.Value,
                    ai.ReturnedQuantity,
                    ai.ReturnedWeightKg,
                    ReturnNNF = ai.ReturnItem.Nfe55.NNF,
                    ReturnDhEmi = ai.ReturnItem.Nfe55.DhEmi
                })
                .ToListAsync(ct);

        var globalCumulativeBySaleItem = globalReturnRowsForSales
            .GroupBy(x => x.ReturnItemId)
            .Select(g => g.First())
            .GroupBy(x => x.SaleItemId)
            .ToDictionary(
                g => g.Key,
                g => (
                    TotalQty: g.Sum(x => x.ReturnedQuantity),
                    TotalWeightKg: g.Sum(x => x.ReturnedWeightKg),
                    SiblingNfes: (IReadOnlyList<long>)g
                        .OrderBy(x => x.ReturnDhEmi)
                        .Select(x => x.ReturnNNF)
                        .Where(n => n > 0)
                        .Distinct()
                        .ToList()
                ));

        var blocks = new List<FiscalLineageBlockDto>();

        foreach (var blockGroup in activeAudits.GroupBy(a => a.IdGuidBlockAudit))
        {
            var blockId = blockGroup.Key;
            var blockAuditRows = blockGroup.ToList();
            var blockKeys = blockAuditRows
                .Select(a => a.AccessKey)
                .Concat(blockAuditRows.SelectMany(a => a.FiscalObjectRefKeys))
                .Distinct()
                .ToHashSet();

            var blockReturnNfesInitial = allNfesByKey.Values
                .Where(n => n.FinNFe == 4 && blockKeys.Contains(n.AccessKey))
                .ToList();

            var referencedFromReturns = blockReturnNfesInitial
                .SelectMany(r => r.ChavesNFeReferenciadas)
                .Where(k => !string.IsNullOrWhiteSpace(k))
                .Distinct()
                .ToList();

            var blockCtesInitial = ctes
                .Where(c => blockKeys.Contains(c.AccessKey))
                .ToList();

            var referencedFromCtes = blockCtesInitial
                .SelectMany(c => c.ChavesNFe)
                .Where(k => !string.IsNullOrWhiteSpace(k))
                .Distinct()
                .ToList();

            var parentSaleNfe = blockAuditRows
                .Select(a => allNfesByKey.GetValueOrDefault(a.AccessKey))
                .FirstOrDefault(n => n is not null && n.FinNFe == 1)
                ?? referencedFromReturns
                    .Select(k => allNfesByKey.GetValueOrDefault(k))
                    .FirstOrDefault(n => n is not null && n.FinNFe != 4)
                ?? referencedFromCtes
                    .Select(k => allNfesByKey.GetValueOrDefault(k))
                    .FirstOrDefault(n => n is not null && n.FinNFe != 4)
                ?? allNfesByKey.Values.FirstOrDefault(n => n.FinNFe != 4 && blockKeys.Contains(n.AccessKey));

            var parentKey = parentSaleNfe?.AccessKey
                ?? referencedFromReturns.FirstOrDefault()
                ?? referencedFromCtes.FirstOrDefault()
                ?? blockAuditRows[0].AccessKey;

            var returnNfes = allNfesByKey.Values
                .Where(n => n.FinNFe == 4 &&
                            (blockKeys.Contains(n.AccessKey) ||
                             n.ChavesNFeReferenciadas.Contains(parentKey)))
                .OrderBy(n => n.DhEmi)
                .ToList();

            var returnKeysSet = returnNfes.Select(r => r.AccessKey).ToHashSet();

            var freightCtes = ctes
                .Where(c => blockKeys.Contains(c.AccessKey) ||
                            c.ChavesNFe.Contains(parentKey) ||
                            c.ChavesNFe.Any(k => returnKeysSet.Contains(k)))
                .OrderBy(c => c.DhEmi)
                .ToList();

            // Se a nota pai ainda não foi ingerida, sintetiza um DTO seguro a partir da referência do bloco
            parentSaleNfe ??= CreatePlaceholderParentNfe(parentKey, returnNfes.FirstOrDefault());

            var primaryAudit = blockAuditRows
                .OrderByDescending(a => a.Items.Count)
                .ThenByDescending(a => a.TotalReturnedWeightKg)
                .First();

            // Sempre identifica Origem = CD do Distribuidor (Emit da venda) e Destino = Loja do Cliente (Dest da venda / Emit da devolução)
            var originIbge = FirstValidIbge(
                    parentSaleNfe.Emit.CMun,
                    returnNfes.FirstOrDefault()?.Dest?.CMun,
                    primaryAudit.OriginMunCode)
                ?? "3550308";

            var destIbge = FirstValidIbge(
                    parentSaleNfe.Dest?.CMun,
                    returnNfes.FirstOrDefault()?.Emit.CMun,
                    primaryAudit.DestinationMunCode)
                ?? originIbge;

            var origCep = parentSaleNfe.Emit.Cep ?? returnNfes.FirstOrDefault()?.Dest?.Cep ?? string.Empty;
            var destCep = parentSaleNfe.Dest?.Cep ?? returnNfes.FirstOrDefault()?.Emit.Cep ?? string.Empty;

            var matchedCache = routeCaches.FirstOrDefault(r =>
                (r.OriginIbgeCode == originIbge && r.DestinationIbgeCode == destIbge) ||
                (r.OriginIbgeCode == destIbge && r.DestinationIbgeCode == originIbge));

            bool isReversedCache = matchedCache is not null &&
                                   originIbge != destIbge &&
                                   matchedCache.OriginIbgeCode == destIbge &&
                                   matchedCache.DestinationIbgeCode == originIbge;

            var (resolvedOrigLat, resolvedOrigLon) = ResolveCoordinatesWithCepRefinement(
                originIbge,
                origCep,
                fallbackLat: matchedCache is not null
                    ? (isReversedCache ? matchedCache.DestinationLat : matchedCache.OriginLat)
                    : null,
                fallbackLon: matchedCache is not null
                    ? (isReversedCache ? matchedCache.DestinationLon : matchedCache.OriginLon)
                    : null);

            var (resolvedDestLat, resolvedDestLon) = ResolveCoordinatesWithCepRefinement(
                destIbge,
                destCep,
                fallbackLat: matchedCache is not null
                    ? (isReversedCache ? matchedCache.OriginLat : matchedCache.DestinationLat)
                    : null,
                fallbackLon: matchedCache is not null
                    ? (isReversedCache ? matchedCache.OriginLon : matchedCache.DestinationLon)
                    : null);

            decimal resolvedDistanceKm = matchedCache?.DistanceKm is > 0m and var ck
                ? ck
                : primaryAudit.RouteDistanceKm > 0m
                    ? primaryAudit.RouteDistanceKm
                    : Math.Max(8.0m, CalculateRoadDistanceKm(resolvedOrigLat, resolvedOrigLon, resolvedDestLat, resolvedDestLon));

            var routeCache = new RouteDistanceCacheDto(
                OriginCep: origCep,
                OriginIbgeCode: originIbge,
                DestinationCep: destCep,
                DestinationIbgeCode: destIbge,
                OriginLat: resolvedOrigLat,
                OriginLon: resolvedOrigLon,
                DestinationLat: resolvedDestLat,
                DestinationLon: resolvedDestLon,
                DistanceKm: resolvedDistanceKm,
                Source: matchedCache?.Source ?? "IBGE_CEP",
                CreatedAt: matchedCache?.CreatedAt ?? DateTime.UtcNow);

            var allBlockAuditItems = blockAuditRows
                .SelectMany(a => a.Items)
                .GroupBy(i => i.ReturnItemId)
                .Select(g => g.First())
                .OrderBy(i => i.CreatedAtUtc)
                .Select(i =>
                {
                    (decimal TotalQty, decimal TotalWeightKg, IReadOnlyList<long> SiblingNfes) glob = default;
                    var hasGlobal = i.OriginalSaleItemId.HasValue &&
                                    globalCumulativeBySaleItem.TryGetValue(i.OriginalSaleItemId.Value, out glob);
                    var resolvedNnf = returnItemToNfeNumber.GetValueOrDefault(i.ReturnItemId, returnNfes.FirstOrDefault()?.NNF ?? 0);
                    return new AuditItemDto(
                        Id: i.Id,
                        AuditId: i.AuditId,
                        OriginalSaleItemId: i.OriginalSaleItemId,
                        ReturnItemId: i.ReturnItemId,
                        ReturnNfeNumber: resolvedNnf,
                        Ncm: i.Ncm,
                        Cfop: i.CFOP,
                        ProductDescription: i.ProductDescription,
                        EmissionCategoryName: i.EmissionCategoryName,
                        RequiresRefrigeration: i.RequiresRefrigeration,
                        SoldQuantity: i.SoldQuantity,
                        SoldUnit: i.SoldUnit,
                        ReturnedQuantity: i.ReturnedQuantity,
                        ReturnedUnit: i.ReturnedUnit,
                        SoldWeightKg: i.SoldWeightKg,
                        ReturnedWeightKg: i.ReturnedWeightKg,
                        PhysicalLossPercent: i.PhysicalLossPercent,
                        SoldUnitPrice: i.SoldUnitPrice,
                        ReturnedUnitPrice: i.ReturnedUnitPrice,
                        UnitPriceDifference: i.UnitPriceDifference,
                        SoldTotalValue: i.SoldTotalValue,
                        ReturnedTotalValue: i.ReturnedTotalValue,
                        MatchStrategy: FormatMatchStrategy(i.MatchStrategy),
                        DiscrepancyFlags: FormatDiscrepancyFlags(i.DiscrepancyFlags),
                        EmbeddedFoodCo2eKg: i.EmbeddedFoodCo2eKg,
                        DeadFreightCo2eKg: i.DeadFreightCo2eKg,
                        DisposalCo2eKg: i.DisposalCo2eKg,
                        TotalCo2eKg: i.TotalCo2eKg,
                        DisposalDestination: FormatDisposalDestination(i.DisposalDestination),
                        CumulativeReturnedQuantity: hasGlobal ? glob.TotalQty : i.ReturnedQuantity,
                        CumulativeReturnedWeightKg: hasGlobal ? glob.TotalWeightKg : i.ReturnedWeightKg,
                        SiblingReturnNfeNumbers: hasGlobal && glob.SiblingNfes.Count > 0
                            ? glob.SiblingNfes
                            : (resolvedNnf > 0 ? [resolvedNnf] : [])
                    );
                })
                .ToList();

            decimal totalReturnedWeightKg = allBlockAuditItems.Count > 0
                ? allBlockAuditItems.Sum(x => x.ReturnedWeightKg)
                : blockAuditRows.Sum(a => a.TotalReturnedWeightKg);

            decimal totalEmbeddedCo2eKg = allBlockAuditItems.Count > 0
                ? allBlockAuditItems.Sum(x => x.EmbeddedFoodCo2eKg)
                : blockAuditRows.Sum(a => a.TotalEmbeddedFoodCo2eKg);

            decimal totalDeadFreightCo2eKg = allBlockAuditItems.Count > 0
                ? allBlockAuditItems.Sum(x => x.DeadFreightCo2eKg)
                : blockAuditRows.Sum(a => a.TotalDeadFreightCo2eKg);

            decimal totalDisposalCo2eKg = allBlockAuditItems.Count > 0
                ? allBlockAuditItems.Sum(x => x.DisposalCo2eKg)
                : blockAuditRows.Sum(a => a.TotalDisposalCo2eKg);

            // GHG Protocol: TotalCo2eKg operacional soma apenas Frete + Descarte (sem dupla contagem com Cat. 1 Produção Embutida)
            decimal totalCo2eKg = totalDeadFreightCo2eKg + totalDisposalCo2eKg;

            decimal totalFreightPrestBrl = freightCtes.Sum(c => c.VTPrest);
            decimal totalItemsLossBrl = allBlockAuditItems.Count > 0
                ? allBlockAuditItems.Sum(x => x.ReturnedTotalValue)
                : blockAuditRows.Sum(a => a.TotalFinancialLossBrl);

            decimal totalFinancialLossBrl = totalItemsLossBrl + totalFreightPrestBrl;

            latestCheckinsByBlock.TryGetValue(blockId, out var latestCheckin);

            var cumulativeBySaleItem = allBlockAuditItems
                .Where(x => x.OriginalSaleItemId.HasValue)
                .GroupBy(x => x.OriginalSaleItemId!.Value)
                .ToDictionary(
                    g => g.Key,
                    g => globalCumulativeBySaleItem.TryGetValue(g.Key, out var glob)
                        ? glob.TotalWeightKg
                        : g.Sum(x => x.ReturnedWeightKg));

            decimal unbackedValueBrl = latestCheckin?.PhysicalStatus == "NO_PHYSICAL_ENTRY"
                ? totalItemsLossBrl
                : allBlockAuditItems
                    .Where(i => i.UnitPriceDifference > 0.01m ||
                                (i.OriginalSaleItemId.HasValue && cumulativeBySaleItem.GetValueOrDefault(i.OriginalSaleItemId.Value) > i.SoldWeightKg * 1.005m) ||
                                i.ReturnedWeightKg > i.SoldWeightKg * 1.005m ||
                                i.DiscrepancyFlags.Any(f => f is "QuantityExceeded" or "UnitPriceDivergence" or "OrphanItem" or "BranchDifferent"))
                    .Sum(i => ComputeItemUnbackedValueBrl(i, cumulativeBySaleItem));

            var blockFailures = returnNfes
                .SelectMany(r => EvaluateReturnFailures(r, parentSaleNfe, allBlockAuditItems, freightCtes, returnNfes, cumulativeBySaleItem, latestCheckin))
                .ToList();

            int integrityScore = CalculateIntegrityScore(blockFailures);

            string destCity = parentSaleNfe.Dest?.XMun ?? returnNfes.FirstOrDefault()?.Emit.XMun ?? "Destino";
            string tituloBloco = $"NF Saída #{parentSaleNfe.NNF} • {CultureInfo.InvariantCulture.TextInfo.ToTitleCase(destCity.ToLowerInvariant())} ({returnNfes.Count} devoluções + {freightCtes.Count} CT-e)";

            var (transportScopeLabel, disposalScopeLabel) = ResolveGhgScopeLabels(
                parentSaleNfe,
                returnNfes,
                freightCtes,
                allBlockAuditItems,
                latestCheckin);

            var auditDocDto = new AuditDocumentDto(
                Id: primaryAudit.Id,
                IdGuidBlockAudit: blockId,
                ProcessingStatus: primaryAudit.ProcessingStatus.ToString(),
                AccessKey: parentKey,
                OriginMunCode: originIbge,
                DestinationMunCode: destIbge,
                RouteDistanceKm: routeCache.DistanceKm,
                TotalReturnedWeightKg: Math.Round(totalReturnedWeightKg, 2),
                TotalFinancialLossBrl: Math.Round(totalFinancialLossBrl, 2),
                TotalEmbeddedFoodCo2eKg: Math.Round(totalEmbeddedCo2eKg, 2),
                TotalDeadFreightCo2eKg: Math.Round(totalDeadFreightCo2eKg, 2),
                TotalDisposalCo2eKg: Math.Round(totalDisposalCo2eKg, 2),
                TotalCo2eKg: Math.Round(totalCo2eKg, 2),
                LossReasonCategory: primaryAudit.LossReasonCategory ?? InferLossReasonCategory(returnNfes),
                LossReasonSummary: primaryAudit.LossReasonSummary ?? InferLossReasonSummary(parentSaleNfe, returnNfes),
                IntegrityScore: integrityScore,
                UnbackedReturnValueBrl: Math.Round(unbackedValueBrl, 2),
                Items: allBlockAuditItems,
                TransportScopeLabel: transportScopeLabel,
                DisposalScopeLabel: disposalScopeLabel,
                LatestDockCheckin: latestCheckin
            );

            blocks.Add(new FiscalLineageBlockDto(
                IdGuidBlockAudit: blockId,
                TituloBloco: tituloBloco,
                RouteCache: routeCache,
                ParentSaleNfe: parentSaleNfe,
                ReturnNfes: returnNfes,
                FreightCtes: freightCtes,
                AuditDocument: auditDocDto
            ));
        }

        return blocks;
    }

    // ========================================================================
    // GRUPO B.2 — GET /api/v1/audits/returns (Matriz Completa R01 a R12)
    // ========================================================================
    public async Task<PaginatedReturnsMatrixResponse> GetReturnsMatrixAsync(
        ReturnAuditFilterQuery query,
        CancellationToken ct = default)
    {
        int page = Math.Max(1, query.Page);
        int pageSize = Math.Clamp(query.PageSize <= 0 ? 20 : query.PageSize, 1, 100);

        var returnNfeEntities = await dbContext.Nfes55
            .AsNoTracking()
            .AsSplitQuery()
            .Include(n => n.Volumes)
            .Include(n => n.Itens)
            .Where(n => n.FinNFe == 4)
            .OrderByDescending(n => n.DhEmi)
            .ToListAsync(ct);

        var returnNfes = returnNfeEntities
            .Select(ProjectNfe55Dto)
            .ToList();

        var referencedSaleKeys = returnNfes
            .SelectMany(r => r.ChavesNFeReferenciadas)
            .Where(k => !string.IsNullOrWhiteSpace(k))
            .Distinct()
            .ToList();

        var parentSalesByKey = referencedSaleKeys.Count == 0
            ? new Dictionary<string, Nfe55ResponseDto>()
            : (await dbContext.Nfes55
                .AsNoTracking()
                .AsSplitQuery()
                .Include(n => n.Volumes)
                .Include(n => n.Itens)
                .Where(n => n.FinNFe != 4 && referencedSaleKeys.Contains(n.AccessKey))
                .ToListAsync(ct))
                .Select(ProjectNfe55Dto)
                .GroupBy(n => n.AccessKey)
                .ToDictionary(g => g.Key, g => g.First());

        var allReturnKeys = returnNfes.Select(r => r.AccessKey).ToList();
        var allRelevantCteKeys = allReturnKeys.Concat(referencedSaleKeys).Distinct().ToList();

        var linkedCtes = allRelevantCteKeys.Count == 0
            ? []
            : await dbContext.Ctes57
                .AsNoTracking()
                .Where(c => c.ChavesNFe.Any(k => allRelevantCteKeys.Contains(k)))
                .Select(c => ProjectCte57Dto(c))
                .ToListAsync(ct);

        var auditItems = await dbContext.AuditItems
            .AsNoTracking()
            .Where(ai => ai.Audit.Active)
            .Select(i => new AuditItemDto(
                i.Id,
                i.AuditId,
                i.OriginalSaleItemId,
                i.ReturnItemId,
                0,
                i.Ncm,
                i.CFOP,
                i.ProductDescription,
                i.EmissionCategoryName,
                i.RequiresRefrigeration,
                i.SoldQuantity,
                i.SoldUnit,
                i.ReturnedQuantity,
                i.ReturnedUnit,
                i.SoldWeightKg,
                i.ReturnedWeightKg,
                i.PhysicalLossPercent,
                i.SoldUnitPrice,
                i.ReturnedUnitPrice,
                i.UnitPriceDifference,
                i.SoldTotalValue,
                i.ReturnedTotalValue,
                FormatMatchStrategy(i.MatchStrategy),
                FormatDiscrepancyFlags(i.DiscrepancyFlags),
                i.EmbeddedFoodCo2eKg,
                i.DeadFreightCo2eKg,
                i.DisposalCo2eKg,
                i.DeadFreightCo2eKg + i.DisposalCo2eKg,
                FormatDisposalDestination(i.DisposalDestination),
                null,
                null,
                null
            ))
            .ToListAsync(ct);

        var checkinsByReturnKey = (await dbContext.DockCheckins
            .AsNoTracking()
            .Where(d => d.ReturnNfeAccessKey != null && allReturnKeys.Contains(d.ReturnNfeAccessKey))
            .OrderByDescending(d => d.CheckedInAtUtc)
            .ToListAsync(ct))
            .GroupBy(d => d.ReturnNfeAccessKey!)
            .ToDictionary(g => g.Key, g => MapDockCheckinDto(g.First()));

        // Deduplica por ReturnItemId antes de somar acumulado por OriginalSaleItemId para avaliar R04 sem dupla contagem entre blocos
        var deduplicatedAuditItems = auditItems
            .GroupBy(x => x.ReturnItemId)
            .Select(g => g.First())
            .ToList();

        var auditItemsByReturnItemId = deduplicatedAuditItems
            .ToDictionary(x => x.ReturnItemId, x => x);

        var cumulativeReturnedBySaleItemId = deduplicatedAuditItems
            .Where(x => x.OriginalSaleItemId.HasValue)
            .GroupBy(x => x.OriginalSaleItemId!.Value)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.ReturnedWeightKg));

        var rows = new List<ReturnAuditRowDto>(returnNfes.Count);

        foreach (var retNfe in returnNfes)
        {
            var refKey = retNfe.ChavesNFeReferenciadas.FirstOrDefault() ?? string.Empty;
            parentSalesByKey.TryGetValue(refKey, out var saleNfe);
            checkinsByReturnKey.TryGetValue(retNfe.AccessKey, out var retCheckin);

            var firstItem = retNfe.Itens.FirstOrDefault();
            var matchedAuditItems = retNfe.Itens
                .Select(it => auditItemsByReturnItemId.GetValueOrDefault(it.Id))
                .Where(ai => ai is not null)
                .Cast<AuditItemDto>()
                .ToList();
            AuditItemDto? matchedAuditItem = matchedAuditItems.FirstOrDefault();

            var failures = EvaluateReturnFailures(
                retNfe,
                saleNfe,
                matchedAuditItems,
                linkedCtes,
                returnNfes,
                cumulativeReturnedBySaleItemId,
                retCheckin);

            int score = CalculateIntegrityScore(failures);
            string status = ClassifyReturnStatus(score, failures);

            decimal qtdDevolvidaKg = matchedAuditItems.Count > 0
                ? matchedAuditItems.Sum(i => i.ReturnedWeightKg)
                : retNfe.Volumes.Sum(v => v.PesoL ?? 0m) switch
                {
                    > 0m and var v => v,
                    _ => retNfe.Itens.Sum(i => i.QCom)
                };

            decimal qtdVendidaOriginalKg = matchedAuditItems.Count > 0
                ? matchedAuditItems.Sum(i => i.SoldWeightKg)
                : saleNfe?.Itens.FirstOrDefault(i => i.Ncm == firstItem?.Ncm)?.QCom
                  ?? qtdDevolvidaKg;

            decimal valorTotal = retNfe.Itens.Sum(i => i.VProd);
            if (valorTotal <= 0m && matchedAuditItems.Count > 0)
            {
                valorTotal = matchedAuditItems.Sum(i => i.ReturnedTotalValue);
            }
            string clienteCnpj = retNfe.Emit.CnpjCpf ?? string.Empty;
            string clienteCod = DeriveClientCode(clienteCnpj, retNfe.Emit.XNome);

            // LGPD / Regra 1.3: Nas listagens paginadas, retorna a chave de acesso mascarada ("352603...141209831")
            rows.Add(new ReturnAuditRowDto(
                Id: retNfe.Id.ToString(),
                NumeroNfe: retNfe.NNF.ToString("D9"),
                ChaveDevolucao: SefazAccessKeyValidator.MaskAccessKey(retNfe.AccessKey),
                RefNFe: SefazAccessKeyValidator.MaskAccessKey(refKey),
                ClienteCod: clienteCod,
                ClienteNome: retNfe.Emit.XNome ?? "Cliente B2B",
                ClienteCnpj: clienteCnpj,
                CidadeUf: $"{retNfe.Emit.XMun ?? "SP"} - {retNfe.Emit.Uf ?? "SP"}",
                Cfop: firstItem?.Cfop.ToString() ?? matchedAuditItem?.Cfop ?? "5202",
                Ncm: firstItem?.Ncm ?? matchedAuditItem?.Ncm ?? "00000000",
                ItemCod: firstItem?.CProd ?? "N/A",
                ItemNome: firstItem?.XProd ?? matchedAuditItem?.ProductDescription ?? "Item Devolvido",
                QtdDevolvidaKg: Math.Round(qtdDevolvidaKg, 2),
                QtdVendidaOriginalKg: Math.Round(qtdVendidaOriginalKg, 2),
                Valor: Math.Round(valorTotal, 2),
                DhEmi: retNfe.DhEmi.ToString("O"),
                InfCpl: retNfe.InfCpl,
                Score: score,
                Status: status,
                Falhas: failures
            ));
        }

        // Resumo global do lote auditado (mantém os 4 KPIs superiores estáveis mesmo ao filtrar apenas divergentes)
        var globalUnbackedRows = rows
            .Where(r => r.Falhas.Any(f => f.Severidade is "CRITICA" or "ALTA"))
            .ToList();
        int globalComSuspeitaCount = rows.Count(r => r.Status != "OK" || r.Falhas.Count > 0);
        int globalScoreMedio = rows.Count > 0
            ? (int)Math.Round(rows.Average(r => r.Score))
            : 100;

        var resumo = new ReturnAuditSummaryDto(
            TotalAuditadas: rows.Count,
            ValorDevolvidoSemLastroBrl: Math.Round(globalUnbackedRows.Sum(r => r.Valor), 2),
            DevolucoesSemLastroCount: globalUnbackedRows.Count,
            PercentualComSuspeita: rows.Count > 0
                ? Math.Round((decimal)globalComSuspeitaCount / rows.Count * 100m, 1)
                : 0m,
            ScoreMedio: globalScoreMedio
        );

        // Filtros
        IEnumerable<ReturnAuditRowDto> filtered = rows;
        bool sortByPriorityImpact = false;

        if (!string.IsNullOrWhiteSpace(query.Severidade) &&
            !query.Severidade.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var sev = query.Severidade.Trim().ToUpperInvariant();
            if (sev is "DIVERGENTE" or "COM_FALHA" or "ALERTA")
            {
                filtered = filtered.Where(r => r.Falhas.Count > 0 || !r.Status.Equals("OK", StringComparison.OrdinalIgnoreCase));
                sortByPriorityImpact = true;
            }
            else if (sev is "SEM_LASTRO" or "GLOSA")
            {
                filtered = filtered.Where(r => r.Falhas.Any(f => f.Severidade is "CRITICA" or "ALTA"));
                sortByPriorityImpact = true;
            }
            else if (sev is "OK" or "CONCILIADA")
            {
                filtered = filtered.Where(r => r.Falhas.Count == 0 && r.Status.Equals("OK", StringComparison.OrdinalIgnoreCase));
            }
            else
            {
                filtered = filtered.Where(r => r.Falhas.Any(f => f.Severidade.Equals(sev, StringComparison.OrdinalIgnoreCase)));
                sortByPriorityImpact = true;
            }
        }

        if (!string.IsNullOrWhiteSpace(query.Regra) &&
            !query.Regra.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var reg = query.Regra.Trim().ToUpperInvariant();
            filtered = filtered.Where(r => r.Falhas.Any(f => f.Regra.StartsWith(reg, StringComparison.OrdinalIgnoreCase)));
            sortByPriorityImpact = true;
        }

        if (!string.IsNullOrWhiteSpace(query.ClienteCod) &&
            !query.ClienteCod.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var cli = query.ClienteCod.Trim();
            filtered = filtered.Where(r =>
                r.ClienteCod.Equals(cli, StringComparison.OrdinalIgnoreCase) ||
                r.ClienteCnpj.Equals(cli, StringComparison.OrdinalIgnoreCase));
        }

        if (query.ValorMin.HasValue)
        {
            filtered = filtered.Where(r => r.Valor >= query.ValorMin.Value);
        }

        if (query.ValorMax.HasValue)
        {
            filtered = filtered.Where(r => r.Valor <= query.ValorMax.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Busca))
        {
            var q = query.Busca.Trim();
            filtered = filtered.Where(r =>
                r.NumeroNfe.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                r.ChaveDevolucao.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                r.RefNFe.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                r.ClienteNome.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                r.ClienteCod.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                r.ItemNome.Contains(q, StringComparison.OrdinalIgnoreCase));
        }

        if (sortByPriorityImpact)
        {
            filtered = filtered
                .OrderBy(r => r.Score)
                .ThenByDescending(r => r.Valor);
        }

        var filteredList = filtered.ToList();
        int totalCount = filteredList.Count;
        int totalPages = totalCount == 0 ? 1 : (int)Math.Ceiling(totalCount / (double)pageSize);

        var pagedItems = filteredList
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return new PaginatedReturnsMatrixResponse(
            Page: page,
            PageSize: pageSize,
            TotalCount: totalCount,
            TotalPages: totalPages,
            Resumo: resumo,
            Items: pagedItems
        );
    }

    /// <summary>
    /// Endpoint de inspeção individual de documento (Regra 1.3 LGPD: permite recuperar a chave completa e XML sanitizado).
    /// </summary>
    public async Task<ReturnAuditInspectionDto?> GetReturnInspectionByIdAsync(Guid returnNfeId, CancellationToken ct = default)
    {
        var retNfeEntity = await dbContext.Nfes55
            .AsNoTracking()
            .AsSplitQuery()
            .Include(n => n.Volumes)
            .Include(n => n.Itens)
            .Where(n => n.Id == returnNfeId)
            .FirstOrDefaultAsync(ct);

        if (retNfeEntity is null)
            return null;

        var retNfe = ProjectNfe55Dto(retNfeEntity);

        var refKey = retNfe.ChavesNFeReferenciadas.FirstOrDefault() ?? string.Empty;
        var saleNfeEntity = string.IsNullOrWhiteSpace(refKey)
            ? null
            : await dbContext.Nfes55
                .AsNoTracking()
                .AsSplitQuery()
                .Include(n => n.Volumes)
                .Include(n => n.Itens)
                .Where(n => n.AccessKey == refKey && n.FinNFe != 4)
                .FirstOrDefaultAsync(ct);

        var saleNfe = saleNfeEntity is not null ? ProjectNfe55Dto(saleNfeEntity) : null;

        var linkedCtes = await dbContext.Ctes57
            .AsNoTracking()
            .Where(c => c.ChavesNFe.Contains(retNfe.AccessKey) ||
                        (!string.IsNullOrEmpty(refKey) && c.ChavesNFe.Contains(refKey)))
            .Select(c => ProjectCte57Dto(c))
            .ToListAsync(ct);

        var itemIds = retNfe.Itens.Select(i => i.Id).ToList();
        var auditItems = (await dbContext.AuditItems
            .AsNoTracking()
            .Where(ai => ai.Audit.Active && itemIds.Contains(ai.ReturnItemId))
            .Select(i => new AuditItemDto(
                i.Id,
                i.AuditId,
                i.OriginalSaleItemId,
                i.ReturnItemId,
                retNfe.NNF,
                i.Ncm,
                i.CFOP,
                i.ProductDescription,
                i.EmissionCategoryName,
                i.RequiresRefrigeration,
                i.SoldQuantity,
                i.SoldUnit,
                i.ReturnedQuantity,
                i.ReturnedUnit,
                i.SoldWeightKg,
                i.ReturnedWeightKg,
                i.PhysicalLossPercent,
                i.SoldUnitPrice,
                i.ReturnedUnitPrice,
                i.UnitPriceDifference,
                i.SoldTotalValue,
                i.ReturnedTotalValue,
                FormatMatchStrategy(i.MatchStrategy),
                FormatDiscrepancyFlags(i.DiscrepancyFlags),
                i.EmbeddedFoodCo2eKg,
                i.DeadFreightCo2eKg,
                i.DisposalCo2eKg,
                i.DeadFreightCo2eKg + i.DisposalCo2eKg,
                FormatDisposalDestination(i.DisposalDestination),
                null,
                null,
                null
            ))
            .ToListAsync(ct))
            .GroupBy(x => x.ReturnItemId)
            .Select(g => g.First())
            .ToList();

        var siblingReturnNfes = string.IsNullOrWhiteSpace(refKey)
            ? [retNfe]
            : (await dbContext.Nfes55
                .AsNoTracking()
                .AsSplitQuery()
                .Include(n => n.Volumes)
                .Include(n => n.Itens)
                .Where(n => n.FinNFe == 4 && n.ChavesNFeReferenciadas.Contains(refKey))
                .ToListAsync(ct))
                .Select(ProjectNfe55Dto)
                .ToList();

        var saleItemIds = saleNfe?.Itens.Select(i => i.Id).ToList() ?? [];
        var cumulativeForSale = saleItemIds.Count == 0
            ? null
            : (await dbContext.AuditItems
                .AsNoTracking()
                .Where(ai => ai.Audit.Active && ai.OriginalSaleItemId != null && saleItemIds.Contains(ai.OriginalSaleItemId.Value))
                .Select(ai => new { ai.ReturnItemId, SaleItemId = ai.OriginalSaleItemId!.Value, ai.ReturnedWeightKg })
                .ToListAsync(ct))
                .GroupBy(x => x.ReturnItemId)
                .Select(g => g.First())
                .GroupBy(x => x.SaleItemId)
                .ToDictionary(g => g.Key, g => g.Sum(x => x.ReturnedWeightKg));

        var checkinEntity = await dbContext.DockCheckins
            .AsNoTracking()
            .Where(d => d.ReturnNfeAccessKey == retNfe.AccessKey)
            .OrderByDescending(d => d.CheckedInAtUtc)
            .FirstOrDefaultAsync(ct);

        var failures = EvaluateReturnFailures(
            retNfe,
            saleNfe,
            auditItems,
            linkedCtes,
            siblingReturnNfes.Count > 0 ? siblingReturnNfes : [retNfe],
            cumulativeForSale,
            checkinEntity is not null ? MapDockCheckinDto(checkinEntity) : null);
        int score = CalculateIntegrityScore(failures);
        string status = ClassifyReturnStatus(score, failures);

        string sanitizedXml = SecureXmlValidator.SanitizeXmlForInspection(BuildSynthesizedXmlFromDto(retNfe, refKey));

        return new ReturnAuditInspectionDto(
            Id: retNfe.Id.ToString(),
            NumeroNfe: retNfe.NNF.ToString("D9"),
            ChaveDevolucaoCompleta: retNfe.AccessKey,
            RefNFeCompleta: refKey,
            XmlSanitizado: sanitizedXml,
            Score: score,
            Status: status,
            Falhas: failures
        );
    }

    // ========================================================================
    // MOTOR DE REGRAS R01 A R12 (AUDITORIA DE INTEGRIDADE FISCAL)
    // ========================================================================
    private static List<ReturnAuditFailureDto> EvaluateReturnFailures(
        Nfe55ResponseDto devNfe,
        Nfe55ResponseDto? saleNfe,
        IReadOnlyList<AuditItemDto> auditItems,
        IReadOnlyList<Cte57ResponseDto> ctes,
        IReadOnlyList<Nfe55ResponseDto> allReturnNfes,
        IReadOnlyDictionary<Guid, decimal>? cumulativeReturnedBySaleItemId = null,
        DockCheckinDto? dockCheckin = null)
    {
        var failures = new List<ReturnAuditFailureDto>();
        string refKey = devNfe.ChavesNFeReferenciadas.FirstOrDefault() ?? string.Empty;

        // R01: VALIDAÇÃO ESTRUTURAL E PROTOCOLAR (Módulo 11 + cruzamento UF/AAMM/CNPJ/mod/nNF + cStat 100/150)
        var refKeyValidation = SefazAccessKeyValidator.Validate(refKey);
        if (!refKeyValidation.IsValid)
        {
            failures.Add(new ReturnAuditFailureDto(
                Regra: "R01 REFNFE_AUSENTE_OU_DV_INVALIDO",
                Severidade: "CRITICA",
                Descricao: refKeyValidation.ErrorMessage ?? "Validação estrutural falhou: chave <refNFe> ausente ou com DV Módulo 11 inválido.",
                Xpath: "/nfeProc/NFe/infNFe/ide/NFref/refNFe",
                Encontrado: string.IsNullOrWhiteSpace(refKey) ? "Ausente" : SefazAccessKeyValidator.MaskAccessKey(refKey),
                Esperado: "Chave de 44 dígitos estruturalmente íntegra (Módulo 11 + protocolo)"
            ));
        }

        var devKeyStructural = SefazAccessKeyValidator.ValidateStructuralConsistency(
            devNfe.AccessKey,
            devNfe.Emit.Uf,
            devNfe.DhEmi,
            devNfe.Emit.CnpjCpf,
            expectedModel: 55,
            nNF: devNfe.NNF);

        if (!devKeyStructural.IsValid)
        {
            failures.Add(new ReturnAuditFailureDto(
                Regra: "R01 CHAVE_DIVERGE_DO_XML",
                Severidade: "CRITICA",
                Descricao: devKeyStructural.ErrorMessage ?? "Os segmentos da chave de 44 dígitos não conferem com UF, AAMM, CNPJ ou nNF internos do XML.",
                Xpath: "/nfeProc/NFe/infNFe/@Id",
                Encontrado: SefazAccessKeyValidator.MaskAccessKey(devNfe.AccessKey),
                Esperado: $"Consistência com UF={devNfe.Emit.Uf}, CNPJ={devNfe.Emit.CnpjCpf}, nNF={devNfe.NNF}"
            ));
        }

        // R02: REFNFE_NAO_PERTENCE (Crítica — -40 pts: CNPJ/CPF posições 7..20 da <refNFe> != emitente da venda original)
        string expectedDistributorCnpj = OnlyDigits(saleNfe?.Emit.CnpjCpf ?? devNfe.Dest?.CnpjCpf);
        if (refKey.Length >= 20 && !string.IsNullOrEmpty(expectedDistributorCnpj))
        {
            string refKeyCnpj = refKey[6..20];
            string expectedPadded = expectedDistributorCnpj.PadLeft(14, '0');
            if (!string.Equals(refKeyCnpj, expectedPadded, StringComparison.Ordinal))
            {
                failures.Add(new ReturnAuditFailureDto(
                    Regra: "R02 REFNFE_NAO_PERTENCE",
                    Severidade: "CRITICA",
                    Descricao: "CNPJ/CPF contido nas posições 7 a 20 da chave <refNFe> difere do emitente da venda original.",
                    Xpath: "/nfeProc/NFe/infNFe/ide/NFref/refNFe",
                    Encontrado: refKeyCnpj,
                    Esperado: expectedPadded
                ));
            }
        }

        // R03: PARTES_INVERTIDAS (Crítica — -40 pts)
        string devEmitCnpj = OnlyDigits(devNfe.Emit.CnpjCpf);
        string saleEmitCnpj = OnlyDigits(saleNfe?.Emit.CnpjCpf);
        if (!string.IsNullOrEmpty(devEmitCnpj) &&
            !string.IsNullOrEmpty(saleEmitCnpj) &&
            string.Equals(devEmitCnpj, saleEmitCnpj, StringComparison.Ordinal))
        {
            failures.Add(new ReturnAuditFailureDto(
                Regra: "R03 PARTES_INVERTIDAS",
                Severidade: "CRITICA",
                Descricao: "Emitente da NF-e de devolução coincide com o emitente da venda original (partes invertidas).",
                Xpath: "/nfeProc/NFe/infNFe/emit/CNPJ",
                Encontrado: devEmitCnpj,
                Esperado: OnlyDigits(saleNfe?.Dest?.CnpjCpf)
            ));
        }

        // R04: QTD_DEVOLVIDA_EXCEDE_VENDIDA (Crítica — -40 pts, respeitando ordem cronológica: só reprova a nota que estourou o saldo!)
        var devAuditItems = auditItems
            .Where(i => i.ReturnNfeNumber == 0 || i.ReturnNfeNumber == devNfe.NNF)
            .ToList();

        foreach (var item in devAuditItems)
        {
            decimal totalReturnedForSaleItem = item.OriginalSaleItemId.HasValue &&
                cumulativeReturnedBySaleItemId is not null &&
                cumulativeReturnedBySaleItemId.TryGetValue(item.OriginalSaleItemId.Value, out var sumRet)
                    ? sumRet
                    : item.ReturnedWeightKg;

            bool singleNoteExceeded = item.SoldWeightKg > 0m && item.ReturnedWeightKg > item.SoldWeightKg * 1.005m;
            bool cumulativeFlaggedOnThisNote = item.DiscrepancyFlags.Contains("QuantityExceeded");

            if (singleNoteExceeded || cumulativeFlaggedOnThisNote)
            {
                decimal effectiveTotalKg = Math.Max(totalReturnedForSaleItem, item.ReturnedWeightKg);
                decimal cumulativePct = item.SoldWeightKg > 0m
                    ? Math.Round((effectiveTotalKg / item.SoldWeightKg) * 100m, 1)
                    : 100m;
                int siblingCount = item.SiblingReturnNfeNumbers is { Count: > 1 } sibs
                    ? sibs.Count
                    : (!string.IsNullOrEmpty(refKey)
                        ? Math.Max(1, allReturnNfes.Count(r => r.ChavesNFeReferenciadas.Contains(refKey)))
                        : 1);

                failures.Add(new ReturnAuditFailureDto(
                    Regra: "R04 QTD_DEVOLVIDA_EXCEDE_VENDIDA",
                    Severidade: "CRITICA",
                    Descricao: !singleNoteExceeded || siblingCount > 1
                        ? $"Devolução fracionada cumulativa excede o saldo vendido ({cumulativePct:N1}% acumulado contra a mesma venda)."
                        : "Peso total devolvido nesta nota excede a quantidade faturada na venda original.",
                    Xpath: "/nfeProc/NFe/infNFe/det/prod/qCom",
                    Encontrado: !singleNoteExceeded || siblingCount > 1
                        ? $"Acumulado: {effectiveTotalKg:N2} KG ({cumulativePct:N1}%) | Nesta NF: {item.ReturnedWeightKg:N2} KG"
                        : $"{item.ReturnedWeightKg:N2} KG",
                    Esperado: $"<= {item.SoldWeightKg:N2} KG (100% da venda)"
                ));
                break;
            }
        }

        // R05: FINALIDADE_CFOP_INCOERENTE (Alta — -20 pts: Emit.UF == Dest.UF usando CFOP 6xxx ou Emit.UF != Dest.UF usando 5xxx)
        string? emitUf = devNfe.Emit.Uf?.Trim().ToUpperInvariant();
        string? destUf = (devNfe.Dest?.Uf ?? saleNfe?.Emit.Uf)?.Trim().ToUpperInvariant();
        if (!string.IsNullOrEmpty(emitUf) && !string.IsNullOrEmpty(destUf))
        {
            bool sameState = string.Equals(emitUf, destUf, StringComparison.OrdinalIgnoreCase);
            foreach (var det in devNfe.Itens)
            {
                string cfopStr = det.Cfop.ToString(CultureInfo.InvariantCulture);
                if ((sameState && cfopStr.StartsWith('6')) || (!sameState && cfopStr.StartsWith('5')))
                {
                    failures.Add(new ReturnAuditFailureDto(
                        Regra: "R05 FINALIDADE_CFOP_INCOERENTE",
                        Severidade: "ALTA",
                        Descricao: "CFOP incompatível com as UFs de emitente e destinatário na operação de devolução.",
                        Xpath: $"/nfeProc/NFe/infNFe/det[@nItem=\"{det.NItem}\"]/prod/CFOP",
                        Encontrado: $"CFOP {cfopStr} ({emitUf} -> {destUf})",
                        Esperado: sameState ? "CFOP 5xxx (Operação Interna)" : "CFOP 6xxx (Operação Interestadual)"
                    ));
                    break;
                }
            }
        }

        // R06: PRECO_DIVERGENTE (Alta — -20 pts: valor unitário líquido proporcional diverge da venda mesmo após rateio de desconto/frete/ST)
        var priceDivItem = auditItems.FirstOrDefault(i => Math.Abs(i.UnitPriceDifference) > 0.03m || i.DiscrepancyFlags.Contains("UnitPriceDivergence"));
        if (priceDivItem is not null)
        {
            string unitLabel = string.Equals(priceDivItem.SoldUnit, priceDivItem.ReturnedUnit, StringComparison.OrdinalIgnoreCase) &&
                               !string.IsNullOrWhiteSpace(priceDivItem.ReturnedUnit)
                ? priceDivItem.ReturnedUnit
                : "KG";

            failures.Add(new ReturnAuditFailureDto(
                Regra: "R06 PRECO_DIVERGENTE",
                Severidade: "ALTA",
                Descricao: "Valor unitário líquido creditado na devolução diverge do valor líquido proporcional da venda (após considerar vDesc, vFrete, vOutro, IPI e ICMS-ST).",
                Xpath: "/nfeProc/NFe/infNFe/det/prod/vUnCom",
                Encontrado: $"R$ {priceDivItem.ReturnedUnitPrice:N2}/{unitLabel}",
                Esperado: $"R$ {priceDivItem.SoldUnitPrice:N2}/{unitLabel}"
            ));
        }

        // R07: DEVOLUCAO_DUPLICADA (Alta — -20 pts)
        if (!string.IsNullOrEmpty(refKey) && devNfe.Itens.Count > 0)
        {
            var firstDet = devNfe.Itens[0];
            var duplicate = allReturnNfes.FirstOrDefault(other =>
                other.Id != devNfe.Id &&
                other.ChavesNFeReferenciadas.Contains(refKey) &&
                other.Itens.Any(i => i.CProd == firstDet.CProd && Math.Abs(i.QCom - firstDet.QCom) < 0.01m));

            if (duplicate is not null)
            {
                failures.Add(new ReturnAuditFailureDto(
                    Regra: "R07 DEVOLUCAO_DUPLICADA",
                    Severidade: "ALTA",
                    Descricao: "Outra NF-e de devolução ativa referencia a mesma NF-e de venda com o mesmo produto e quantidade.",
                    Xpath: "/nfeProc/NFe/infNFe/ide/NFref/refNFe",
                    Encontrado: $"Duplicada com NF-e #{duplicate.NNF}",
                    Esperado: "Devolução única por ocorrência"
                ));
            }
        }

        // R08: TEXTO_X_ESTRUTURA (Alta — -20 pts: divergência entre peso extraído do InfCpl e QCom/PesoL)
        if (!string.IsNullOrWhiteSpace(devNfe.InfCpl))
        {
            var weightMatch = InfCplWeightKgRegex().Match(devNfe.InfCpl);
            if (weightMatch.Success &&
                decimal.TryParse(weightMatch.Groups[1].Value.Replace(',', '.'), NumberStyles.Any, CultureInfo.InvariantCulture, out var infCplKg))
            {
                decimal structuredKg = auditItems.Count > 0
                    ? auditItems.Sum(i => i.ReturnedWeightKg)
                    : (devNfe.Volumes.Sum(v => v.PesoL ?? 0m) is > 0m and var p ? p : devNfe.Itens.Sum(i => i.QCom));

                if (structuredKg > 0m && Math.Abs(infCplKg - structuredKg) > 1.5m)
                {
                    failures.Add(new ReturnAuditFailureDto(
                        Regra: "R08 TEXTO_X_ESTRUTURA",
                        Severidade: "ALTA",
                        Descricao: "Divergência entre o peso em KG relatado no campo <infCpl> e o peso estruturado em <qCom>/<pesoL>.",
                        Xpath: "/nfeProc/NFe/infNFe/infAdic/infCpl",
                        Encontrado: $"<infCpl>: {infCplKg:N2} KG vs Estrutura: {structuredKg:N2} KG",
                        Esperado: $"Consistência física ({structuredKg:N2} KG)"
                    ));
                }
            }
        }

        // R09: PRAZO_SUSPEITO (Média — -8 pts: (devNfe.DhEmi - saleNfe.DhEmi).TotalHours > 48 para item RequiresRefrigeration)
        bool requiresRefrig = auditItems.Any(i => i.RequiresRefrigeration) ||
                              devNfe.Itens.Any(i => i.Ncm.StartsWith("0810") || i.Ncm.StartsWith("0705") || i.Ncm.StartsWith("0201") || i.Ncm.StartsWith("0406"));
        if (saleNfe is not null && requiresRefrig)
        {
            double elapsedHours = (devNfe.DhEmi - saleNfe.DhEmi).TotalHours;
            if (elapsedHours > 48.0)
            {
                failures.Add(new ReturnAuditFailureDto(
                    Regra: "R09 PRAZO_SUSPEITO",
                    Severidade: "MEDIA",
                    Descricao: "Devolução de item refrigerado emitida mais de 48 horas após a emissão da NF-e de venda.",
                    Xpath: "/nfeProc/NFe/infNFe/ide/dhEmi",
                    Encontrado: $"+{elapsedHours:N1}h após a venda",
                    Esperado: "<= 48h para perecíveis refrigerados"
                ));
            }
        }

        // R10: ITEM_DIVERGENTE (Média — -8 pts: MatchStrategy == ItemMatchStrategy.Unmatched)
        if (auditItems.Any(i => i.MatchStrategy == "Unmatched"))
        {
            failures.Add(new ReturnAuditFailureDto(
                Regra: "R10 ITEM_DIVERGENTE",
                Severidade: "MEDIA",
                Descricao: "Item devolvido não pôde ser correlacionado a nenhum item da NF-e de saída referenciada (Unmatched).",
                Xpath: "/nfeProc/NFe/infNFe/det/prod/cProd",
                Encontrado: devNfe.Itens.FirstOrDefault()?.CProd ?? "Unmatched",
                Esperado: "Item correspondente na NF-e de venda"
            ));
        }

        // R11: MOTIVO_VAGO (Média — -8 pts: InfCpl.Length < 25)
        if (string.IsNullOrWhiteSpace(devNfe.InfCpl) || devNfe.InfCpl.Trim().Length < 25)
        {
            failures.Add(new ReturnAuditFailureDto(
                Regra: "R11 MOTIVO_VAGO",
                Severidade: "MEDIA",
                Descricao: "Campo <infCpl> com menos de 25 caracteres, insuficiente para justificar recusa ou descarte técnico.",
                Xpath: "/nfeProc/NFe/infNFe/infAdic/infCpl",
                Encontrado: $"\"{devNfe.InfCpl}\" ({devNfe.InfCpl?.Trim().Length ?? 0} caracteres)",
                Esperado: "Justificativa técnica com ao menos 25 caracteres"
            ));
        }

        // R12: CONCILIAÇÃO LOGÍSTICA E FÍSICA DE DOCA (respeita Frota Própria modFrete 3/4 e Sem Transporte modFrete 9)
        if (dockCheckin?.PhysicalStatus == "NO_PHYSICAL_ENTRY")
        {
            failures.Add(new ReturnAuditFailureDto(
                Regra: "R12 SEM_ENTRADA_FISICA_NA_DOCA",
                Severidade: "CRITICA",
                Descricao: "Check-in físico de portaria/doca atestou que a mercadoria NÃO deu entrada física no CD (devolução apenas documental sem lastro físico).",
                Xpath: "/dock_checkins/physical_status",
                Encontrado: $"Sem Entrada Física ({dockCheckin.InspectorName})",
                Esperado: "Entrada física conferida em balança ou acordo de descarte em loja"
            ));
        }
        else if (dockCheckin is null)
        {
            bool hasCteForReturn = ctes.Any(c =>
                c.ChavesNFe.Contains(devNfe.AccessKey) ||
                (!string.IsNullOrEmpty(refKey) && c.ChavesNFe.Contains(refKey)));

            int effectiveModFrete = devNfe.ModFrete != 0 ? devNfe.ModFrete : (saleNfe?.ModFrete ?? 0);
            bool isOwnFleetOrNoReturn = effectiveModFrete is 3 or 4 or 9 ||
                                        auditItems.Any(i => i.DisposalDestination == "StoreDisposalNoReturn");

            if (!hasCteForReturn && !isOwnFleetOrNoReturn)
            {
                failures.Add(new ReturnAuditFailureDto(
                    Regra: "R12 SEM_EVIDENCIA_LOGISTICA",
                    Severidade: "BAIXA",
                    Descricao: "Indício documental: modal de frete terceirizado sem CT-e Mod. 57 vinculado. Requer conciliação com Check-in Físico de Doca/Portaria.",
                    Xpath: "/nfeProc/NFe/infNFe/transp/modFrete",
                    Encontrado: $"modFrete={effectiveModFrete} sem CT-e e sem check-in de doca",
                    Esperado: "CT-e vinculado ou Check-in Físico registrado na portaria"
                ));
            }
        }

        return failures;
    }

    private static int CalculateIntegrityScore(IReadOnlyList<ReturnAuditFailureDto> failures)
    {
        int penalty = 0;
        foreach (var f in failures)
        {
            penalty += f.Severidade switch
            {
                "CRITICA" => 40,
                "ALTA" => 20,
                "MEDIA" => 8,
                "BAIXA" => 3,
                _ => 0
            };
        }

        return Math.Max(0, 100 - penalty);
    }

    private static string ClassifyReturnStatus(int score, IReadOnlyList<ReturnAuditFailureDto> failures)
    {
        if (failures.Any(f => f.Severidade == "CRITICA") || score < 50)
            return "CRITICA";
        if (failures.Count > 0 || score < 90)
            return "SUSPEITA";
        return "OK";
    }

    // ========================================================================
    // GRUPO B.3 — PATCH /api/v1/audits/items/{auditItemId}/destination
    // ========================================================================
    public async Task<FiscalLineageBlockDto> UpdateAuditItemDestinationAsync(
        Guid auditItemId,
        UpdateAuditItemDestinationRequest request,
        CancellationToken ct = default)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(ct);

        var auditItem = await dbContext.AuditItems
            .Include(i => i.Audit)
                .ThenInclude(a => a.Items)
            .FirstOrDefaultAsync(i => i.Id == auditItemId, ct)
            ?? throw new KeyNotFoundException($"AuditItem '{auditItemId}' não encontrado.");

        var factors = await dbContext.EmissionFactors
            .AsNoTracking()
            .ToListAsync(ct);

        var factor = ResolveEmissionFactorEntity(auditItem.Ncm, factors);
        var destination = ParseDisposalDestination(request.DisposalDestination);

        decimal newDisposalCo2eKg = destination switch
        {
            DisposalDestination.Landfill or DisposalDestination.StoreDisposalNoReturn =>
                Math.Round(auditItem.ReturnedWeightKg * factor.LandfillCo2ePerKg, 4),
            DisposalDestination.Composting =>
                Math.Round(auditItem.ReturnedWeightKg * factor.CompostingCo2ePerKg, 4),
            DisposalDestination.FoodBankDonation or DisposalDestination.DiscountRedirection => 0m,
            _ => 0m
        };

        var parentAudit = auditItem.Audit;

        var transportFactor = await dbContext.TransportEmissionFactors
            .AsNoTracking()
            .Where(t => t.Code == (auditItem.RequiresRefrigeration ? "REFRIGERATED_TRUCK" : "DRY_TRUCK"))
            .Select(t => t.Co2ePerTonKm)
            .FirstOrDefaultAsync(ct);
        decimal perTonKm = transportFactor > 0m ? transportFactor : (auditItem.RequiresRefrigeration ? 0.21m : 0.13m);

        decimal routeKm = parentAudit.RouteDistanceKm > 0m ? parentAudit.RouteDistanceKm : 98.4m;
        decimal oneWayOutboundCo2eKg = Math.Round((auditItem.ReturnedWeightKg / 1000m) * routeKm * perTonKm, 4);

        // Contrafactual logístico defensável:
        // - StoreDisposalNoReturn: não há viagem de volta, mas a ida (1x) da carga perdida ocorreu.
        // - FoodBankDonation / DiscountRedirection: a volta ao CD é substituída pelo frete curto de desvio até o receptor secundário (1x ida + trecho desvio).
        // - Landfill / Composting no CD: ida + volta integral (2x).
        decimal newDeadFreightCo2eKg;
        if (destination == DisposalDestination.StoreDisposalNoReturn)
        {
            newDeadFreightCo2eKg = oneWayOutboundCo2eKg;
        }
        else if (destination is DisposalDestination.FoodBankDonation or DisposalDestination.DiscountRedirection)
        {
            decimal diversionKm = await ResolveDiversionDistanceKmAsync(
                parentAudit.OriginMunCode,
                parentAudit.DestinationMunCode,
                request.TargetLocationId,
                ct);
            decimal diversionFreightCo2eKg = Math.Round((auditItem.ReturnedWeightKg / 1000m) * diversionKm * perTonKm, 4);
            newDeadFreightCo2eKg = Math.Round(oneWayOutboundCo2eKg + diversionFreightCo2eKg, 4);
        }
        else
        {
            newDeadFreightCo2eKg = Math.Round(oneWayOutboundCo2eKg * 2m, 4);
        }

        auditItem.DisposalDestination = destination;
        auditItem.DisposalCo2eKg = newDisposalCo2eKg;
        auditItem.DeadFreightCo2eKg = newDeadFreightCo2eKg;

        parentAudit.TotalDeadFreightCo2eKg = Math.Round(parentAudit.Items.Sum(i => i.Id == auditItem.Id ? newDeadFreightCo2eKg : i.DeadFreightCo2eKg), 4);
        parentAudit.TotalDisposalCo2eKg = Math.Round(parentAudit.Items.Sum(i => i.Id == auditItem.Id ? newDisposalCo2eKg : i.DisposalCo2eKg), 4);
        // GHG Protocol: TotalCo2eKg operacional soma apenas Frete + Descarte (sem dupla contagem com Cat. 1 Produção Embutida)
        parentAudit.TotalCo2eKg = Math.Round(
            parentAudit.TotalDeadFreightCo2eKg + parentAudit.TotalDisposalCo2eKg,
            4);
        parentAudit.DateUpdated = DateTime.UtcNow;

        await dbContext.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        logger.LogInformation(
            "Destino de triagem do item {AuditItemId} atualizado para {Destination}. Novo DisposalCo2eKg: {DisposalCo2eKg} kg CO2e | DeadFreightCo2eKg: {DeadFreightCo2eKg} kg CO2e.",
            auditItemId,
            destination,
            newDisposalCo2eKg,
            newDeadFreightCo2eKg);

        var updatedBlocks = await BuildLineageBlocksInternalAsync(parentAudit.IdGuidBlockAudit, ct);
        return updatedBlocks.First();
    }

    public async Task<DockCheckinResponse> RegisterDockCheckinAsync(
        Guid auditId,
        DockCheckinRequest request,
        CancellationToken ct = default)
    {
        var audit = await dbContext.AuditEntities
            .Include(a => a.Items)
            .FirstOrDefaultAsync(a => a.Id == auditId && a.Active, ct)
            ?? await dbContext.AuditEntities
                .Include(a => a.Items)
                .FirstOrDefaultAsync(a => a.IdGuidBlockAudit == auditId && a.Active, ct)
            ?? throw new KeyNotFoundException($"Auditoria '{auditId}' não encontrada.");

        var normalizedStatus = request.PhysicalStatus.Trim().ToUpperInvariant() switch
        {
            "RETAINED_AT_CLIENT" => "RETAINED_AT_CLIENT",
            "NO_PHYSICAL_ENTRY" => "NO_PHYSICAL_ENTRY",
            "DISPOSED_AT_STORE" => "DISPOSED_AT_STORE",
            _ => "ARRIVED_AT_DOCK"
        };

        var normalizedSanitary = request.SanitaryCondition.Trim().ToUpperInvariant() switch
        {
            "INDUSTRIAL_PROCESSING" => "INDUSTRIAL_PROCESSING",
            "CONDEMNED" => "CONDEMNED",
            _ => "HUMAN_CONSUMPTION"
        };

        decimal effectiveWeightKg = request.ScaleWeightKg > 0m ? request.ScaleWeightKg : audit.TotalReturnedWeightKg;
        decimal clampedTempC = Math.Clamp(request.MeasuredTempC, -25m, 45m);

        var checkin = new DockCheckinEntity
        {
            Id = Guid.NewGuid(),
            AuditId = audit.Id,
            BlockAuditId = audit.IdGuidBlockAudit,
            ReturnNfeAccessKey = string.IsNullOrWhiteSpace(request.ReturnNfeAccessKey) ? audit.AccessKey : request.ReturnNfeAccessKey.Trim(),
            PhysicalStatus = normalizedStatus,
            ScaleWeightKg = Math.Round(effectiveWeightKg, 3),
            MeasuredTempC = Math.Round(clampedTempC, 2),
            SanitaryCondition = normalizedSanitary,
            VehiclePlate = string.IsNullOrWhiteSpace(request.VehiclePlate) ? null : request.VehiclePlate.Trim().ToUpperInvariant(),
            RomaneioNumber = string.IsNullOrWhiteSpace(request.RomaneioNumber) ? null : request.RomaneioNumber.Trim(),
            InspectorName = string.IsNullOrWhiteSpace(request.InspectorName) ? "Conferência Portaria/Doca" : request.InspectorName.Trim(),
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            CheckedInAtUtc = DateTimeOffset.UtcNow
        };

        dbContext.DockCheckins.Add(checkin);

        var blockAudits = await dbContext.AuditEntities
            .Include(a => a.Items)
            .Where(a => a.IdGuidBlockAudit == audit.IdGuidBlockAudit && a.Active)
            .ToListAsync(ct);

        var transportFactors = await dbContext.TransportEmissionFactors
            .AsNoTracking()
            .ToDictionaryAsync(t => t.Code, t => t.Co2ePerTonKm, ct);

        foreach (var blkAudit in blockAudits)
        {
            decimal routeKm = blkAudit.RouteDistanceKm > 0m ? blkAudit.RouteDistanceKm : 98.4m;
            foreach (var item in blkAudit.Items)
            {
                decimal perTonKm = item.RequiresRefrigeration
                    ? transportFactors.GetValueOrDefault("REFRIGERATED_TRUCK", 0.21m)
                    : transportFactors.GetValueOrDefault("DRY_TRUCK", 0.13m);

                decimal oneWayCo2 = Math.Round((item.ReturnedWeightKg / 1000m) * routeKm * perTonKm, 4);

                if (normalizedStatus == "NO_PHYSICAL_ENTRY")
                {
                    // Devolução sem entrada física: nenhum caminhão de volta nem resíduo físico real
                    item.DeadFreightCo2eKg = 0m;
                    item.DisposalCo2eKg = 0m;
                }
                else if (normalizedStatus == "DISPOSED_AT_STORE")
                {
                    item.DisposalDestination = DisposalDestination.StoreDisposalNoReturn;
                    item.DeadFreightCo2eKg = oneWayCo2;
                }
            }

            blkAudit.TotalDeadFreightCo2eKg = Math.Round(blkAudit.Items.Sum(i => i.DeadFreightCo2eKg), 4);
            blkAudit.TotalDisposalCo2eKg = Math.Round(blkAudit.Items.Sum(i => i.DisposalCo2eKg), 4);
            blkAudit.TotalCo2eKg = Math.Round(blkAudit.TotalDeadFreightCo2eKg + blkAudit.TotalDisposalCo2eKg, 4);
            blkAudit.LossReasonSummary = $"Check-in Doca ({normalizedStatus}) • {clampedTempC:N1}°C • {effectiveWeightKg:N1} kg • {checkin.InspectorName}";
            blkAudit.DateUpdated = DateTime.UtcNow;
        }

        await dbContext.SaveChangesAsync(ct);

        var primaryNcm = audit.Items.FirstOrDefault()?.Ncm ?? "08101000";
        double lat = -22.9099, lon = -47.0626;
        if (IbgeMunicipalityCatalog.TryGetByCode(audit.DestinationMunCode, out var destInfo))
        {
            lat = destInfo.Latitude;
            lon = destInfo.Longitude;
        }

        var iso = await GetIsochroneMapAsync(lat, lon, primaryNcm, clampedTempC, 2.5m, ct);
        var updatedBlocks = await BuildLineageBlocksInternalAsync(audit.IdGuidBlockAudit, ct);

        return new DockCheckinResponse(
            Checkin: MapDockCheckinDto(checkin),
            UpdatedBlock: updatedBlocks.First(),
            ShelfLifeClock: iso.VidaUtil);
    }

    public async Task<IReadOnlyList<DockCheckinDto>> GetDockCheckinsAsync(CancellationToken ct = default)
    {
        var list = await dbContext.DockCheckins
            .AsNoTracking()
            .OrderByDescending(d => d.CheckedInAtUtc)
            .Take(100)
            .ToListAsync(ct);

        return list.Select(MapDockCheckinDto).ToList();
    }

    // ========================================================================
    // GRUPO C.1 — GET /api/v1/nfe-saida/by-key/{accessKey44}
    // ========================================================================
    public async Task<NfeSaidaByKeyResponse?> GetNfeSaidaByKeyAsync(string accessKey44, CancellationToken ct = default)
    {
        var nfe = await dbContext.Nfes55
            .AsNoTracking()
            .Where(x => x.AccessKey == accessKey44 && x.FinNFe == 1)
            .Select(x => new
            {
                x.Id,
                x.AccessKey,
                x.NNF,
                x.DhEmi,
                EmitCMun = x.Emit.CMun,
                DestCnpj = x.Dest != null ? x.Dest.CnpjCpf : null,
                DestNome = x.Dest != null ? x.Dest.XNome : null,
                DestCMun = x.Dest != null ? x.Dest.CMun : null,
                DestXMun = x.Dest != null ? x.Dest.XMun : null,
                DestUf = x.Dest != null ? x.Dest.UF : null,
                DestCep = x.Dest != null ? x.Dest.CEP : null,
                EmitCep = x.Emit.CEP,
                Itens = x.Itens
                    .OrderBy(i => i.NItem)
                    .Select(i => new
                    {
                        i.Id,
                        i.CProd,
                        i.XProd,
                        i.NCM,
                        i.QCom,
                        i.VProd
                    })
                    .ToList()
            })
            .FirstOrDefaultAsync(ct);

        if (nfe is null)
            return null;

        var origIbge = FirstValidIbge(nfe.EmitCMun) ?? "3550308";
        var destIbge = FirstValidIbge(nfe.DestCMun) ?? origIbge;

        var routeCache = await dbContext.RouteDistanceCache
            .AsNoTracking()
            .Where(r => (r.OriginIbgeCode == origIbge && r.DestinationIbgeCode == destIbge) ||
                        (r.OriginIbgeCode == destIbge && r.DestinationIbgeCode == origIbge))
            .Select(r => new
            {
                r.OriginIbgeCode,
                r.DestinationIbgeCode,
                r.OriginLat,
                r.OriginLon,
                r.DestinationLat,
                r.DestinationLon,
                r.DistanceKm
            })
            .FirstOrDefaultAsync(ct);

        bool reversed = routeCache is not null &&
                        origIbge != destIbge &&
                        routeCache.OriginIbgeCode == destIbge;

        var (origLat, origLon) = ResolveCoordinatesWithCepRefinement(origIbge, nfe.EmitCep);
        var (destLat, destLon) = ResolveCoordinatesWithCepRefinement(
            destIbge,
            nfe.DestCep,
            fallbackLat: routeCache is not null ? (reversed ? routeCache.OriginLat : routeCache.DestinationLat) : null,
            fallbackLon: routeCache is not null ? (reversed ? routeCache.OriginLon : routeCache.DestinationLon) : null);
        decimal distanceKm = routeCache?.DistanceKm ?? Math.Max(8.0m, CalculateRoadDistanceKm(origLat, origLon, destLat, destLon));

        string serie = accessKey44.Length >= 25 ? accessKey44[22..25] : "001";
        string formattedNumber = nfe.NNF.ToString("D9");
        formattedNumber = $"{formattedNumber[..3]}.{formattedNumber[3..6]}.{formattedNumber[6..]}";

        var itensDto = nfe.Itens.Select(i =>
        {
            decimal unitPrice = i.QCom > 0m ? Math.Round(i.VProd / i.QCom, 2) : 0m;
            var (_, tempIdealC) = GetShelfLifeProfileByNcm(i.NCM);
            return new NfeSaidaItemDto(
                Id: i.Id,
                CProd: i.CProd,
                XProd: i.XProd,
                Ncm: i.NCM,
                QCom: i.QCom,
                VProd: i.VProd,
                QtdEnviadaKg: i.QCom,
                ValorUnitBrl: unitPrice,
                TempIdealC: tempIdealC
            );
        }).ToList();

        return new NfeSaidaByKeyResponse(
            Id: nfe.Id,
            Chave: nfe.AccessKey,
            Numero: formattedNumber,
            Serie: serie,
            DhEmi: nfe.DhEmi,
            ClienteCod: DeriveClientCode(nfe.DestCnpj, nfe.DestNome),
            ClienteNome: nfe.DestNome ?? "Cliente Destinatário",
            ClienteCnpj: nfe.DestCnpj ?? string.Empty,
            CidadeUf: $"{nfe.DestXMun ?? "CAMPINAS"} - {nfe.DestUf ?? "SP"}",
            DestinationLat: destLat,
            DestinationLon: destLon,
            DistanceKm: distanceKm,
            DocaLat: destLat,
            DocaLng: destLon,
            DistanciaRotaKm: distanceKm,
            Itens: itensDto
        );
    }

    // ========================================================================
    // GRUPO C.2 — POST /api/v1/dock-refusals
    // ========================================================================
    public async Task<(DockRefusalCreatedResponse? Response, RequestValidationResult Validation)> RegisterDockRefusalAsync(
        CreateDockRefusalRequest request,
        CancellationToken ct = default)
    {
        // Validação preliminar de formato e chave Módulo 11
        var preliminaryValidation = CreateDockRefusalValidator.Validate(request);
        if (!preliminaryValidation.IsValid)
        {
            return (null, preliminaryValidation);
        }

        // Carrega a NF-e de venda original para validar qtdKg <= OriginalSaleItem.QCom
        var saleNfe = await dbContext.Nfes55
            .AsNoTracking()
            .Include(n => n.Itens)
            .FirstOrDefaultAsync(n => n.AccessKey == request.NfSaidaChave && n.FinNFe == 1, ct);

        Dictionary<string, decimal>? saleQtyByCProd = saleNfe?.Itens
            .GroupBy(i => i.CProd.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.QCom), StringComparer.OrdinalIgnoreCase);

        var fullValidation = CreateDockRefusalValidator.Validate(request, saleQtyByCProd);
        if (!fullValidation.IsValid)
        {
            return (null, fullValidation);
        }

        var factors = await dbContext.EmissionFactors.AsNoTracking().ToListAsync(ct);
        var transportFactors = await dbContext.TransportEmissionFactors
            .AsNoTracking()
            .ToDictionaryAsync(t => t.Code, t => t.Co2ePerTonKm, ct);

        decimal refrigTruckFactor = transportFactors.GetValueOrDefault("REFRIGERATED_TRUCK", 0.21m);
        decimal dryTruckFactor = transportFactors.GetValueOrDefault("DRY_TRUCK", 0.13m);

        string origIbge = FirstValidIbge(saleNfe?.Emit.CMun) ?? "3550308";
        string destIbge = FirstValidIbge(saleNfe?.Dest?.CMun) ?? origIbge;

        var routeCache = await dbContext.RouteDistanceCache
            .AsNoTracking()
            .FirstOrDefaultAsync(r =>
                (r.OriginIbgeCode == origIbge && r.DestinationIbgeCode == destIbge) ||
                (r.OriginIbgeCode == destIbge && r.DestinationIbgeCode == origIbge), ct);

        bool reversed = routeCache is not null &&
                        origIbge != destIbge &&
                        routeCache.OriginIbgeCode == destIbge;

        var (origLat, origLon) = ResolveCoordinatesWithCepRefinement(origIbge, saleNfe?.Emit.CEP);
        var (docaLat, docaLon) = ResolveCoordinatesWithCepRefinement(
            destIbge,
            saleNfe?.Dest?.CEP,
            fallbackLat: routeCache is not null ? (reversed ? routeCache.OriginLat : routeCache.DestinationLat) : null,
            fallbackLon: routeCache is not null ? (reversed ? routeCache.OriginLon : routeCache.DestinationLon) : null);
        decimal routeDistanceKm = routeCache?.DistanceKm ?? Math.Max(8.0m, CalculateRoadDistanceKm(origLat, origLon, docaLat, docaLon));

        // Verifica se já existe bloco para esta NF-e Pai ou cria um novo
        var existingBlockId = await dbContext.AuditEntities
            .AsNoTracking()
            .Where(a => a.Active && a.AccessKey == request.NfSaidaChave)
            .Select(a => (Guid?)a.IdGuidBlockAudit)
            .FirstOrDefaultAsync(ct);

        Guid blockAuditId = existingBlockId ?? Guid.NewGuid();

        await using var transaction = await dbContext.Database.BeginTransactionAsync(ct);

        var auditEntity = new AuditEntity
        {
            Id = Guid.NewGuid(),
            IdGuidBlockAudit = blockAuditId,
            Active = true,
            ProcessingStatus = ProcessingStatus.Completed,
            AccessKey = request.NfSaidaChave,
            DocumentModel = 55,
            DocumentType = TypeDocumentBR.NFE55,
            DateInserted = DateTime.UtcNow,
            DateUpdated = DateTime.UtcNow,
            OriginMunCode = origIbge,
            DestinationMunCode = destIbge,
            RouteDistanceKm = routeDistanceKm,
            LossReasonCategory = request.Motivo.Trim().ToUpperInvariant(),
            LossReasonSummary = string.IsNullOrWhiteSpace(request.Observacao)
                ? $"Recusa registrada na doca ({request.Motivo}) a {request.TempC:N1}°C."
                : request.Observacao.Trim(),
            FiscalObjectRefKeys = [request.NfSaidaChave]
        };

        string primaryNcm = "08101000";
        string primaryProductName = "HORTIFRUTI PERECIVEL";

        foreach (var reqItem in request.Itens)
        {
            var saleItem = saleNfe?.Itens.FirstOrDefault(i =>
                i.CProd.Equals(reqItem.CProd.Trim(), StringComparison.OrdinalIgnoreCase));

            string ncm = saleItem?.NCM ?? "08101000";
            string xProd = saleItem?.XProd ?? $"ITEM {reqItem.CProd}";
            decimal soldQty = saleItem?.QCom ?? reqItem.QtdKg;
            decimal soldTotal = saleItem?.VProd ?? Math.Round(reqItem.QtdKg * 16.50m, 2);
            decimal soldUnitPrice = soldQty > 0m ? Math.Round(soldTotal / soldQty, 4) : 16.50m;
            string soldUnit = saleItem?.UCom ?? "KG";

            primaryNcm = ncm;
            primaryProductName = xProd;

            var factor = ResolveEmissionFactorEntity(ncm, factors);
            decimal truckFactor = factor.RequiresRefrigeration ? refrigTruckFactor : dryTruckFactor;

            decimal embeddedCo2 = Math.Round(reqItem.QtdKg * factor.ProductionCo2ePerKg, 4);
            decimal deadFreightCo2 = Math.Round((reqItem.QtdKg / 1000m) * (routeDistanceKm * 2m) * truckFactor, 4);
            decimal disposalCo2 = Math.Round(reqItem.QtdKg * factor.LandfillCo2ePerKg, 4);
            decimal returnedTotalValue = Math.Round(reqItem.QtdKg * soldUnitPrice, 2);
            decimal lossPct = soldQty > 0m ? Math.Round((reqItem.QtdKg / soldQty) * 100m, 2) : 100m;

            // Se não existir NfeItemEntity de devolução (recusa preliminar na doca), referencia o item da venda para satisfazer a FK
            Guid itemRefId = saleItem?.Id ?? Guid.Empty;
            if (itemRefId != Guid.Empty)
            {
                auditEntity.Items.Add(new AuditItemEntity
                {
                    Id = Guid.NewGuid(),
                    AuditId = auditEntity.Id,
                    OriginalSaleItemId = saleItem?.Id,
                    ReturnItemId = itemRefId,
                    Ncm = ncm,
                    CFOP = "5202",
                    Ean = saleItem?.CEAN,
                    ProductDescription = xProd,
                    EmissionCategoryName = factor.CategoryName,
                    RequiresRefrigeration = factor.RequiresRefrigeration,
                    SoldQuantity = soldQty,
                    SoldUnit = soldUnit,
                    ReturnedQuantity = reqItem.QtdKg,
                    ReturnedUnit = "KG",
                    SoldWeightKg = soldQty,
                    ReturnedWeightKg = reqItem.QtdKg,
                    PhysicalLossPercent = lossPct,
                    SoldUnitPrice = soldUnitPrice,
                    ReturnedUnitPrice = soldUnitPrice,
                    UnitPriceDifference = 0m,
                    SoldTotalValue = soldTotal,
                    ReturnedTotalValue = returnedTotalValue,
                    MatchStrategy = ItemMatchStrategy.ExactEan,
                    DiscrepancyFlags = AuditDiscrepancyFlags.None,
                    EmbeddedFoodCo2eKg = embeddedCo2,
                    DeadFreightCo2eKg = deadFreightCo2,
                    DisposalCo2eKg = disposalCo2,
                    DisposalDestination = DisposalDestination.Landfill
                });
            }

            auditEntity.TotalReturnedWeightKg += reqItem.QtdKg;
            auditEntity.TotalFinancialLossBrl += returnedTotalValue;
            auditEntity.TotalEmbeddedFoodCo2eKg += embeddedCo2;
            auditEntity.TotalDeadFreightCo2eKg += deadFreightCo2;
            auditEntity.TotalDisposalCo2eKg += disposalCo2;
        }

        // GHG Protocol: TotalCo2eKg operacional soma apenas Frete + Descarte (sem dupla contagem com Cat. 1 Produção Embutida)
        auditEntity.TotalCo2eKg = auditEntity.TotalDeadFreightCo2eKg
                                + auditEntity.TotalDisposalCo2eKg;

        // Só persiste na tabela audit_documents se não violar a constraint única (IdGuidBlockAudit, AccessKey)
        if (!existingBlockId.HasValue)
        {
            dbContext.AuditEntities.Add(auditEntity);
            await dbContext.SaveChangesAsync(ct);
        }
        else if (auditEntity.Items.Count > 0)
        {
            var parentAudit = await dbContext.AuditEntities
                .FirstAsync(a => a.Active && a.IdGuidBlockAudit == blockAuditId && a.AccessKey == request.NfSaidaChave, ct);

            foreach (var item in auditEntity.Items)
            {
                item.AuditId = parentAudit.Id;
                dbContext.AuditItems.Add(item);
            }

            parentAudit.TotalReturnedWeightKg += auditEntity.TotalReturnedWeightKg;
            parentAudit.TotalFinancialLossBrl += auditEntity.TotalFinancialLossBrl;
            parentAudit.TotalEmbeddedFoodCo2eKg += auditEntity.TotalEmbeddedFoodCo2eKg;
            parentAudit.TotalDeadFreightCo2eKg += auditEntity.TotalDeadFreightCo2eKg;
            parentAudit.TotalDisposalCo2eKg += auditEntity.TotalDisposalCo2eKg;
            parentAudit.TotalCo2eKg += auditEntity.TotalCo2eKg;
            parentAudit.LossReasonCategory = auditEntity.LossReasonCategory;
            parentAudit.LossReasonSummary = auditEntity.LossReasonSummary;
            parentAudit.DateUpdated = DateTime.UtcNow;

            await dbContext.SaveChangesAsync(ct);
            auditEntity.Id = parentAudit.Id;
        }

        await transaction.CommitAsync(ct);

        // Calcula janela de vida útil Q10 = 2 e receptor mais próximo alcançável
        decimal elapsedHours = request.HorasDecorridas ?? 2.2m;
        var isochroneMap = await GetIsochroneMapAsync(docaLat, docaLon, primaryNcm, request.TempC, elapsedHours, ct);

        var recommendedReceiver = isochroneMap.ReceptoresAlcancaveis
            .FirstOrDefault(r => r.DentroDaJanela && r.Tipo == "ATACAREJO")
            ?? isochroneMap.ReceptoresAlcancaveis.First();

        int usabilityPct = request.TempC > isochroneMap.VidaUtil.TempReferenciaC + 6m ? 65 : 88;
        decimal deadFreightBrl = Math.Round((auditEntity.TotalReturnedWeightKg / 1000m) * routeDistanceKm * 2m * 2.35m + 260m, 2);

        string nfeNumberStr = saleNfe?.NNF.ToString("D9") ?? request.NfSaidaChave[25..34];
        string clientName = saleNfe?.Dest?.XNome ?? "Supermercados Bandeirantes Campinas S.A.";
        string clientId = DeriveClientCode(saleNfe?.Dest?.CnpjCpf, clientName);

        var incidentDto = new RefusedLoadIncidentDto(
            Id: $"inc-{auditEntity.Id:N}",
            Source: "MANUAL_DOCK",
            NfeNumber: nfeNumberStr,
            AccessKey: SefazAccessKeyValidator.MaskAccessKey(request.NfSaidaChave),
            ClientName: clientName,
            ClientId: clientId,
            RouteDistanceKm: routeDistanceKm,
            Ncm: primaryNcm,
            ProductName: primaryProductName,
            RefusedWeightKg: Math.Round(auditEntity.TotalReturnedWeightKg, 2),
            LoadValueBrl: Math.Round(auditEntity.TotalFinancialLossBrl, 2),
            DeadFreightBrl: deadFreightBrl,
            InfCplRaw: auditEntity.LossReasonSummary ?? string.Empty,
            AiClassification: auditEntity.LossReasonCategory ?? "DOCK_DELAY",
            SuggestedUsabilityPercent: usabilityPct,
            TempC: request.TempC,
            ElapsedHours: elapsedHours,
            DocaLat: docaLat,
            DocaLng: docaLon,
            Emissions: new IncidentEmissionsDto(
                TransportCo2eKg: Math.Round(auditEntity.TotalDeadFreightCo2eKg, 2),
                ProductionCo2eKg: Math.Round(auditEntity.TotalEmbeddedFoodCo2eKg, 2),
                LandfillMethaneCo2eKg: Math.Round(auditEntity.TotalDisposalCo2eKg, 2)
            ),
            Status: "PENDING"
        );

        var response = new DockRefusalCreatedResponse(
            AuditId: auditEntity.Id,
            IdGuidBlockAudit: blockAuditId,
            Incident: incidentDto,
            ReceptorRecomendado: recommendedReceiver,
            RelogioVidaUtil: isochroneMap.VidaUtil,
            DescontoSugeridoPct: 35,
            CaixasEstimadas: Math.Max(1, (int)Math.Round(auditEntity.TotalReturnedWeightKg / 3m))
        );

        // Publica notificação em tempo real via SignalR e SSE (DEMO_RECUSA_DOCA)
        await hubContext.Clients.All.SendAsync("DEMO_RECUSA_DOCA", response, ct);
        sseBroadcaster.Publish(response);

        logger.LogInformation(
            "Recusa na doca registrada com sucesso. Chave Mascarada: {MaskedKey} | Peso: {WeightKg} kg | Receptor Recomendado: {ReceiverId}",
            SefazAccessKeyValidator.MaskAccessKey(request.NfSaidaChave),
            auditEntity.TotalReturnedWeightKg,
            recommendedReceiver.Id);

        return (response, fullValidation);
    }

    // ========================================================================
    // GRUPO D — Mapa Geoespacial, Relógio de Vida Útil (Q10=2) e Isócrona
    // ========================================================================
    public async Task<IsochroneMapResponse> GetIsochroneMapAsync(
        double lat,
        double lon,
        string? ncm,
        decimal tempAtualC,
        decimal horasDecorridas,
        CancellationToken ct = default)
    {
        var (vidaUtilBaseHoras, tempReferenciaC) = GetShelfLifeProfileByNcm(ncm);

        var setting = await dbContext.SystemSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == "DEFAULT", ct);
        decimal urbanSpeedKmh = setting?.UrbanSpeedKmh > 0m ? setting.UrbanSpeedKmh : DefaultUrbanSpeedKmh;

        var dbReceivers = await dbContext.SecondaryReceivers
            .AsNoTracking()
            .Where(r => r.Active)
            .OrderBy(r => r.Nome)
            .Select(r => new ReceiverDto(
                r.Id.ToString(),
                r.Nome,
                r.Tipo,
                r.Lat,
                r.Lng,
                r.RegiaoDoca,
                r.Endereco,
                r.CapacidadeRecebimentoKg))
            .ToListAsync(ct);

        var catalog = dbReceivers.Count > 0 ? dbReceivers : SecondaryReceiversCatalog;

        // Fator Q10 = 2 ^ ((T_atual - T_ref) / 10)
        double deltaTemp = (double)(tempAtualC - tempReferenciaC);
        decimal fatorQ10 = (decimal)Math.Pow(2.0, deltaTemp / 10.0);

        decimal vidaUtilAjustadaHoras = Math.Max(0.1m, vidaUtilBaseHoras / fatorQ10);
        decimal horasRestantes = Math.Max(0m, vidaUtilAjustadaHoras - Math.Max(0m, horasDecorridas));
        decimal alcanceKm = Math.Round(horasRestantes * urbanSpeedKmh * 0.78m, 2);

        int minutosRestantesTotal = (int)Math.Round(horasRestantes * 60m);
        int horasInteiras = minutosRestantesTotal / 60;
        int minutosResto = minutosRestantesTotal % 60;

        decimal percentualRestante = vidaUtilAjustadaHoras > 0m
            ? Math.Clamp(Math.Round((horasRestantes / vidaUtilAjustadaHoras) * 100m, 1), 0m, 100m)
            : 0m;

        bool expirado = minutosRestantesTotal <= 0;
        bool critico = !expirado && horasRestantes < 1m;
        bool alerta = !expirado && !critico && horasRestantes < 3m;

        string formatado = expirado
            ? "0h00 restantes (expirado)"
            : $"{horasInteiras}h{minutosResto:D2} restantes";

        var shelfLifeClock = new ShelfLifeClockDto(
            VidaUtilBaseHoras: vidaUtilBaseHoras,
            TempReferenciaC: tempReferenciaC,
            TempAtualC: tempAtualC,
            HorasDecorridas: horasDecorridas,
            FatorQ10: Math.Round(fatorQ10, 2),
            VidaUtilAjustadaHoras: Math.Round(vidaUtilAjustadaHoras, 2),
            HorasRestantes: Math.Round(horasRestantes, 2),
            MinutosRestantesTotal: minutosRestantesTotal,
            PercentualRestante: percentualRestante,
            Formatado: formatado,
            Critico: critico,
            Alerta: alerta,
            Expirado: expirado
        );

        var polygon = BuildIsochronePolygon(lat, lon, alcanceKm, minutosRestantesTotal, urbanSpeedKmh);

        var reachableReceivers = catalog
            .Select(rec =>
            {
                decimal roadDistanceKm = CalculateRoadDistanceKm(lat, lon, rec.Lat, rec.Lng);
                int estimatedMinutes = Math.Max(3, (int)Math.Round((roadDistanceKm / urbanSpeedKmh) * 60m));
                bool insideWindow = !expirado && estimatedMinutes <= minutosRestantesTotal && roadDistanceKm <= Math.Max(1.5m, alcanceKm * 1.25m);

                return new ReachableReceiverDto(
                    Id: rec.Id,
                    Nome: rec.Nome,
                    Tipo: rec.Tipo,
                    Lat: rec.Lat,
                    Lng: rec.Lng,
                    RegiaoDoca: rec.RegiaoDoca,
                    Endereco: rec.Endereco,
                    CapacidadeRecebimentoKg: rec.CapacidadeRecebimentoKg,
                    DistanciaKm: roadDistanceKm,
                    TempoEstimadoMinutos: estimatedMinutes,
                    DentroDaJanela: insideWindow
                );
            })
            .OrderBy(r => r.TempoEstimadoMinutos)
            .ToList();

        return new IsochroneMapResponse(
            VidaUtil: shelfLifeClock,
            Isocrona: polygon,
            ReceptoresAlcancaveis: reachableReceivers,
            TodosReceptores: catalog
        );
    }

    // ========================================================================
    // GRUPO E — Parâmetros Científicos e Fatores
    // ========================================================================
    public async Task<SystemParametersResponse> GetParametersAsync(CancellationToken ct = default)
    {
        if (memoryCache.TryGetValue(ParametersCacheKey, out SystemParametersResponse? cached) && cached is not null)
        {
            return cached;
        }

        var emissionFactors = await dbContext.EmissionFactors
            .AsNoTracking()
            .OrderBy(f => f.NcmPrefix)
            .Select(f => new EmissionFactorDto(
                f.Id,
                f.NcmPrefix,
                f.CategoryName,
                f.ProductionCo2ePerKg,
                f.RequiresRefrigeration,
                f.LandfillCo2ePerKg,
                f.CompostingCo2ePerKg,
                f.AverageWeightPerBoxKg,
                f.SourceReference))
            .ToListAsync(ct);

        var transportFactors = await dbContext.TransportEmissionFactors
            .AsNoTracking()
            .OrderBy(t => t.Code)
            .Select(t => new TransportEmissionFactorDto(
                t.Id,
                t.Code,
                t.Description,
                t.Co2ePerTonKm,
                t.SourceReference,
                t.Active))
            .ToListAsync(ct);

        var stopWords = await dbContext.AuditStopWords
            .AsNoTracking()
            .OrderBy(s => s.Word)
            .Select(s => new AuditStopWordDto(
                s.Id,
                s.Word,
                s.Active))
            .ToListAsync(ct);

        var settingEntity = await dbContext.SystemSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == "DEFAULT", ct);

        var settingsDto = settingEntity is not null
            ? new SystemSettingsDto(
                settingEntity.UrbanSpeedKmh,
                settingEntity.GwpVersion,
                settingEntity.GwpFonte,
                settingEntity.ScoreCritica,
                settingEntity.ScoreAlta,
                settingEntity.ScoreMedia,
                settingEntity.ScoreBaixa,
                settingEntity.DiscountRecoveryPct,
                settingEntity.CompostingCh4AbatementPct)
            : new SystemSettingsDto(38.0m, "IPCC AR6 (GWP-100: CH4 = 27.9)", "IPCC AR6 WG1 Table 7.15", 40, 20, 8, 3, 72m, 85m);

        var response = new SystemParametersResponse(
            EmissionFactors: emissionFactors,
            TransportEmissionFactors: transportFactors,
            AuditStopWords: stopWords,
            Settings: settingsDto
        );

        memoryCache.Set(ParametersCacheKey, response, TimeSpan.FromMinutes(15));
        return response;
    }

    public async Task<EmissionFactorDto> CreateEmissionFactorAsync(
        CreateEmissionFactorRequest request,
        CancellationToken ct = default)
    {
        var entity = new EmissionFactorEntity
        {
            Id = Guid.NewGuid(),
            NcmPrefix = request.NcmPrefix.Trim().ToUpperInvariant(),
            CategoryName = request.CategoryName.Trim(),
            ProductionCo2ePerKg = request.ProductionCo2ePerKg,
            RequiresRefrigeration = request.RequiresRefrigeration,
            LandfillCo2ePerKg = request.LandfillCo2ePerKg,
            CompostingCo2ePerKg = request.CompostingCo2ePerKg,
            AverageWeightPerBoxKg = request.AverageWeightPerBoxKg,
            SourceReference = request.SourceReference.Trim()
        };

        dbContext.EmissionFactors.Add(entity);
        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);

        return new EmissionFactorDto(
            entity.Id,
            entity.NcmPrefix,
            entity.CategoryName,
            entity.ProductionCo2ePerKg,
            entity.RequiresRefrigeration,
            entity.LandfillCo2ePerKg,
            entity.CompostingCo2ePerKg,
            entity.AverageWeightPerBoxKg,
            entity.SourceReference);
    }

    public async Task<EmissionFactorDto?> UpdateEmissionFactorAsync(
        Guid id,
        UpdateEmissionFactorRequest request,
        CancellationToken ct = default)
    {
        var entity = await dbContext.EmissionFactors
            .FirstOrDefaultAsync(f => f.Id == id, ct);

        if (entity is null)
            return null;

        if (!string.IsNullOrWhiteSpace(request.NcmPrefix))
            entity.NcmPrefix = request.NcmPrefix.Trim().ToUpperInvariant();

        entity.ProductionCo2ePerKg = request.ProductionCo2ePerKg;
        entity.LandfillCo2ePerKg = request.LandfillCo2ePerKg;
        entity.CompostingCo2ePerKg = request.CompostingCo2ePerKg;
        entity.AverageWeightPerBoxKg = request.AverageWeightPerBoxKg;
        entity.SourceReference = request.SourceReference.Trim();

        if (!string.IsNullOrWhiteSpace(request.CategoryName))
            entity.CategoryName = request.CategoryName.Trim();

        if (request.RequiresRefrigeration.HasValue)
            entity.RequiresRefrigeration = request.RequiresRefrigeration.Value;

        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);

        logger.LogInformation(
            "Fator de emissão atualizado para NCM Prefix '{NcmPrefix}' (Id: {FactorId}). Cache invalidado.",
            entity.NcmPrefix,
            entity.Id);

        return new EmissionFactorDto(
            entity.Id,
            entity.NcmPrefix,
            entity.CategoryName,
            entity.ProductionCo2ePerKg,
            entity.RequiresRefrigeration,
            entity.LandfillCo2ePerKg,
            entity.CompostingCo2ePerKg,
            entity.AverageWeightPerBoxKg,
            entity.SourceReference);
    }

    public async Task<bool> DeleteEmissionFactorAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await dbContext.EmissionFactors.FirstOrDefaultAsync(f => f.Id == id, ct);
        if (entity is null) return false;

        dbContext.EmissionFactors.Remove(entity);
        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);
        return true;
    }

    public async Task<TransportEmissionFactorDto> CreateTransportFactorAsync(
        UpsertTransportEmissionFactorRequest request,
        CancellationToken ct = default)
    {
        var entity = new TransportEmissionFactorEntity
        {
            Id = Guid.NewGuid(),
            Code = request.Code.Trim().ToUpperInvariant(),
            Description = request.Description.Trim(),
            Co2ePerTonKm = request.Co2ePerTonKm,
            SourceReference = request.SourceReference.Trim(),
            Active = request.Active
        };

        dbContext.TransportEmissionFactors.Add(entity);
        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);

        return new TransportEmissionFactorDto(
            entity.Id,
            entity.Code,
            entity.Description,
            entity.Co2ePerTonKm,
            entity.SourceReference,
            entity.Active);
    }

    public async Task<TransportEmissionFactorDto?> UpdateTransportFactorAsync(
        Guid id,
        UpsertTransportEmissionFactorRequest request,
        CancellationToken ct = default)
    {
        var entity = await dbContext.TransportEmissionFactors.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (entity is null) return null;

        entity.Code = request.Code.Trim().ToUpperInvariant();
        entity.Description = request.Description.Trim();
        entity.Co2ePerTonKm = request.Co2ePerTonKm;
        entity.SourceReference = request.SourceReference.Trim();
        entity.Active = request.Active;

        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);

        return new TransportEmissionFactorDto(
            entity.Id,
            entity.Code,
            entity.Description,
            entity.Co2ePerTonKm,
            entity.SourceReference,
            entity.Active);
    }

    public async Task<bool> DeleteTransportFactorAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await dbContext.TransportEmissionFactors.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (entity is null) return false;

        dbContext.TransportEmissionFactors.Remove(entity);
        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);
        return true;
    }

    public async Task<AuditStopWordDto> CreateStopWordAsync(
        UpsertAuditStopWordRequest request,
        CancellationToken ct = default)
    {
        var normalized = request.Word.Trim().ToUpperInvariant();
        var existing = await dbContext.AuditStopWords
            .FirstOrDefaultAsync(s => s.Word.ToUpper() == normalized, ct);

        if (existing is not null)
        {
            existing.Active = request.Active;
            await dbContext.SaveChangesAsync(ct);
            memoryCache.Remove(ParametersCacheKey);
            return new AuditStopWordDto(existing.Id, existing.Word, existing.Active);
        }

        var entity = new AuditStopWordEntity
        {
            Id = Guid.NewGuid(),
            Word = normalized,
            Active = request.Active
        };

        dbContext.AuditStopWords.Add(entity);
        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);

        return new AuditStopWordDto(entity.Id, entity.Word, entity.Active);
    }

    public async Task<AuditStopWordDto?> UpdateStopWordAsync(
        Guid id,
        UpsertAuditStopWordRequest request,
        CancellationToken ct = default)
    {
        var entity = await dbContext.AuditStopWords.FirstOrDefaultAsync(s => s.Id == id, ct);
        if (entity is null) return null;

        entity.Word = request.Word.Trim().ToUpperInvariant();
        entity.Active = request.Active;
        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);

        return new AuditStopWordDto(entity.Id, entity.Word, entity.Active);
    }

    public async Task<bool> DeleteStopWordAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await dbContext.AuditStopWords.FirstOrDefaultAsync(s => s.Id == id, ct);
        if (entity is null) return false;

        dbContext.AuditStopWords.Remove(entity);
        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);
        return true;
    }

    public async Task<SystemSettingsDto> UpdateSystemSettingsAsync(
        SystemSettingsDto request,
        CancellationToken ct = default)
    {
        var entity = await dbContext.SystemSettings
            .FirstOrDefaultAsync(s => s.Key == "DEFAULT", ct);

        if (entity is null)
        {
            entity = new SystemSettingEntity { Key = "DEFAULT" };
            dbContext.SystemSettings.Add(entity);
        }

        entity.UrbanSpeedKmh = Math.Clamp(request.UrbanSpeedKmh, 5m, 120m);
        entity.GwpVersion = string.IsNullOrWhiteSpace(request.GwpVersion) ? entity.GwpVersion : request.GwpVersion.Trim();
        entity.GwpFonte = string.IsNullOrWhiteSpace(request.GwpFonte) ? entity.GwpFonte : request.GwpFonte.Trim();
        entity.ScoreCritica = Math.Clamp(request.ScoreCritica, 1, 100);
        entity.ScoreAlta = Math.Clamp(request.ScoreAlta, 1, 100);
        entity.ScoreMedia = Math.Clamp(request.ScoreMedia, 1, 100);
        entity.ScoreBaixa = Math.Clamp(request.ScoreBaixa, 1, 100);
        entity.DiscountRecoveryPct = Math.Clamp(request.DiscountRecoveryPct, 1m, 100m);
        entity.CompostingCh4AbatementPct = Math.Clamp(request.CompostingCh4AbatementPct, 1m, 100m);
        entity.UpdatedAtUtc = DateTime.UtcNow;

        await dbContext.SaveChangesAsync(ct);
        memoryCache.Remove(ParametersCacheKey);

        return new SystemSettingsDto(
            entity.UrbanSpeedKmh,
            entity.GwpVersion,
            entity.GwpFonte,
            entity.ScoreCritica,
            entity.ScoreAlta,
            entity.ScoreMedia,
            entity.ScoreBaixa,
            entity.DiscountRecoveryPct,
            entity.CompostingCh4AbatementPct);
    }

    public async Task<IReadOnlyList<ReceiverDto>> GetReceiversAsync(CancellationToken ct = default)
    {
        var dbList = await dbContext.SecondaryReceivers
            .AsNoTracking()
            .Where(r => r.Active)
            .OrderBy(r => r.RegiaoDoca)
            .ThenBy(r => r.Nome)
            .Select(r => new ReceiverDto(
                r.Id.ToString(),
                r.Nome,
                r.Tipo,
                r.Lat,
                r.Lng,
                r.RegiaoDoca,
                r.Endereco,
                r.CapacidadeRecebimentoKg))
            .ToListAsync(ct);

        return dbList.Count > 0 ? dbList : SecondaryReceiversCatalog;
    }

    public async Task<ReceiverDto> CreateReceiverAsync(
        UpsertReceiverRequest request,
        CancellationToken ct = default)
    {
        double lat = request.Lat;
        double lng = request.Lng;

        if (lat == 0 && lng == 0 && IbgeMunicipalityCatalog.TryGetByCode(request.IbgeCode, out var mun))
        {
            lat = mun.Latitude;
            lng = mun.Longitude;
        }

        var entity = new SecondaryReceiverEntity
        {
            Id = Guid.NewGuid(),
            Nome = request.Nome.Trim(),
            Tipo = request.Tipo.Trim().ToUpperInvariant(),
            Lat = lat,
            Lng = lng,
            RegiaoDoca = request.RegiaoDoca.Trim(),
            IbgeCode = request.IbgeCode?.Trim(),
            Endereco = request.Endereco.Trim(),
            ContatoTelefone = request.ContatoTelefone?.Trim(),
            CapacidadeRecebimentoKg = Math.Max(1m, request.CapacidadeRecebimentoKg),
            Active = request.Active,
            CreatedAtUtc = DateTime.UtcNow
        };

        dbContext.SecondaryReceivers.Add(entity);
        await dbContext.SaveChangesAsync(ct);

        return new ReceiverDto(
            entity.Id.ToString(),
            entity.Nome,
            entity.Tipo,
            entity.Lat,
            entity.Lng,
            entity.RegiaoDoca,
            entity.Endereco,
            entity.CapacidadeRecebimentoKg);
    }

    public async Task<ReceiverDto?> UpdateReceiverAsync(
        Guid id,
        UpsertReceiverRequest request,
        CancellationToken ct = default)
    {
        var entity = await dbContext.SecondaryReceivers.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (entity is null) return null;

        double lat = request.Lat;
        double lng = request.Lng;
        if (lat == 0 && lng == 0 && IbgeMunicipalityCatalog.TryGetByCode(request.IbgeCode, out var mun))
        {
            lat = mun.Latitude;
            lng = mun.Longitude;
        }

        entity.Nome = request.Nome.Trim();
        entity.Tipo = request.Tipo.Trim().ToUpperInvariant();
        entity.Lat = lat;
        entity.Lng = lng;
        entity.RegiaoDoca = request.RegiaoDoca.Trim();
        entity.IbgeCode = request.IbgeCode?.Trim();
        entity.Endereco = request.Endereco.Trim();
        entity.ContatoTelefone = request.ContatoTelefone?.Trim();
        entity.CapacidadeRecebimentoKg = Math.Max(1m, request.CapacidadeRecebimentoKg);
        entity.Active = request.Active;

        await dbContext.SaveChangesAsync(ct);

        return new ReceiverDto(
            entity.Id.ToString(),
            entity.Nome,
            entity.Tipo,
            entity.Lat,
            entity.Lng,
            entity.RegiaoDoca,
            entity.Endereco,
            entity.CapacidadeRecebimentoKg);
    }

    public async Task<bool> DeleteReceiverAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await dbContext.SecondaryReceivers.FirstOrDefaultAsync(r => r.Id == id, ct);
        if (entity is null) return false;

        dbContext.SecondaryReceivers.Remove(entity);
        await dbContext.SaveChangesAsync(ct);
        return true;
    }

    public async Task<ReprocessHistoryResponse> ReprocessAuditHistoryAsync(CancellationToken ct = default)
    {
        memoryCache.Remove(ParametersCacheKey);

        var activeAuditRows = await dbContext.AuditEntities
            .AsNoTracking()
            .Where(a => a.Active)
            .Select(a => new { a.IdGuidBlockAudit, a.AccessKey, a.DateInserted })
            .ToListAsync(ct);

        var returnKeys = activeAuditRows.Select(x => x.AccessKey).Distinct().ToList();
        var returnDhEmiByKey = returnKeys.Count == 0
            ? new Dictionary<string, DateTimeOffset>(StringComparer.Ordinal)
            : await dbContext.Nfes55
                .AsNoTracking()
                .Where(n => returnKeys.Contains(n.AccessKey) && n.FinNFe == 4)
                .GroupBy(n => n.AccessKey)
                .Select(g => new { AccessKey = g.Key, DhEmi = g.Min(x => x.DhEmi) })
                .ToDictionaryAsync(x => x.AccessKey, x => x.DhEmi, StringComparer.Ordinal, ct);

        var blockIds = activeAuditRows
            .GroupBy(a => a.IdGuidBlockAudit)
            .OrderBy(g => g
                .Where(x => returnDhEmiByKey.ContainsKey(x.AccessKey))
                .Select(x => returnDhEmiByKey[x.AccessKey])
                .DefaultIfEmpty(DateTimeOffset.MaxValue)
                .Min())
            .ThenBy(g => g.Min(x => x.DateInserted))
            .Select(g => g.Key)
            .ToList();

        foreach (var blockId in blockIds)
        {
            await returnAuditProcessor.ProcessBlockAsync(blockId, ct);
        }

        var totalItems = await dbContext.AuditItems
            .AsNoTracking()
            .CountAsync(ct);

        logger.LogInformation(
            "Reprocessamento histórico concluído: {Blocks} bloco(s) e {Items} item(ns) recalculado(s).",
            blockIds.Count,
            totalItems);

        return new ReprocessHistoryResponse(
            TotalBlocosReprocessados: blockIds.Count,
            TotalItensRecalculados: totalItems,
            ExecutadoEmUtc: DateTimeOffset.UtcNow,
            Mensagem: $"{blockIds.Count} bloco(s) de auditoria e {totalItems} item(ns) foram recalculados no banco com os parâmetros atuais."
        );
    }

    // ========================================================================
    // GRUPO F — Documentos Fiscais Importados (Paginado + Detalhe do XML)
    // ========================================================================
    public async Task<PaginatedImportedDocumentsResponse> GetImportedDocumentsAsync(
        ImportedDocumentsFilterQuery query,
        CancellationToken ct = default)
    {
        int page = Math.Max(1, query.Page);
        int pageSize = Math.Clamp(query.PageSize <= 0 ? 15 : query.PageSize, 1, 100);

        // Mapa de AccessKey -> IdGuidBlockAudit ativo
        var auditBlockRows = await dbContext.AuditEntities
            .AsNoTracking()
            .Where(a => a.Active)
            .Select(a => new { a.AccessKey, a.IdGuidBlockAudit, a.FiscalObjectRefKeys })
            .ToListAsync(ct);

        var blockByAccessKey = new Dictionary<string, Guid>(StringComparer.Ordinal);
        foreach (var row in auditBlockRows)
        {
            if (!string.IsNullOrWhiteSpace(row.AccessKey))
                blockByAccessKey.TryAdd(row.AccessKey, row.IdGuidBlockAudit);
            foreach (var rk in row.FiscalObjectRefKeys)
            {
                if (!string.IsNullOrWhiteSpace(rk))
                    blockByAccessKey.TryAdd(rk, row.IdGuidBlockAudit);
            }
        }

        // Busca agregada leve de NF-es 55 (sem materializar todos os itens em memória)
        var nfeRows = await dbContext.Nfes55
            .AsNoTracking()
            .Select(n => new
            {
                n.Id,
                n.AccessKey,
                n.DocumentModel,
                n.FinNFe,
                n.NNF,
                n.NatOp,
                EmitNome = n.Emit.XNome ?? "Não informado",
                EmitCnpj = n.Emit.CnpjCpf ?? n.IssuerCnpj,
                DestNome = n.Dest != null ? (n.Dest.XNome ?? "Não informado") : "Não informado",
                DestCnpj = n.Dest != null ? (n.Dest.CnpjCpf ?? string.Empty) : string.Empty,
                Mun = n.Dest != null && !string.IsNullOrEmpty(n.Dest.XMun) ? n.Dest.XMun : (n.Emit.XMun ?? string.Empty),
                Uf = n.Dest != null && !string.IsNullOrEmpty(n.Dest.UF) ? n.Dest.UF : (n.Emit.UF ?? string.Empty),
                n.DhEmi,
                n.CreatedAt,
                ValorTotal = n.Itens.Sum(i => (decimal?)i.VProd) ?? 0m,
                PesoVolumes = n.Volumes.Sum(v => v.PesoL) ?? 0m,
                PesoItens = n.Itens.Sum(i => (decimal?)i.QCom) ?? 0m,
                ItensCount = n.Itens.Count,
                n.ProcessingStatus,
                n.ChavesNFeReferenciadas,
                n.InfCpl
            })
            .ToListAsync(ct);

        var cteRows = await dbContext.Ctes57
            .AsNoTracking()
            .Select(c => new
            {
                c.Id,
                c.AccessKey,
                c.DocumentModel,
                c.EmitDoc,
                c.DestDoc,
                c.CMunIni,
                c.UfIni,
                c.CMunFim,
                c.UfFim,
                c.ProPred,
                c.DhEmi,
                c.CreatedAt,
                c.VTPrest,
                c.VCarga,
                c.QCargaKg,
                c.ProcessingStatus,
                c.ChavesNFe
            })
            .ToListAsync(ct);

        var allDocs = new List<ImportedDocumentRowDto>(nfeRows.Count + cteRows.Count);

        foreach (var n in nfeRows)
        {
            var tipo = n.FinNFe == 4 ? "NFE_DEVOLUCAO" : "NFE_SAIDA";
            Guid? blockId = blockByAccessKey.TryGetValue(n.AccessKey, out var bId) ? bId : null;
            var munUf = string.IsNullOrWhiteSpace(n.Mun)
                ? (string.IsNullOrWhiteSpace(n.Uf) ? "—" : n.Uf)
                : $"{n.Mun}/{n.Uf}";

            allDocs.Add(new ImportedDocumentRowDto(
                Id: n.Id,
                AccessKey: n.AccessKey,
                DocumentModel: n.DocumentModel > 0 ? n.DocumentModel : 55,
                TipoDocumento: tipo,
                Numero: n.NNF.ToString(),
                NatOp: n.NatOp,
                EmitenteNome: n.EmitNome,
                EmitenteCnpj: n.EmitCnpj,
                DestinatarioNome: n.DestNome,
                DestinatarioCnpj: n.DestCnpj,
                MunicipioUf: munUf,
                DhEmi: n.DhEmi,
                CreatedAt: n.CreatedAt,
                ValorTotalBrl: Math.Round(n.ValorTotal, 2),
                PesoTotalKg: Math.Round(n.PesoVolumes > 0m ? n.PesoVolumes : n.PesoItens, 2),
                QuantidadeItens: n.ItensCount,
                ProcessingStatus: n.ProcessingStatus.ToString(),
                IdGuidBlockAudit: blockId,
                ChavesReferenciadas: n.ChavesNFeReferenciadas,
                InfCpl: n.InfCpl
            ));
        }

        foreach (var c in cteRows)
        {
            long nCt = c.AccessKey.Length >= 34 && long.TryParse(c.AccessKey.AsSpan(25, 9), out var parsed) ? parsed : 0;
            Guid? blockId = blockByAccessKey.TryGetValue(c.AccessKey, out var bId) ? bId : null;
            var ini = ResolveMunicipalityName(c.CMunIni);
            var fim = ResolveMunicipalityName(c.CMunFim);

            allDocs.Add(new ImportedDocumentRowDto(
                Id: c.Id,
                AccessKey: c.AccessKey,
                DocumentModel: c.DocumentModel > 0 ? c.DocumentModel : 57,
                TipoDocumento: "CTE_57",
                Numero: nCt.ToString(),
                NatOp: string.IsNullOrWhiteSpace(c.ProPred) ? "TRANSPORTE RODOVIÁRIO (CT-e 57)" : c.ProPred,
                EmitenteNome: $"Transportadora ({c.EmitDoc})",
                EmitenteCnpj: c.EmitDoc,
                DestinatarioNome: string.IsNullOrWhiteSpace(c.DestDoc) ? "—" : $"CNPJ {c.DestDoc}",
                DestinatarioCnpj: c.DestDoc,
                MunicipioUf: $"{ini}/{c.UfIni} → {fim}/{c.UfFim}",
                DhEmi: c.DhEmi,
                CreatedAt: c.CreatedAt,
                ValorTotalBrl: Math.Round(c.VTPrest > 0m ? c.VTPrest : c.VCarga, 2),
                PesoTotalKg: Math.Round(c.QCargaKg, 2),
                QuantidadeItens: c.ChavesNFe.Count,
                ProcessingStatus: c.ProcessingStatus.ToString(),
                IdGuidBlockAudit: blockId,
                ChavesReferenciadas: c.ChavesNFe,
                InfCpl: c.ProPred
            ));
        }

        int totalSaidas = allDocs.Count(d => d.TipoDocumento == "NFE_SAIDA");
        int totalDevolucoes = allDocs.Count(d => d.TipoDocumento == "NFE_DEVOLUCAO");
        int totalCtes = allDocs.Count(d => d.TipoDocumento == "CTE_57");

        IEnumerable<ImportedDocumentRowDto> filtered = allDocs;

        if (!string.IsNullOrWhiteSpace(query.Tipo) && !query.Tipo.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var tipoFilter = query.Tipo.Trim().ToUpperInvariant();
            filtered = filtered.Where(d => d.TipoDocumento == tipoFilter);
        }

        if (query.BlocoId.HasValue)
        {
            filtered = filtered.Where(d => d.IdGuidBlockAudit == query.BlocoId.Value);
        }

        if (query.DataInicio.HasValue)
        {
            var start = query.DataInicio.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            filtered = filtered.Where(d => d.DhEmi.UtcDateTime >= start || d.CreatedAt.UtcDateTime >= start);
        }

        if (query.DataFim.HasValue)
        {
            var end = query.DataFim.Value.ToDateTime(TimeOnly.MaxValue, DateTimeKind.Utc);
            filtered = filtered.Where(d => d.DhEmi.UtcDateTime <= end || d.CreatedAt.UtcDateTime <= end);
        }

        if (!string.IsNullOrWhiteSpace(query.Busca))
        {
            var rawQ = query.Busca.Trim();
            var digitsQ = OnlyDigits(rawQ);
            filtered = filtered.Where(d =>
                d.AccessKey.Contains(rawQ, StringComparison.OrdinalIgnoreCase) ||
                (!string.IsNullOrEmpty(digitsQ) && d.AccessKey.Contains(digitsQ, StringComparison.Ordinal)) ||
                d.Numero.Contains(rawQ, StringComparison.OrdinalIgnoreCase) ||
                d.EmitenteNome.Contains(rawQ, StringComparison.OrdinalIgnoreCase) ||
                d.DestinatarioNome.Contains(rawQ, StringComparison.OrdinalIgnoreCase) ||
                d.EmitenteCnpj.Contains(rawQ, StringComparison.OrdinalIgnoreCase) ||
                d.DestinatarioCnpj.Contains(rawQ, StringComparison.OrdinalIgnoreCase) ||
                d.MunicipioUf.Contains(rawQ, StringComparison.OrdinalIgnoreCase) ||
                (d.IdGuidBlockAudit.HasValue && d.IdGuidBlockAudit.Value.ToString().Contains(rawQ, StringComparison.OrdinalIgnoreCase)) ||
                d.ChavesReferenciadas.Any(k => k.Contains(rawQ, StringComparison.OrdinalIgnoreCase) || (!string.IsNullOrEmpty(digitsQ) && k.Contains(digitsQ, StringComparison.Ordinal))));
        }

        var ordered = filtered
            .OrderByDescending(d => d.CreatedAt)
            .ThenByDescending(d => d.DhEmi)
            .ToList();

        int totalCount = ordered.Count;
        int totalPages = totalCount == 0 ? 1 : (int)Math.Ceiling(totalCount / (double)pageSize);
        var pagedItems = ordered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return new PaginatedImportedDocumentsResponse(
            Page: page,
            PageSize: pageSize,
            TotalCount: totalCount,
            TotalPages: totalPages,
            TotalSaidas: totalSaidas,
            TotalDevolucoes: totalDevolucoes,
            TotalCtes: totalCtes,
            Items: pagedItems
        );
    }

    public async Task<ImportedDocumentDetailDto?> GetImportedDocumentDetailAsync(
        Guid documentId,
        CancellationToken ct = default)
    {
        var nfeEntity = await dbContext.Nfes55
            .AsNoTracking()
            .AsSplitQuery()
            .Include(n => n.Volumes)
            .Include(n => n.Itens)
            .FirstOrDefaultAsync(n => n.Id == documentId, ct);

        if (nfeEntity is not null)
        {
            var dto = ProjectNfe55Dto(nfeEntity);
            var blockId = await dbContext.AuditEntities
                .AsNoTracking()
                .Where(a => a.Active && (a.AccessKey == dto.AccessKey || a.FiscalObjectRefKeys.Contains(dto.AccessKey)))
                .Select(a => (Guid?)a.IdGuidBlockAudit)
                .FirstOrDefaultAsync(ct);

            var refKey = dto.ChavesNFeReferenciadas.FirstOrDefault() ?? string.Empty;
            var xml = BuildSynthesizedXmlFromDto(dto, refKey);
            var pesoVol = dto.Volumes.Sum(v => v.PesoL ?? 0m);
            var pesoItens = dto.Itens.Sum(i => i.QCom);
            var munUf = !string.IsNullOrWhiteSpace(dto.Dest?.XMun)
                ? $"{dto.Dest.XMun}/{dto.Dest.Uf}"
                : $"{dto.Emit.XMun}/{dto.Emit.Uf}";

            var summary = new ImportedDocumentRowDto(
                Id: dto.Id,
                AccessKey: dto.AccessKey,
                DocumentModel: dto.DocumentModel,
                TipoDocumento: dto.FinNFe == 4 ? "NFE_DEVOLUCAO" : "NFE_SAIDA",
                Numero: dto.NNF.ToString(),
                NatOp: dto.NatOp,
                EmitenteNome: dto.Emit.XNome,
                EmitenteCnpj: dto.Emit.CnpjCpf,
                DestinatarioNome: dto.Dest?.XNome ?? "Não informado",
                DestinatarioCnpj: dto.Dest?.CnpjCpf ?? string.Empty,
                MunicipioUf: munUf,
                DhEmi: dto.DhEmi,
                CreatedAt: nfeEntity.CreatedAt,
                ValorTotalBrl: Math.Round(dto.Itens.Sum(i => i.VProd), 2),
                PesoTotalKg: Math.Round(pesoVol > 0m ? pesoVol : pesoItens, 2),
                QuantidadeItens: dto.Itens.Count,
                ProcessingStatus: dto.ProcessingStatus,
                IdGuidBlockAudit: blockId,
                ChavesReferenciadas: dto.ChavesNFeReferenciadas,
                InfCpl: dto.InfCpl
            );

            return new ImportedDocumentDetailDto(summary, dto.Itens, xml);
        }

        var cteEntity = await dbContext.Ctes57
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == documentId, ct);

        if (cteEntity is not null)
        {
            var dto = ProjectCte57Dto(cteEntity);
            var blockId = await dbContext.AuditEntities
                .AsNoTracking()
                .Where(a => a.Active && (a.AccessKey == dto.AccessKey || a.FiscalObjectRefKeys.Contains(dto.AccessKey)))
                .Select(a => (Guid?)a.IdGuidBlockAudit)
                .FirstOrDefaultAsync(ct);

            var nfeRefsXml = string.Join(
                Environment.NewLine,
                dto.ChavesNFe.Select(k => $"          <infNFe><chave>{k}</chave></infNFe>"));

            var xml = $"""
                <cteProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/cte">
                  <CTe>
                    <infCte Id="CTe{dto.AccessKey}" versao="4.00">
                      <ide>
                        <mod>57</mod>
                        <nCT>{dto.NCT}</nCT>
                        <dhEmi>{dto.DhEmi:O}</dhEmi>
                        <xMunIni>{dto.XMunIni}</xMunIni><UFIni>{dto.UfIni}</UFIni>
                        <xMunFim>{dto.XMunFim}</xMunFim><UFFim>{dto.UfFim}</UFFim>
                      </ide>
                      <vPrest><vTPrest>{dto.VTPrest.ToString("F2", CultureInfo.InvariantCulture)}</vTPrest></vPrest>
                      <infCTeNorm>
                        <infCarga><vCarga>{dto.VCarga.ToString("F2", CultureInfo.InvariantCulture)}</vCarga><qCarga>{dto.QCargaKg.ToString("F2", CultureInfo.InvariantCulture)}</qCarga></infCarga>
                        <infDoc>
                {nfeRefsXml}
                        </infDoc>
                      </infCTeNorm>
                    </infCte>
                  </CTe>
                </cteProc>
                """;

            var summary = new ImportedDocumentRowDto(
                Id: dto.Id,
                AccessKey: dto.AccessKey,
                DocumentModel: 57,
                TipoDocumento: "CTE_57",
                Numero: dto.NCT.ToString(),
                NatOp: string.IsNullOrWhiteSpace(cteEntity.ProPred) ? "TRANSPORTE RODOVIÁRIO (CT-e 57)" : cteEntity.ProPred,
                EmitenteNome: $"Transportadora ({cteEntity.EmitDoc})",
                EmitenteCnpj: cteEntity.EmitDoc,
                DestinatarioNome: string.IsNullOrWhiteSpace(cteEntity.DestDoc) ? "—" : $"CNPJ {cteEntity.DestDoc}",
                DestinatarioCnpj: cteEntity.DestDoc,
                MunicipioUf: $"{dto.XMunIni}/{dto.UfIni} → {dto.XMunFim}/{dto.UfFim}",
                DhEmi: dto.DhEmi,
                CreatedAt: cteEntity.CreatedAt,
                ValorTotalBrl: Math.Round(dto.VTPrest > 0m ? dto.VTPrest : dto.VCarga, 2),
                PesoTotalKg: Math.Round(dto.QCargaKg, 2),
                QuantidadeItens: dto.ChavesNFe.Count,
                ProcessingStatus: cteEntity.ProcessingStatus.ToString(),
                IdGuidBlockAudit: blockId,
                ChavesReferenciadas: dto.ChavesNFe,
                InfCpl: cteEntity.ProPred
            );

            return new ImportedDocumentDetailDto(summary, [], xml);
        }

        return null;
    }

    // ========================================================================
    // HELPERS & PROJEÇÕES SEGURAS
    // ========================================================================
    private static Nfe55ResponseDto ProjectNfe55Dto(Nfe55Entity n) => new(
        Id: n.Id,
        DocumentModel: n.DocumentModel > 0 ? n.DocumentModel : 55,
        DocumentType: "NFe55",
        AccessKey: n.AccessKey,
        NNF: n.NNF,
        NatOp: n.NatOp,
        DhEmi: n.DhEmi,
        FinNFe: n.FinNFe,
        CStat: n.CStat,
        InfCpl: n.InfCpl,
        CalculationStatus: n.CalculationStatus.ToString(),
        ProcessingStatus: n.ProcessingStatus.ToString(),
        CalculationEngineVersion: n.CalculationEngineVersion ?? "v1.0.0",
        Emit: new NfeActorDto(
            n.Emit.CnpjCpf,
            n.Emit.XNome,
            n.Emit.CMun,
            n.Emit.XMun,
            n.Emit.UF,
            n.Emit.CEP,
            n.Emit.XPais ?? "BRASIL"),
        Dest: n.Dest is null
            ? null
            : new NfeActorDto(
                n.Dest.CnpjCpf,
                n.Dest.XNome,
                n.Dest.CMun,
                n.Dest.XMun,
                n.Dest.UF,
                n.Dest.CEP,
                n.Dest.XPais ?? "BRASIL"),
        ChavesNFeReferenciadas: n.ChavesNFeReferenciadas,
        Volumes: n.Volumes
            .Select(v => new NfeVolDto(v.Id, v.QVol, v.Esp, v.PesoL, v.PesoB))
            .ToList(),
        Itens: n.Itens
            .OrderBy(i => i.NItem)
            .Select(i => new NfeItemDto(
                i.Id,
                i.NItem,
                i.CProd,
                i.NCM,
                i.XProd,
                i.CFOP,
                i.UCom,
                i.QCom,
                i.VProd,
                i.CEAN,
                i.RefNfeKey,
                i.RefNfeItem))
            .ToList(),
        ModFrete: n.ModFrete
    );

    private static DockCheckinDto MapDockCheckinDto(DockCheckinEntity d) => new(
        Id: d.Id,
        AuditId: d.AuditId,
        BlockAuditId: d.BlockAuditId,
        ReturnNfeAccessKey: d.ReturnNfeAccessKey,
        PhysicalStatus: d.PhysicalStatus,
        ScaleWeightKg: d.ScaleWeightKg,
        MeasuredTempC: d.MeasuredTempC,
        SanitaryCondition: d.SanitaryCondition,
        VehiclePlate: d.VehiclePlate,
        RomaneioNumber: d.RomaneioNumber,
        InspectorName: d.InspectorName,
        Notes: d.Notes,
        CheckedInAtUtc: d.CheckedInAtUtc
    );

    private static (string TransportScopeLabel, string DisposalScopeLabel) ResolveGhgScopeLabels(
        Nfe55ResponseDto parentSaleNfe,
        IReadOnlyList<Nfe55ResponseDto> returnNfes,
        IReadOnlyList<Cte57ResponseDto> freightCtes,
        IReadOnlyList<AuditItemDto> auditItems,
        DockCheckinDto? latestCheckin)
    {
        int modFrete = returnNfes.FirstOrDefault()?.ModFrete ?? parentSaleNfe.ModFrete;
        bool hasCte = freightCtes.Count > 0;

        string transportLabel = latestCheckin?.PhysicalStatus == "NO_PHYSICAL_ENTRY"
            ? "Sem Transporte Real (Apenas NF-e)"
            : hasCte
                ? "Escopo 3 • Cat. 4 (Frete Contratado c/ CT-e)"
                : modFrete switch
                {
                    3 => "Escopo 1 (Frota Própria do Distribuidor)",
                    1 or 4 => "Escopo 3 • Cat. 9 (Transporte Downstream / Cliente)",
                    9 => "Escopo 3 • Cat. 4 (Apenas Ida — Sem Retorno)",
                    _ => "Escopo 3 • Cat. 4 (Transporte Terceirizado)"
                };

        bool anyStoreDisposal = latestCheckin?.PhysicalStatus == "DISPOSED_AT_STORE" ||
                                auditItems.Any(i => i.DisposalDestination == "StoreDisposalNoReturn");
        bool allRescued = auditItems.Count > 0 &&
                          auditItems.All(i => i.DisposalDestination is "FoodBankDonation" or "DiscountRedirection");

        string disposalLabel = latestCheckin?.PhysicalStatus == "NO_PHYSICAL_ENTRY"
            ? "Sem Descarte Físico (Contestação)"
            : allRescued
                ? "Aterro Evitado (Lei 14.016 / Escoamento)"
                : anyStoreDisposal
                    ? "Escopo 3 • Cat. 12 (Descarte Fim de Vida em Loja)"
                    : "Escopo 3 • Cat. 5 (Resíduos da Operação no CD)";

        return (transportLabel, disposalLabel);
    }

    private async Task<decimal> ResolveDiversionDistanceKmAsync(
        string? originMunCode,
        string? destMunCode,
        string? targetLocationId,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(targetLocationId))
            return 12.0m;

        double docaLat = -22.9099, docaLon = -47.0626;
        if (IbgeMunicipalityCatalog.TryGetByCode(destMunCode ?? originMunCode, out var munInfo))
        {
            docaLat = munInfo.Latitude;
            docaLon = munInfo.Longitude;
        }

        if (Guid.TryParse(targetLocationId, out var receiverGuid))
        {
            var dbRec = await dbContext.SecondaryReceivers
                .AsNoTracking()
                .FirstOrDefaultAsync(r => r.Id == receiverGuid, ct);
            if (dbRec is not null)
            {
                return Math.Max(2.5m, CalculateRoadDistanceKm(docaLat, docaLon, dbRec.Lat, dbRec.Lng));
            }
        }

        var catRec = SecondaryReceiversCatalog.FirstOrDefault(r =>
            string.Equals(r.Id, targetLocationId, StringComparison.OrdinalIgnoreCase));
        if (catRec is not null)
        {
            return Math.Max(2.5m, CalculateRoadDistanceKm(docaLat, docaLon, catRec.Lat, catRec.Lng));
        }

        return 12.0m;
    }

    private static Cte57ResponseDto ProjectCte57Dto(Cte57Entity c)
    {
        long nCt = c.AccessKey.Length >= 34 && long.TryParse(c.AccessKey.AsSpan(25, 9), out var parsedNct)
            ? parsedNct
            : 0;

        bool isRefrig = c.ProPred.Contains("REFRIG", StringComparison.OrdinalIgnoreCase) ||
                        c.ProPred.Contains("FRIO", StringComparison.OrdinalIgnoreCase) ||
                        c.ProPred.Contains("PERECIV", StringComparison.OrdinalIgnoreCase) ||
                        c.ProPred.Contains("HORTI", StringComparison.OrdinalIgnoreCase);

        return new Cte57ResponseDto(
            Id: c.Id,
            DocumentModel: c.DocumentModel > 0 ? c.DocumentModel : 57,
            DocumentType: "CTe57",
            AccessKey: c.AccessKey,
            NCT: nCt,
            DhEmi: c.DhEmi,
            CMunIni: c.CMunIni,
            XMunIni: ResolveMunicipalityName(c.CMunIni),
            UfIni: c.UfIni,
            CMunFim: c.CMunFim,
            XMunFim: ResolveMunicipalityName(c.CMunFim),
            UfFim: c.UfFim,
            QCargaKg: c.QCargaKg,
            VCarga: c.VCarga,
            VTPrest: c.VTPrest,
            TransportFactorCode: isRefrig ? "REFRIGERATED_TRUCK" : "DRY_TRUCK",
            ChavesNFe: c.ChavesNFe
        );
    }

    private static Nfe55ResponseDto CreatePlaceholderParentNfe(string parentKey, Nfe55ResponseDto? firstReturn)
    {
        long nNf = parentKey.Length >= 34 && long.TryParse(parentKey.AsSpan(25, 9), out var parsed)
            ? parsed
            : 0;

        string cnpj = parentKey.Length >= 20 ? parentKey[6..20] : (firstReturn?.Dest?.CnpjCpf ?? "48921094000172");

        return new Nfe55ResponseDto(
            Id: Guid.Empty,
            DocumentModel: 55,
            DocumentType: "NFe55",
            AccessKey: parentKey,
            NNF: nNf,
            NatOp: "NF-e de saída original não importada",
            DhEmi: firstReturn?.DhEmi.AddHours(-8) ?? DateTimeOffset.UtcNow,
            FinNFe: 1,
            CStat: 100,
            InfCpl: string.Empty,
            CalculationStatus: "Completed",
            ProcessingStatus: "Completed",
            CalculationEngineVersion: "v1.0.0",
            Emit: firstReturn?.Dest ?? new NfeActorDto(cnpj, "DISTRIBUIDOR MATRIZ", "3550308", "SAO PAULO", "SP", "05316900"),
            Dest: firstReturn?.Emit,
            ChavesNFeReferenciadas: [],
            Volumes: [],
            Itens: []
        );
    }

    private static decimal ComputeItemUnbackedValueBrl(
        AuditItemDto item,
        IReadOnlyDictionary<Guid, decimal> cumulativeBySaleItem)
    {
        if (item.DiscrepancyFlags.Any(f => f is "OrphanItem" or "BranchDifferent"))
            return item.ReturnedTotalValue;

        decimal totalCumKg = item.OriginalSaleItemId.HasValue &&
                             cumulativeBySaleItem.TryGetValue(item.OriginalSaleItemId.Value, out var sumKg)
            ? sumKg
            : item.ReturnedWeightKg;

        if ((item.SoldWeightKg > 0m && totalCumKg > item.SoldWeightKg * 1.005m) ||
            item.DiscrepancyFlags.Contains("QuantityExceeded"))
        {
            if (item.SoldWeightKg <= 0m)
                return item.ReturnedTotalValue;

            decimal excessKg = Math.Min(item.ReturnedWeightKg, Math.Max(0m, totalCumKg - item.SoldWeightKg));
            decimal excessRatio = item.ReturnedWeightKg > 0m ? excessKg / item.ReturnedWeightKg : 1m;
            return Math.Round(item.ReturnedTotalValue * excessRatio, 2);
        }

        if (item.UnitPriceDifference > 0.01m)
        {
            bool sameUnit = string.Equals(item.SoldUnit, item.ReturnedUnit, StringComparison.OrdinalIgnoreCase);
            decimal qtyBasis = sameUnit ? item.ReturnedQuantity : item.ReturnedWeightKg;
            return Math.Round(Math.Max(0m, qtyBasis * item.UnitPriceDifference), 2);
        }

        return item.DiscrepancyFlags.Contains("UnitPriceDivergence")
            ? Math.Round(Math.Abs(item.ReturnedTotalValue - (string.Equals(item.SoldUnit, item.ReturnedUnit, StringComparison.OrdinalIgnoreCase)
                ? item.ReturnedQuantity * item.SoldUnitPrice
                : item.ReturnedWeightKg * item.SoldUnitPrice)), 2)
            : 0m;
    }

    private static string FormatMatchStrategy(ItemMatchStrategy strategy) => strategy switch
    {
        ItemMatchStrategy.DfeReferenciado => "DfeReferenciado",
        ItemMatchStrategy.ExactEan => "ExactCodeAndEan",
        ItemMatchStrategy.NcmAndPrice or ItemMatchStrategy.NcmAndText => "NcmAndSemanticStopWords",
        ItemMatchStrategy.NcmFallback => "InfCplAiBoxWeightNormalization",
        _ => "Unmatched"
    };

    private static IReadOnlyList<string> FormatDiscrepancyFlags(AuditDiscrepancyFlags flags)
    {
        if (flags == AuditDiscrepancyFlags.None)
            return ["None"];

        var list = new List<string>();
        if (flags.HasFlag(AuditDiscrepancyFlags.OverReturn)) list.Add("QuantityExceeded");
        if (flags.HasFlag(AuditDiscrepancyFlags.PriceMismatch)) list.Add("UnitPriceDivergence");
        if (flags.HasFlag(AuditDiscrepancyFlags.UnitConverted)) list.Add("UnitMismatchNormalized");
        if (flags.HasFlag(AuditDiscrepancyFlags.OrphanItem)) list.Add("OrphanItem");
        if (flags.HasFlag(AuditDiscrepancyFlags.BranchDifferent)) list.Add("BranchDifferent");

        return list.Count > 0 ? list : ["None"];
    }

    private static string FormatDisposalDestination(DisposalDestination destination) => destination switch
    {
        DisposalDestination.Composting => "Composting",
        DisposalDestination.FoodBankDonation => "FoodBankDonation",
        DisposalDestination.DiscountRedirection => "DiscountRedirection",
        DisposalDestination.StoreDisposalNoReturn => "StoreDisposalNoReturn",
        _ => "Landfill"
    };

    private static DisposalDestination ParseDisposalDestination(string value) =>
        value.Trim().ToUpperInvariant() switch
        {
            "COMPOSTING" => DisposalDestination.Composting,
            "FOODBANKDONATION" or "FOOD_BANK_DONATION" or "DONATION" => DisposalDestination.FoodBankDonation,
            "DISCOUNTREDIRECTION" or "REDIRECT_DISCOUNT" => DisposalDestination.DiscountRedirection,
            "STOREDISPOSALNORETURN" or "STORE_DISPOSAL_NO_RETURN" => DisposalDestination.StoreDisposalNoReturn,
            _ => DisposalDestination.Landfill
        };

    private static EmissionFactorEntity ResolveEmissionFactorEntity(string? ncm, IReadOnlyList<EmissionFactorEntity> factors)
    {
        var clean = new string((ncm ?? string.Empty).Where(char.IsAsciiDigit).ToArray());

        return factors.FirstOrDefault(f => f.NcmPrefix == clean)
            ?? (clean.Length >= 4 ? factors.FirstOrDefault(f => f.NcmPrefix == clean[..4]) : null)
            ?? (clean.Length >= 2 ? factors.FirstOrDefault(f => f.NcmPrefix == clean[..2]) : null)
            ?? factors.FirstOrDefault(f => f.NcmPrefix == "DEFAULT")
            ?? new EmissionFactorEntity
            {
                NcmPrefix = "DEFAULT",
                CategoryName = "Hortifrúti Geral",
                ProductionCo2ePerKg = 1.40m,
                RequiresRefrigeration = true,
                LandfillCo2ePerKg = 0.68m,
                CompostingCo2ePerKg = 0.09m,
                AverageWeightPerBoxKg = 15m,
                SourceReference = "FAO / IPCC Default"
            };
    }

    private static (decimal VidaUtilBaseHoras, decimal TempReferenciaC) GetShelfLifeProfileByNcm(string? ncm)
    {
        var clean = new string((ncm ?? string.Empty).Where(char.IsAsciiDigit).ToArray());
        if (clean.StartsWith("0810", StringComparison.Ordinal)) return (18m, 4m);  // Morango / Berries
        if (clean.StartsWith("0705", StringComparison.Ordinal)) return (16m, 4m);  // Folhosas
        if (clean.StartsWith("0702", StringComparison.Ordinal)) return (36m, 10m); // Tomate
        if (clean.StartsWith("0201", StringComparison.Ordinal)) return (24m, 2m);  // Carne Bovina Resfriada
        if (clean.StartsWith("0406", StringComparison.Ordinal)) return (30m, 4m);  // Laticínios
        return (24m, 4m);
    }

    private static IsochronePolygonDto BuildIsochronePolygon(
        double lat,
        double lon,
        decimal alcanceKm,
        int minutosRestantes,
        decimal velocidadeMediaKmh)
    {
        decimal raioMedioKm = Math.Max(1.5m, alcanceKm);
        const int numVertices = 24;
        var vertices = new List<double[]>(numVertices);

        int seed = Math.Abs((int)Math.Round(lat * 1000 + lon * 1000));
        double cosLat = Math.Cos(lat * Math.PI / 180.0);
        if (Math.Abs(cosLat) < 0.01) cosLat = 0.01;

        for (int i = 0; i < numVertices; i++)
        {
            double angle = (2.0 * Math.PI * i) / numVertices;
            double deformation = 1.0 + 0.18 * Math.Cos(2.0 * angle + (seed % 7)) + 0.09 * Math.Sin(3.0 * angle);
            double distKm = (double)raioMedioKm * deformation;

            double dLat = distKm / 111.32;
            double dLon = distKm / (111.32 * cosLat);

            vertices.Add(
            [
                Math.Round(lat + dLat * Math.Sin(angle), 5),
                Math.Round(lon + dLon * Math.Cos(angle), 5)
            ]);
        }

        return new IsochronePolygonDto(
            Centro: [lat, lon],
            Minutos: Math.Max(0, minutosRestantes),
            VelocidadeMediaKmh: velocidadeMediaKmh,
            AlcanceKm: alcanceKm,
            RaioMedioKm: raioMedioKm,
            Poligono: vertices,
            Rotulo: $"Isócrona Q10=2 ({Math.Max(0, minutosRestantes)} min • {velocidadeMediaKmh} km/h • raio {alcanceKm:N1} km)"
        );
    }

    private static decimal CalculateRoadDistanceKm(double lat1, double lon1, double lat2, double lon2)
    {
        const double R = 6371.0;
        double dLat = (lat2 - lat1) * Math.PI / 180.0;
        double dLon = (lon2 - lon1) * Math.PI / 180.0;
        double a = Math.Sin(dLat / 2.0) * Math.Sin(dLat / 2.0) +
                   Math.Cos(lat1 * Math.PI / 180.0) * Math.Cos(lat2 * Math.PI / 180.0) *
                   Math.Sin(dLon / 2.0) * Math.Sin(dLon / 2.0);
        double linearKm = R * 2.0 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1.0 - a));
        return Math.Round((decimal)(linearKm * 1.28), 1);
    }

    private static string? FirstValidIbge(params string?[] candidates)
    {
        foreach (var cand in candidates)
        {
            if (string.IsNullOrWhiteSpace(cand)) continue;
            var digits = OnlyDigits(cand);
            if (digits.Length == 7)
                return digits;
        }
        return null;
    }

    /// <summary>
    /// Resolve coordenadas geográficas reais da loja ou CD a partir do código IBGE municipal (catálogo de 5.570 municípios)
    /// e refina por sub-região de CEP dos Correios nas capitais/metrópoles (ex.: Rio de Janeiro e São Paulo),
    /// posicionando lojas da Zona Sul, Barra, Tijuca, Zona Norte, Zona Oeste, Niterói etc. em seus respectivos bairros!
    /// </summary>
    private static (double Lat, double Lon) ResolveCoordinatesWithCepRefinement(
        string? ibgeCode,
        string? cep,
        double? fallbackLat = null,
        double? fallbackLon = null)
    {
        var cepDigits = OnlyDigits(cep);
        if (cepDigits.Length == 8 && int.TryParse(cepDigits[..5], NumberStyles.None, CultureInfo.InvariantCulture, out var cep5))
        {
            var cleanIbge = OnlyDigits(ibgeCode);
            // Refinamento intraurbano por faixa postal oficial dos Correios — Rio de Janeiro (3304557)
            if (cleanIbge == "3304557" || (string.IsNullOrEmpty(cleanIbge) && cep5 is >= 20000 and <= 23799))
            {
                if (cep5 is >= 20000 and <= 20299) return (-22.9068, -43.1829); // Centro / Lapa / Santa Teresa / Cidade Nova
                if (cep5 is >= 20300 and <= 20599) return (-22.9248, -43.2325); // Tijuca / Maracanã / Vila Isabel / Grajaú
                if (cep5 is >= 20700 and <= 20999) return (-22.8935, -43.2795); // Méier / Engenho de Dentro / São Cristóvão / Cachambi
                if (cep5 is >= 21000 and <= 21499) return (-22.8435, -43.2845); // Bonsucesso / Ramos / Penha / Olaria
                if (cep5 is >= 21500 and <= 21699) return (-22.8285, -43.3410); // Madureira / Irajá / Rocha Miranda / Pavuna
                if (cep5 is >= 21700 and <= 21899) return (-22.8755, -43.4650); // Realengo / Padre Miguel / Bangu
                if (cep5 is >= 21900 and <= 21999) return (-22.8085, -43.2050); // Ilha do Governador
                if (cep5 is >= 22000 and <= 22299) return (-22.9565, -43.1835); // Copacabana / Leme / Botafogo / Flamengo / Laranjeiras
                if (cep5 is >= 22400 and <= 22599) return (-22.9815, -43.2135); // Ipanema / Leblon / Lagoa / Gávea / Jardim Botânico
                if (cep5 is >= 22600 and <= 22699) return (-23.0005, -43.3520); // Barra da Tijuca / São Conrado / Joá
                if (cep5 is >= 22700 and <= 22789) return (-22.9385, -43.3620); // Jacarepaguá / Freguesia / Taquara / Pechincha
                if (cep5 is >= 22790 and <= 22799) return (-23.0185, -43.4620); // Recreio dos Bandeirantes / Vargem Grande
                if (cep5 is >= 23000 and <= 23099) return (-22.9028, -43.5592); // Campo Grande
                if (cep5 is >= 23500 and <= 23599) return (-22.9180, -43.6845); // Santa Cruz / Sepetiba
            }
            // Niterói (3303302)
            else if (cleanIbge == "3303302" || (string.IsNullOrEmpty(cleanIbge) && cep5 is >= 24000 and <= 24399))
            {
                if (cep5 is >= 24000 and <= 24079) return (-22.8905, -43.1235); // Centro
                if (cep5 is >= 24200 and <= 24249) return (-22.9045, -43.1065); // Icaraí / Santa Rosa
                if (cep5 is >= 24300 and <= 24359) return (-22.9410, -43.0480); // Região Oceânica / Itaipu / Piratininga
            }
            // São Paulo Capital (3550308)
            else if (cleanIbge == "3550308" || (string.IsNullOrEmpty(cleanIbge) && cep5 is >= 1000 and <= 5999))
            {
                if (cep5 is >= 1000 and <= 1599) return (-23.5505, -46.6333); // Centro / Bela Vista / Consolação
                if (cep5 is >= 2000 and <= 2999) return (-23.4950, -46.6250); // Zona Norte / Santana
                if (cep5 is >= 3000 and <= 3999) return (-23.5450, -46.5600); // Zona Leste / Mooca / Tatuapé
                if (cep5 is >= 4000 and <= 4999) return (-23.6200, -46.6550); // Zona Sul / Vila Mariana / Santo Amaro
                if (cep5 is >= 5000 and <= 5899) return (-23.5364, -46.7260); // Zona Oeste / Pinheiros / Lapa / Vila Leopoldina
            }
        }

        if (IbgeMunicipalityCatalog.TryGetByCode(ibgeCode, out var mun))
        {
            return (mun.Latitude, mun.Longitude);
        }

        if (fallbackLat.HasValue && fallbackLon.HasValue && (Math.Abs(fallbackLat.Value) > 0.01 || Math.Abs(fallbackLon.Value) > 0.01))
        {
            return (fallbackLat.Value, fallbackLon.Value);
        }

        return (-23.5329, -46.7361);
    }

    private static string ResolveMunicipalityName(string? ibge)
    {
        if (IbgeMunicipalityCatalog.TryGetByCode(ibge, out var info))
            return info.Nome.ToUpperInvariant();

        return ibge ?? string.Empty;
    }

    private static string DeriveClientCode(string? cnpj, string? nome) => OnlyDigits(cnpj) switch
    {
        "61412890000148" => "CLI-00104",
        "19283746000115" => "CLI-00219",
        "08712904000192" => "CLI-00385",
        "33891204000155" => "CLI-00412",
        "24719820000161" => "CLI-00509",
        { Length: >= 8 } d => $"CLI-{d[..5]}",
        _ => "CLI-00100"
    };

    private static string InferLossReasonCategory(IReadOnlyList<Nfe55ResponseDto> returns)
    {
        var combined = string.Join(' ', returns.Select(r => r.InfCpl)).ToUpperInvariant();
        if (combined.Contains("TEMP") || combined.Contains("FRIO") || combined.Contains("11."))
            return "COLD_CHAIN_BREAK";
        if (combined.Contains("AMASS") || combined.Contains("AVARIA"))
            return "PHYSICAL_DAMAGE";
        return "DOCK_DELAY";
    }

    private static string InferLossReasonSummary(Nfe55ResponseDto parent, IReadOnlyList<Nfe55ResponseDto> returns)
    {
        var firstInf = returns.FirstOrDefault()?.InfCpl;
        return !string.IsNullOrWhiteSpace(firstInf)
            ? firstInf
            : $"Auditoria consolidada da NF-e #{parent.NNF} com {returns.Count} devolução(ões) vinculada(s).";
    }

    private static string BuildSynthesizedXmlFromDto(Nfe55ResponseDto nfe, string refKey)
    {
        var detBlocks = string.Join(
            Environment.NewLine,
            nfe.Itens
                .OrderBy(i => i.NItem)
                .Select((item, idx) =>
                {
                    var dfeRefXml = !string.IsNullOrWhiteSpace(item.RefNfeKey) || item.RefNfeItem is > 0
                        ? $"""

                            <DFeReferenciado>
                              <chaveAcesso>{item.RefNfeKey ?? refKey}</chaveAcesso>
                              {(item.RefNfeItem is > 0 ? $"<nItem>{item.RefNfeItem.Value}</nItem>" : string.Empty)}
                            </DFeReferenciado>
                        """
                        : string.Empty;

                    return $"""
                          <det nItem="{(item.NItem > 0 ? item.NItem : idx + 1)}">
                            <prod>
                              <cProd>{item.CProd}</cProd>
                              <xProd>{item.XProd}</xProd>
                              <NCM>{item.Ncm}</NCM>
                              <CFOP>{item.Cfop}</CFOP>
                              <uCom>{item.UCom}</uCom>
                              <qCom>{item.QCom.ToString("F2", CultureInfo.InvariantCulture)}</qCom>
                              <vProd>{item.VProd.ToString("F2", CultureInfo.InvariantCulture)}</vProd>
                            </prod>{dfeRefXml}
                          </det>
                    """;
                }));

        var totalVProd = nfe.Itens.Sum(i => i.VProd).ToString("F2", CultureInfo.InvariantCulture);

        return $"""
            <nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">
              <NFe>
                <infNFe Id="NFe{nfe.AccessKey}" versao="4.00">
                  <ide>
                    <mod>55</mod>
                    <nNF>{nfe.NNF}</nNF>
                    <dhEmi>{nfe.DhEmi:O}</dhEmi>
                    <finNFe>{nfe.FinNFe}</finNFe>
                    <NFref><refNFe>{refKey}</refNFe></NFref>
                  </ide>
                  <emit><CNPJ>{nfe.Emit.CnpjCpf}</CNPJ><xNome>{nfe.Emit.XNome}</xNome><enderEmit><UF>{nfe.Emit.Uf}</UF></enderEmit></emit>
                  <dest><CNPJ>{nfe.Dest?.CnpjCpf}</CNPJ><xNome>{nfe.Dest?.XNome}</xNome><enderDest><UF>{nfe.Dest?.Uf}</UF></enderDest></dest>
            {detBlocks}
                  <total><ICMSTot><vProd>{totalVProd}</vProd></ICMSTot></total>
                  <infAdic><infCpl>{nfe.InfCpl}</infCpl></infAdic>
                </infNFe>
              </NFe>
            </nfeProc>
            """;
    }

    private static string OnlyDigits(string? value) =>
        string.IsNullOrWhiteSpace(value)
            ? string.Empty
            : new string(value.Where(char.IsAsciiDigit).ToArray());
}

