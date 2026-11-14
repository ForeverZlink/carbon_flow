namespace CarbonEngine.Core;

public abstract record ParsedFiscalDocument(
    TypeDocumentBR DocumentType,
    string AccessKey,
    DateTimeOffset IssuedAt,
    string IssuerCnpj
);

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
    decimal vProd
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
    int cStat
) : ParsedFiscalDocument(TypeDocumentBR.NFE55, AccessKey, dhEmi, emit.CnpjCpf ?? string.Empty);

// Retorno específico do CT-e (modelo 57)
public record ParsedCte57(
    string AccessKey,
    DateTimeOffset dhEmi,
    string emitCNPJ,
    string cMunIni,
    string UfIni,
    string cMunFim,
    string UfFim,
    decimal qCargaKg,
    decimal vTPrest,
    int modal,
    IReadOnlyList<string> ChavesNFe
) : ParsedFiscalDocument(TypeDocumentBR.CTE57, AccessKey, dhEmi, emitCNPJ);