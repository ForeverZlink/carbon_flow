

namespace CarbonEngine.Core.Domain;

public record FiscalXmlItem(
    Guid LoteId,
    string FileName,
    byte[] Content,
    int TotalNoLote);

public record IngestionProgress(
    Guid LoteId,
    int Processados,
    int Total,
    decimal Co2AcumuladoKg,
    string Status
);