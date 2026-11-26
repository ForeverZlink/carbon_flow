namespace CarbonEngine.Api.Application.DTOs;

// ============================================================================
// GRUPO A — Dashboard & KPIs de Triplo Impacto
// ============================================================================

public sealed record DashboardKpisResponse(
    decimal PrejuizoTotalBRL,
    decimal ValorDevolvidoSemLastroBrl,
    int DevolucoesSemLastroCount,
    decimal ToneladasAlimentoPerdido,
    decimal TaxaDevolucaoMediaPct,
    decimal EmissaoIncorridaEvitavelTon,
    decimal[] EmissaoIncorridaRangeTon,
    decimal EmissaoEmbutidaDesperdicadaTon,
    decimal[] EmissaoEmbutidaRangeTon,
    decimal EconomiaProjetadaTon,
    decimal EconomiaFreteBRL,
    int TotalNfeCount,
    int TotalCteCount
);

// ============================================================================
// GRUPO B — Cadeia Documental (Quadro Interativo) & Auditoria de Integridade
// ============================================================================

public sealed record FiscalLineageBlockDto(
    Guid IdGuidBlockAudit,
    string TituloBloco,
    RouteDistanceCacheDto RouteCache,
    Nfe55ResponseDto ParentSaleNfe,
    IReadOnlyList<Nfe55ResponseDto> ReturnNfes,
    IReadOnlyList<Cte57ResponseDto> FreightCtes,
    AuditDocumentDto AuditDocument
);

public sealed record RouteDistanceCacheDto(
    string OriginCep,
    string OriginIbgeCode,
    string DestinationCep,
    string DestinationIbgeCode,
    double OriginLat,
    double OriginLon,
    double DestinationLat,
    double DestinationLon,
    decimal DistanceKm,
    string Source,
    DateTime CreatedAt
);

public sealed record NfeActorDto(
    string? CnpjCpf,
    string? XNome,
    string? CMun,
    string? XMun,
    string? Uf,
    string? Cep,
    string? XPais = "BRASIL"
);

public sealed record NfeVolDto(
    Guid Id,
    int? QVol,
    string? Esp,
    decimal? PesoL,
    decimal? PesoB
);

public sealed record NfeItemDto(
    Guid Id,
    int NItem,
    string CProd,
    string Ncm,
    string XProd,
    int Cfop,
    string UCom,
    decimal QCom,
    decimal VProd,
    string? CEAN,
    string? RefNfeKey = null,
    int? RefNfeItem = null
);

/// <summary>
/// DTO seguro de NF-e 55 — jamais expõe IsDeactivated, DeactivatedAt, ErrorMessage bruta ou CalculationError.
/// </summary>
public sealed record Nfe55ResponseDto(
    Guid Id,
    int DocumentModel,
    string DocumentType,
    string AccessKey,
    long NNF,
    string NatOp,
    DateTimeOffset DhEmi,
    int FinNFe,
    int CStat,
    string InfCpl,
    string CalculationStatus,
    string ProcessingStatus,
    string? CalculationEngineVersion,
    NfeActorDto Emit,
    NfeActorDto? Dest,
    IReadOnlyList<string> ChavesNFeReferenciadas,
    IReadOnlyList<NfeVolDto> Volumes,
    IReadOnlyList<NfeItemDto> Itens,
    int ModFrete = 0
);

/// <summary>
/// DTO seguro de CT-e 57 — jamais expõe campos internos de desativação ou erro.
/// </summary>
public sealed record Cte57ResponseDto(
    Guid Id,
    int DocumentModel,
    string DocumentType,
    string AccessKey,
    long NCT,
    DateTimeOffset DhEmi,
    string CMunIni,
    string XMunIni,
    string UfIni,
    string CMunFim,
    string XMunFim,
    string UfFim,
    decimal QCargaKg,
    decimal VCarga,
    decimal VTPrest,
    string TransportFactorCode,
    IReadOnlyList<string> ChavesNFe
);

public sealed record AuditDocumentDto(
    Guid Id,
    Guid IdGuidBlockAudit,
    string ProcessingStatus,
    string AccessKey,
    string? OriginMunCode,
    string? DestinationMunCode,
    decimal RouteDistanceKm,
    decimal TotalReturnedWeightKg,
    decimal TotalFinancialLossBrl,
    decimal TotalEmbeddedFoodCo2eKg,
    decimal TotalDeadFreightCo2eKg,
    decimal TotalDisposalCo2eKg,
    decimal TotalCo2eKg,
    string LossReasonCategory,
    string LossReasonSummary,
    int IntegrityScore,
    decimal UnbackedReturnValueBrl,
    IReadOnlyList<AuditItemDto> Items,
    string TransportScopeLabel = "Escopo 3 • Cat. 4 (Frete Contratado)",
    string DisposalScopeLabel = "Escopo 3 • Cat. 5 (Resíduos no CD)",
    DockCheckinDto? LatestDockCheckin = null
);

