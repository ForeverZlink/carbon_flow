using CarbonEngine.Core;
using CarbonEngine.Core.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CarbonEngine.Infrastructure.Entities;

// Entidade base (Tabela Pai ou TPT - Table Per Type)
public enum CarbonCalculationStatus
{
    Pending = 0,
    Processing = 1,
    Completed = 2,
    Failed = 3
}

public enum ProcessingStatus
{
    Pending = 0,
    Processing = 1,
    Completed = 2,
    Failed = 3
}

public abstract class FiscalDocumentEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public int DocumentModel { get; set; }
    public TypeDocumentBR DocumentType { get; set; }
    public string AccessKey { get; set; } = string.Empty;
    public DateTimeOffset IssuedAt { get; set; }
    public string IssuerCnpj { get; set; } = string.Empty;
    public FiscalParseStatus Status { get; set; }
    public string? ProcessingMessage { get; set; }
    public string? ErrorMessage { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    // Controle de histórico / versionamento
    public bool IsDeactivated { get; set; } = false;
    public DateTimeOffset? DeactivatedAt { get; set; }
    public CarbonCalculationStatus CalculationStatus { get; set; } = CarbonCalculationStatus.Pending;
    public ProcessingStatus ProcessingStatus { get; set; } = ProcessingStatus.Pending;
    public DateTimeOffset? CalculatedAt { get; set; }
    public string? CalculationEngineVersion { get; set; } // ex: "v1.0.0"
    public string? CalculationError { get; set; }
}

public class FailedFiscalDocumentEntity : FiscalDocumentEntity
{
}

public class NfeActorOwned
{
    public string? CnpjCpf { get; set; }
    public string? XNome { get; set; }
    public string? CMun { get; set; }
    public string? XMun { get; set; }
    public string? UF { get; set; }
    public string? CEP { get; set; }
    public string? XPais { get; set; }
}

public class Nfe55Entity : FiscalDocumentEntity
{
    public string NatOp { get; set; } = string.Empty;
    public long NNF { get; set; }
    public DateTimeOffset DhEmi { get; set; }
    public DateTimeOffset? DhSaiEnt { get; set; }

    public NfeActorOwned Emit { get; set; } = new();
    public NfeActorOwned? Dest { get; set; }

    public int ModFrete { get; set; }
    public int FinNFe { get; set; }
    public string InfCpl { get; set; } = string.Empty;
    public string InfAdFisco { get; set; } = string.Empty;
    public int CStat { get; set; }

    // Mapeado nativamente para text[] no PostgreSQL
    public List<string> ChavesNFeReferenciadas { get; set; } = [];

    // Navegações 1:N
    public ICollection<NfeVolEntity> Volumes { get; set; } = [];
    public ICollection<NfeItemEntity> Itens { get; set; } = [];
}

public class NfeVolEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid Nfe55Id { get; set; }
    public Nfe55Entity Nfe55 { get; set; } = null!;

    public int? QVol { get; set; }
    public string? Esp { get; set; }
    public decimal? PesoL { get; set; }
    public decimal? PesoB { get; set; }
}

public class NfeItemEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid Nfe55Id { get; set; }
    public Nfe55Entity Nfe55 { get; set; } = null!;

    public int NItem { get; set; } // Número do item (<det nItem="...">)
    public string CProd { get; set; } = string.Empty;
    public string NCM { get; set; } = string.Empty;
    public string XProd { get; set; } = string.Empty;
    public int CFOP { get; set; }
    public string UCom { get; set; } = string.Empty;
    public decimal QCom { get; set; }
    public decimal VProd { get; set; }
    public decimal VDesc { get; set; }
    public decimal VFrete { get; set; }
    public decimal VSeg { get; set; }
    public decimal VOutro { get; set; }
    public decimal VIpi { get; set; }
    public decimal VIcmsSt { get; set; }
    public string CEAN { get; set; } = string.Empty;
    public string? RefNfeKey { get; set; }
    public int? RefNfeItem { get; set; }

}

public class Cte57Entity : FiscalDocumentEntity
{
    public DateTimeOffset DhEmi { get; set; }
    public int TpCTe { get; set; }
    public int TpServ { get; set; }
    public int? Toma { get; set; }

