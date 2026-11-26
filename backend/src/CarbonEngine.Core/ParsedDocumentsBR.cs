namespace CarbonEngine.Core;

public enum FiscalParseStatus
{
    Success = 1,
    EmptyPayload = 2,
    DeserializationError = 3,
    InvalidStructure = 4,
    IgnoredDocumentType = 5
}

public abstract record ParsedFiscalDocument(
    TypeDocumentBR DocumentType,
    string AccessKey,
    DateTimeOffset IssuedAt,
    string IssuerCnpj,
    int DocumentModel,
    FiscalParseStatus Status = FiscalParseStatus.Success,
    string? ProcessingMessage = null,
    string? ErrorMessage = null
)
{
    public bool IsSuccess => Status == FiscalParseStatus.Success;
}

/// <summary>
/// Retornado pelas engines quando o XML falha na leitura, desserialização ou validação estrutural.
/// </summary>
public sealed record FailedFiscalDocument(
    TypeDocumentBR DocumentType,
    FiscalParseStatus Status,
    string ProcessingMessage,
    string ErrorMessage,
    string AccessKey = "",
    int DocumentModel = 0
) : ParsedFiscalDocument(
    DocumentType,
    AccessKey,
    IssuedAt: default,
    IssuerCnpj: string.Empty,
    DocumentModel: DocumentModel > 0 ? DocumentModel : DocumentType switch
    {
        TypeDocumentBR.NFE55 => 55,
        TypeDocumentBR.CTE57 => 57,
        _ => 0
    },
    Status: Status,
    ProcessingMessage: ProcessingMessage,
    ErrorMessage: ErrorMessage);

public record NfeActorRaw(
    string? CnpjCpf,
    string? xNome,
    string? cMun,
    string? xMun,
    string? UF,
    string? CEP,
    string? xPais
);

public record NfeVolRaw(
    int? qVol,
    string? esp,
    decimal? pesoL,
    decimal? pesoB
);

public record NfeItemRaw(
    string cProd,
    string NCM,
    string xProd,
    int CFOP,
    string uCom,
    decimal qCom,
    decimal vProd,
    string? cEAN,
    int det,
    decimal vDesc = 0m,
    decimal vFrete = 0m,
    decimal vSeg = 0m,
    decimal vOutro = 0m,
    decimal vIpi = 0m,
    decimal vIcmsSt = 0m,
    string? refNfeKey = null,
    int? refNfeItem = null
);

// Retorno específico da NF-e (modelo 55)
public record ParsedNfe55(
    string AccessKey,
    string natOp,
    long nNF,
    DateTimeOffset dhEmi,
    DateTimeOffset? dhSaiEnt,
    NfeActorRaw emit,
    NfeActorRaw? dest,
    int modFrete,
    IReadOnlyList<NfeVolRaw> vol,
    IReadOnlyList<NfeItemRaw> prod,
    int finNFe,
    string infCpl,
    string infAdFisco,
    int cStat,
    IReadOnlyList<string> ChavesNFeReferenciadas,
    FiscalParseStatus Status = FiscalParseStatus.Success,
    string? ProcessingMessage = null,
    string? ErrorMessage = null,
    int DocumentModel = 55
) : ParsedFiscalDocument(
    TypeDocumentBR.NFE55,
    AccessKey,
    dhEmi,
    emit.CnpjCpf ?? string.Empty,
    DocumentModel,
    Status,
    ProcessingMessage,
    ErrorMessage);

// Retorno específico do CT-e (modelo 57)
public record ParsedCte57(
    string AccessKey,
    DateTimeOffset dhEmi,
    int tpCTe,
    int tpServ,
    int? Toma,
    string emitDoc,
    string remDoc,
    string destDoc,
    string cMunIni,
    string UfIni,
    string cMunFim,
    string UfFim,
    string proPred,
    decimal vCarga,
    decimal qCargaKg,
    decimal vTPrest,
    int modal,
    IReadOnlyList<string> ChavesNFe,
    FiscalParseStatus Status = FiscalParseStatus.Success,
    string? ProcessingMessage = null,
    string? ErrorMessage = null,
    int DocumentModel = 57
) : ParsedFiscalDocument(
    TypeDocumentBR.CTE57,
    AccessKey,
    dhEmi,
    emitDoc,
    DocumentModel,
    Status,
    ProcessingMessage,
    ErrorMessage);