public sealed record DockCheckinRequest(
    string PhysicalStatus,
    decimal ScaleWeightKg,
    decimal MeasuredTempC,
    string SanitaryCondition,
    string? ReturnNfeAccessKey = null,
    string? VehiclePlate = null,
    string? RomaneioNumber = null,
    string? InspectorName = null,
    string? Notes = null
);

public sealed record DockCheckinDto(
    Guid Id,
    Guid AuditId,
    Guid BlockAuditId,
    string? ReturnNfeAccessKey,
    string PhysicalStatus,
    decimal ScaleWeightKg,
    decimal MeasuredTempC,
    string SanitaryCondition,
    string? VehiclePlate,
    string? RomaneioNumber,
    string InspectorName,
    string? Notes,
    DateTimeOffset CheckedInAtUtc
);

public sealed record DockCheckinResponse(
    DockCheckinDto Checkin,
    FiscalLineageBlockDto UpdatedBlock,
    ShelfLifeClockDto ShelfLifeClock
);

public sealed record AuditItemDto(
    Guid Id,
    Guid AuditId,
    Guid? OriginalSaleItemId,
    Guid ReturnItemId,
    long ReturnNfeNumber,
    string Ncm,
    string? Cfop,
    string ProductDescription,
    string EmissionCategoryName,
    bool RequiresRefrigeration,
    decimal SoldQuantity,
    string SoldUnit,
    decimal ReturnedQuantity,
    string ReturnedUnit,
    decimal SoldWeightKg,
    decimal ReturnedWeightKg,
    decimal PhysicalLossPercent,
    decimal SoldUnitPrice,
    decimal ReturnedUnitPrice,
    decimal UnitPriceDifference,
    decimal SoldTotalValue,
    decimal ReturnedTotalValue,
    string MatchStrategy,
    IReadOnlyList<string> DiscrepancyFlags,
    decimal EmbeddedFoodCo2eKg,
    decimal DeadFreightCo2eKg,
    decimal DisposalCo2eKg,
    decimal TotalCo2eKg,
    string DisposalDestination,
    decimal? CumulativeReturnedQuantity = null,
    decimal? CumulativeReturnedWeightKg = null,
    IReadOnlyList<long>? SiblingReturnNfeNumbers = null
);

// --- Matriz de Devoluções (Regras R01 a R12) ---

public sealed record ReturnAuditFilterQuery(
    string? Severidade = null,
    string? Regra = null,
    string? ClienteCod = null,
    decimal? ValorMin = null,
    decimal? ValorMax = null,
    string? Busca = null,
    int Page = 1,
    int PageSize = 20
);

public sealed record ReturnAuditFailureDto(
    string Regra,
    string Severidade,
    string Descricao,
    string Xpath,
    string Encontrado,
    string Esperado
);

/// <summary>
/// Linha paginada da matriz de devoluções: ChaveDevolucao e RefNFe vêm mascaradas por padrão (LGPD).
/// </summary>
public sealed record ReturnAuditRowDto(
    string Id,
    string NumeroNfe,
    string ChaveDevolucao,
    string RefNFe,
    string ClienteCod,
    string ClienteNome,
    string ClienteCnpj,
    string CidadeUf,
    string Cfop,
    string Ncm,
    string ItemCod,
    string ItemNome,
    decimal QtdDevolvidaKg,
    decimal QtdVendidaOriginalKg,
    decimal Valor,
    string DhEmi,
    string InfCpl,
    int Score,
    string Status,
    IReadOnlyList<ReturnAuditFailureDto> Falhas
);

/// <summary>
/// DTO de inspeção individual de documento/devolução (permite chave completa e XML sanitizado).
/// </summary>
public sealed record ReturnAuditInspectionDto(
    string Id,
    string NumeroNfe,
    string ChaveDevolucaoCompleta,
    string RefNFeCompleta,
    string XmlSanitizado,
    int Score,
    string Status,
    IReadOnlyList<ReturnAuditFailureDto> Falhas
);

public sealed record ReturnAuditSummaryDto(
    int TotalAuditadas,
    decimal ValorDevolvidoSemLastroBrl,
    int DevolucoesSemLastroCount,
    decimal PercentualComSuspeita,
    int ScoreMedio
);