    public string EmitDoc { get; set; } = string.Empty;
    public string RemDoc { get; set; } = string.Empty;
    public string DestDoc { get; set; } = string.Empty;

    public string CMunIni { get; set; } = string.Empty;
    public string UfIni { get; set; } = string.Empty;
    public string CMunFim { get; set; } = string.Empty;
    public string UfFim { get; set; } = string.Empty;

    public string ProPred { get; set; } = string.Empty;
    public decimal VCarga { get; set; }
    public decimal QCargaKg { get; set; }
    public decimal VTPrest { get; set; }
    public int Modal { get; set; }

    // Mapeado nativamente para text[] no PostgreSQL
    public List<string> ChavesNFe { get; set; } = [];
}

public class AuditEntity
{
    public ProcessingStatus ProcessingStatus { get; set; } = ProcessingStatus.Pending;
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid IdGuidBlockAudit { get; set; }
    public bool Active { get; set; } = true;
    public string AccessKey { get; set; } = string.Empty;
    public int DocumentModel { get; set; }
    public TypeDocumentBR DocumentType { get; set; }
    public DateTime DateInserted { get; set; } = DateTime.UtcNow;
    public DateTime? DateUpdated { get; set; }
    public DateTime? DeactivatedAt { get; set; }
    public List<string> FiscalObjectRefKeys { get; set; } = [];

    // Rota e Totais Físicos/Financeiros Consolidados
    public string? OriginMunCode { get; set; }
    public string? DestinationMunCode { get; set; }
    public decimal RouteDistanceKm { get; set; }
    public decimal TotalReturnedWeightKg { get; set; }
    public decimal TotalFinancialLossBrl { get; set; }

    // Emissões Consolidadas de Escopo 3 (kg CO2e)
    public decimal TotalEmbeddedFoodCo2eKg { get; set; }
    public decimal TotalDeadFreightCo2eKg { get; set; }
    public decimal TotalDisposalCo2eKg { get; set; }
    public decimal TotalCo2eKg { get; set; }

    // Classificação da Causa Raiz (extraída do InfCpl via IA ou regra)
    public string? LossReasonCategory { get; set; }
    public string? LossReasonSummary { get; set; }

    // Navegação 1:N para os itens cruzados da auditoria
    public ICollection<AuditItemEntity> Items { get; set; } = [];
}

public class AuditItemEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();

    // Vínculos
    public Guid AuditId { get; set; }
    public AuditEntity Audit { get; set; } = null!;

    public Guid? OriginalSaleItemId { get; set; }
    public NfeItemEntity? OriginalSaleItem { get; set; }

    public Guid ReturnItemId { get; set; }
    public NfeItemEntity ReturnItem { get; set; } = null!;

    // Identificação Fiscal e Produto
    public string Ncm { get; set; } = string.Empty;
    public string? Ean { get; set; }
    public string? CFOP { get; set; }
    public string ProductDescription { get; set; } = string.Empty;
    public string EmissionCategoryName { get; set; } = string.Empty;
    public bool RequiresRefrigeration { get; set; }

    // Comparativo Físico (Quantidades e Pesos normalizados)
    public decimal SoldQuantity { get; set; }
    public string SoldUnit { get; set; } = string.Empty;
    public decimal ReturnedQuantity { get; set; }
    public string ReturnedUnit { get; set; } = string.Empty;

    public decimal SoldWeightKg { get; set; }
    public decimal ReturnedWeightKg { get; set; }
    public decimal PhysicalLossPercent { get; set; }

    // Comparativo Financeiro (calculado a partir de VProd / QCom)
    public decimal SoldUnitPrice { get; set; }
    public decimal ReturnedUnitPrice { get; set; }
    public decimal UnitPriceDifference { get; set; }
    public decimal SoldTotalValue { get; set; }
    public decimal ReturnedTotalValue { get; set; }

    // Diagnóstico da Auditoria
    public ItemMatchStrategy MatchStrategy { get; set; } = ItemMatchStrategy.Unmatched;
    public AuditDiscrepancyFlags DiscrepancyFlags { get; set; } = AuditDiscrepancyFlags.None;

    // Impacto Ambiental: TotalCo2eKg operacional soma apenas Frete + Descarte (sem dupla contagem com Cat. 1 Produção Embutida)
    public decimal EmbeddedFoodCo2eKg { get; set; }
    public decimal DeadFreightCo2eKg { get; set; }
    public decimal DisposalCo2eKg { get; set; }
    public decimal TotalCo2eKg => DeadFreightCo2eKg + DisposalCo2eKg;

    public DisposalDestination DisposalDestination { get; set; } = DisposalDestination.Landfill;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class EmissionFactorEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string NcmPrefix { get; set; } = string.Empty; // "0702", "0803", "07", "DEFAULT"
    public string CategoryName { get; set; } = string.Empty;

    public decimal ProductionCo2ePerKg { get; set; }
    public bool RequiresRefrigeration { get; set; }
    public decimal LandfillCo2ePerKg { get; set; }
    public decimal CompostingCo2ePerKg { get; set; }
    public decimal? AverageWeightPerBoxKg { get; set; }

    public string SourceReference { get; set; } = string.Empty;
}

