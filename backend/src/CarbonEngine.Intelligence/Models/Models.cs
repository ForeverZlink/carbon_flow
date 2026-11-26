using CarbonEngine.Core.Enums;

namespace CarbonEngine.Intelligence.Models;

public record FiscalItemInput(
    Guid Id,
    string CProd,
    string Ncm,
    string Ean,
    string XProd,
    string UCom,
    decimal QCom,
    decimal VProd,
    decimal VDesc = 0m,
    decimal VFrete = 0m,
    decimal VSeg = 0m,
    decimal VOutro = 0m,
    decimal VIpi = 0m,
    decimal VIcmsSt = 0m,
    int NItem = 0,
    string? RefNfeKey = null,
    int? RefNfeItem = null,
    string? SaleAccessKey = null
)
{
    public decimal UnitPrice => QCom > 0 ? Math.Round(VProd / QCom, 4) : 0m;

    /// <summary>
    /// Valor líquido da linha considerando descontos comerciais, frete/seguro/despesas acessórias e IPI/ICMS-ST destacados.
    /// Evita falsos positivos na regra R06 quando a devolução embute ou destaca rateios proporcionais.
    /// </summary>
    public decimal NetLineTotal => Math.Max(0m, VProd - VDesc + VFrete + VSeg + VOutro + VIpi + VIcmsSt);

    public decimal NetUnitPrice => QCom > 0 ? Math.Round(NetLineTotal / QCom, 4) : 0m;
}

public record FiscalNoteInput(
    Guid Id,
    string AccessKey,
    decimal? TotalNetWeightKg, // Soma de Volumes.PesoL
    IReadOnlyList<FiscalItemInput> Items,
    string? EmitCnpj = null,
    string? DestCnpj = null
);

public record EmissionFactorInput(
    string NcmPrefix,
    string CategoryName,
    decimal ProductionCo2ePerKg,
    bool RequiresRefrigeration,
    decimal LandfillCo2ePerKg,
    decimal CompostingCo2ePerKg,
    decimal? AverageWeightPerBoxKg
);

public record AuditedItemOutput(
    Guid? OriginalSaleItemId,
    Guid ReturnItemId,
    string Ncm,
    string? Ean,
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
    ItemMatchStrategy MatchStrategy,
    AuditDiscrepancyFlags DiscrepancyFlags,
    decimal EmbeddedFoodCo2eKg,
    decimal DeadFreightCo2eKg,
    decimal DisposalCo2eKg
);
public record AuditAnalysisConfigInput(
    decimal DryTruckFactorPerTonKm,
    decimal RefrigeratedTruckFactorPerTonKm,
    IReadOnlySet<string> StopWords
);