public sealed record PaginatedReturnsMatrixResponse(
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages,
    ReturnAuditSummaryDto Resumo,
    IReadOnlyList<ReturnAuditRowDto> Items
);

public sealed record UpdateAuditItemDestinationRequest(
    string DisposalDestination,
    int UsabilityPercent = 85,
    string? TargetLocationId = null
);

// ============================================================================
// GRUPO C — Busca de NF-e de Saída e Registro de Recusa na Doca
// ============================================================================

public sealed record NfeSaidaItemDto(
    Guid Id,
    string CProd,
    string XProd,
    string Ncm,
    decimal QCom,
    decimal VProd,
    decimal QtdEnviadaKg,
    decimal ValorUnitBrl,
    decimal TempIdealC
);

public sealed record NfeSaidaByKeyResponse(
    Guid Id,
    string Chave,
    string Numero,
    string Serie,
    DateTimeOffset DhEmi,
    string ClienteCod,
    string ClienteNome,
    string ClienteCnpj,
    string CidadeUf,
    double DestinationLat,
    double DestinationLon,
    decimal DistanceKm,
    double DocaLat,
    double DocaLng,
    decimal DistanciaRotaKm,
    IReadOnlyList<NfeSaidaItemDto> Itens
);

public sealed record DockRefusalItemRequest(
    string CProd,
    decimal QtdKg
);

public sealed record CreateDockRefusalRequest(
    string NfSaidaChave,
    IReadOnlyList<DockRefusalItemRequest> Itens,
    string Motivo,
    decimal TempC,
    string? Observacao = null,
    decimal? HorasDecorridas = null
);

public sealed record IncidentEmissionsDto(
    decimal TransportCo2eKg,
    decimal ProductionCo2eKg,
    decimal LandfillMethaneCo2eKg
);

public sealed record RefusedLoadIncidentDto(
    string Id,
    string Source,
    string NfeNumber,
    string AccessKey,
    string ClientName,
    string ClientId,
    decimal RouteDistanceKm,
    string Ncm,
    string ProductName,
    decimal RefusedWeightKg,
    decimal LoadValueBrl,
    decimal DeadFreightBrl,
    string InfCplRaw,
    string AiClassification,
    int SuggestedUsabilityPercent,
    decimal TempC,
    decimal ElapsedHours,
    double DocaLat,
    double DocaLng,
    IncidentEmissionsDto Emissions,
    string Status
);

public sealed record DockRefusalCreatedResponse(
    Guid AuditId,
    Guid IdGuidBlockAudit,
    RefusedLoadIncidentDto Incident,
    ReachableReceiverDto ReceptorRecomendado,
    ShelfLifeClockDto RelogioVidaUtil,
    int DescontoSugeridoPct,
    int CaixasEstimadas
);

// ============================================================================
// GRUPO D — Mapa Geoespacial, Relógio de Vida Útil (Q10=2) e Isócrona
// ============================================================================

public sealed record ShelfLifeClockDto(
    decimal VidaUtilBaseHoras,
    decimal TempReferenciaC,
    decimal TempAtualC,
    decimal HorasDecorridas,
    decimal FatorQ10,
    decimal VidaUtilAjustadaHoras,
    decimal HorasRestantes,
    int MinutosRestantesTotal,
    decimal PercentualRestante,
    string Formatado,
    bool Critico,
    bool Alerta,
    bool Expirado
);

public sealed record IsochronePolygonDto(
    double[] Centro,
    int Minutos,
    decimal VelocidadeMediaKmh,
    decimal AlcanceKm,
    decimal RaioMedioKm,
    IReadOnlyList<double[]> Poligono,
    string Rotulo
);

public sealed record ReceiverDto(
    string Id,
    string Nome,
    string Tipo,
    double Lat,
    double Lng,
    string RegiaoDoca,
    string Endereco,
    decimal CapacidadeRecebimentoKg
);

public sealed record ReachableReceiverDto(
    string Id,
    string Nome,
    string Tipo,
    double Lat,
    double Lng,
    string RegiaoDoca,
    string Endereco,
    decimal CapacidadeRecebimentoKg,
    decimal DistanciaKm,
    int TempoEstimadoMinutos,
    bool DentroDaJanela
);

public sealed record IsochroneMapResponse(
    ShelfLifeClockDto VidaUtil,
    IsochronePolygonDto Isocrona,
    IReadOnlyList<ReachableReceiverDto> ReceptoresAlcancaveis,
    IReadOnlyList<ReceiverDto> TodosReceptores
);

