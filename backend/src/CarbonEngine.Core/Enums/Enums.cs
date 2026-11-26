namespace CarbonEngine.Core.Enums;

public enum ItemMatchStrategy
{
    Unmatched = 0,
    ExactEan = 1,
    NcmAndPrice = 2,
    NcmAndText = 3,
    NcmFallback = 4,
    DfeReferenciado = 5 // Busca primária exata via <DFeReferenciado><chaveAcesso> + <nItem>
}

[Flags]
public enum AuditDiscrepancyFlags
{
    None = 0,
    OverReturn = 1 << 0,      // Devolveu mais kg do que comprou (considerando devoluções anteriores)
    PriceMismatch = 1 << 1,   // Preço unitário da devolução difere da venda original
    UnitConverted = 1 << 2,   // Comprou em CX/FD e devolveu em KG/UN (ou vice-versa)
    OrphanItem = 1 << 3,       // Item devolvido não foi encontrado na NF-e de venda
    BranchDifferent= 1 << 4    //Filial da nota referênciada é diferente da outra nota.
}

public enum DisposalDestination
{
    Landfill = 0,            // Aterro sanitário (padrão)
    Composting = 1,          // Compostagem / ração animal
    Donation = 2,            // Doação / banco de alimentos (alias legado)
    FoodBankDonation = 2,      // Doação para banco de alimentos
    DiscountRedirection = 3,   // Redirecionamento comercial com desconto
    StoreDisposalNoReturn = 4  // Descarte na própria loja (devolução simbólica, sem retorno físico)
}