public class TransportEmissionFactorEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = string.Empty; // ex: "DRY_TRUCK", "REFRIGERATED_TRUCK"
    public string Description { get; set; } = string.Empty;
    public decimal Co2ePerTonKm { get; set; }
    public string SourceReference { get; set; } = string.Empty;
    public bool Active { get; set; } = true;
}

public class AuditStopWordEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Word { get; set; } = string.Empty;
    public bool Active { get; set; } = true;
}

public class RouteDistanceCacheEntity
{
    public string OriginCep { get; set; } = string.Empty;
    public string OriginIbgeCode { get; set; } = string.Empty;
    public string DestinationCep { get; set; } = string.Empty;
    public string DestinationIbgeCode { get; set; } = string.Empty;

    public double OriginLat { get; set; }
    public double OriginLon { get; set; }
    public double DestinationLat { get; set; }
    public double DestinationLon { get; set; }

    public decimal DistanceKm { get; set; }
    public string Source { get; set; } = "OSRM";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class SecondaryReceiverEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Nome { get; set; } = string.Empty;
    public string Tipo { get; set; } = "ATACAREJO"; // ATACAREJO | COZINHA | BANCO_ALIMENTOS | COMPOSTAGEM
    public double Lat { get; set; }
    public double Lng { get; set; }
    public string RegiaoDoca { get; set; } = string.Empty;
    public string? IbgeCode { get; set; }
    public string Endereco { get; set; } = string.Empty;
    public string? ContatoTelefone { get; set; }
    public decimal CapacidadeRecebimentoKg { get; set; } = 2000m;
    public bool Active { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class SystemSettingEntity
{
    public string Key { get; set; } = "DEFAULT";
    public decimal UrbanSpeedKmh { get; set; } = 38.0m;
    public string GwpVersion { get; set; } = "IPCC AR6 (GWP-100: CH4 = 27.9)";
    public string GwpFonte { get; set; } = "IPCC AR6 WG1 Table 7.15";
    public int ScoreCritica { get; set; } = 40;
    public int ScoreAlta { get; set; } = 20;
    public int ScoreMedia { get; set; } = 8;
    public int ScoreBaixa { get; set; } = 3;
    public decimal DiscountRecoveryPct { get; set; } = 72m;
    public decimal CompostingCh4AbatementPct { get; set; } = 85m;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class DockCheckinEntity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AuditId { get; set; }
    public Guid BlockAuditId { get; set; }
    public string? ReturnNfeAccessKey { get; set; }
    public string PhysicalStatus { get; set; } = "ARRIVED_AT_DOCK"; // ARRIVED_AT_DOCK | RETAINED_AT_CLIENT | NO_PHYSICAL_ENTRY | DISPOSED_AT_STORE
    public decimal ScaleWeightKg { get; set; }
    public decimal MeasuredTempC { get; set; }
    public string SanitaryCondition { get; set; } = "HUMAN_CONSUMPTION"; // HUMAN_CONSUMPTION | INDUSTRIAL_PROCESSING | CONDEMNED
    public string? VehiclePlate { get; set; }
    public string? RomaneioNumber { get; set; }
    public string InspectorName { get; set; } = "Conferência Portaria/Doca";
    public string? Notes { get; set; }
    public DateTimeOffset CheckedInAtUtc { get; set; } = DateTimeOffset.UtcNow;
}