// ============================================================================
// GRUPO E — Parâmetros Científicos e Fatores
// ============================================================================

public sealed record EmissionFactorDto(
    Guid Id,
    string NcmPrefix,
    string CategoryName,
    decimal ProductionCo2ePerKg,
    bool RequiresRefrigeration,
    decimal LandfillCo2ePerKg,
    decimal CompostingCo2ePerKg,
    decimal? AverageWeightPerBoxKg,
    string SourceReference
);

public sealed record TransportEmissionFactorDto(
    Guid Id,
    string Code,
    string Description,
    decimal Co2ePerTonKm,
    string SourceReference,
    bool Active
);

public sealed record AuditStopWordDto(
    Guid Id,
    string Word,
    bool Active
);

public sealed record SystemSettingsDto(
    decimal UrbanSpeedKmh,
    string GwpVersion,
    string GwpFonte,
    int ScoreCritica,
    int ScoreAlta,
    int ScoreMedia,
    int ScoreBaixa,
    decimal DiscountRecoveryPct,
    decimal CompostingCh4AbatementPct
);

public sealed record UpsertReceiverRequest(
    string Nome,
    string Tipo,
    double Lat,
    double Lng,
    string RegiaoDoca,
    string Endereco,
    decimal CapacidadeRecebimentoKg,
    string? IbgeCode = null,
    string? ContatoTelefone = null,
    bool Active = true
);

public sealed record SystemParametersResponse(
    IReadOnlyList<EmissionFactorDto> EmissionFactors,
    IReadOnlyList<TransportEmissionFactorDto> TransportEmissionFactors,
    IReadOnlyList<AuditStopWordDto> AuditStopWords,
    SystemSettingsDto? Settings = null
);

public sealed record UpdateEmissionFactorRequest(
    decimal ProductionCo2ePerKg,
    decimal LandfillCo2ePerKg,
    decimal CompostingCo2ePerKg,
    decimal? AverageWeightPerBoxKg,
    string SourceReference,
    string? CategoryName = null,
    bool? RequiresRefrigeration = null,
    string? NcmPrefix = null
);

public sealed record CreateEmissionFactorRequest(
    string NcmPrefix,
    string CategoryName,
    decimal ProductionCo2ePerKg,
    bool RequiresRefrigeration,
    decimal LandfillCo2ePerKg,
    decimal CompostingCo2ePerKg,
    decimal? AverageWeightPerBoxKg,
    string SourceReference
);

public sealed record UpsertTransportEmissionFactorRequest(
    string Code,
    string Description,
    decimal Co2ePerTonKm,
    string SourceReference,
    bool Active = true
);

public sealed record UpsertAuditStopWordRequest(
    string Word,
    bool Active = true
);

public sealed record ReprocessHistoryResponse(
    int TotalBlocosReprocessados,
    int TotalItensRecalculados,
    DateTimeOffset ExecutadoEmUtc,
    string Mensagem
);

// ============================================================================
// GRUPO F — Consulta Paginada de Documentos Fiscais Importados (NF-e 55 / CT-e 57)
// ============================================================================

public sealed record ImportedDocumentsFilterQuery(
    string? Busca,
    string? Tipo,
    Guid? BlocoId,
    DateOnly? DataInicio,
    DateOnly? DataFim,
    int Page = 1,
    int PageSize = 15
);

public sealed record ImportedDocumentRowDto(
    Guid Id,
    string AccessKey,
    int DocumentModel,
    string TipoDocumento, // NFE_SAIDA | NFE_DEVOLUCAO | CTE_57
    string Numero,
    string NatOp,
    string EmitenteNome,
    string EmitenteCnpj,
    string DestinatarioNome,
    string DestinatarioCnpj,
    string MunicipioUf,
    DateTimeOffset DhEmi,
    DateTimeOffset CreatedAt,
    decimal ValorTotalBrl,
    decimal PesoTotalKg,
    int QuantidadeItens,
    string ProcessingStatus,
    Guid? IdGuidBlockAudit,
    IReadOnlyList<string> ChavesReferenciadas,
    string InfCpl
);

public sealed record PaginatedImportedDocumentsResponse(
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages,
    int TotalSaidas,
    int TotalDevolucoes,
    int TotalCtes,
    IReadOnlyList<ImportedDocumentRowDto> Items
);

public sealed record ImportedDocumentDetailDto(
    ImportedDocumentRowDto Summary,
    IReadOnlyList<NfeItemDto> Itens,
    string XmlPreview
);

