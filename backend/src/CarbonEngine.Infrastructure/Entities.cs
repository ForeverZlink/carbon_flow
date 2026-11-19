using CarbonEngine.Core;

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

// Registro de falhas no parse (opcional, mas ótimo para auditoria/reprocessamento)
public class FailedFiscalDocumentEntity : FiscalDocumentEntity
{
}

// Value Object para Emitente e Destinatário (vira colunas na tabela nfe_55)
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

    public string CProd { get; set; } = string.Empty;
    public string NCM { get; set; } = string.Empty;
    public string XProd { get; set; } = string.Empty;
    public int CFOP { get; set; }
    public string UCom { get; set; } = string.Empty;
    public decimal QCom { get; set; }
    public decimal VProd { get; set; }
    public string CEAN {  get; set; } = string.Empty;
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
}
