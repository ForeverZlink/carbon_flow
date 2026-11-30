using System.Text;
using CarbonEngine.Core;
using CarbonEngine.Core.Enums;
using CarbonEngine.Core.Security;
using CarbonEngine.Fiscal;
using CarbonEngine.Intelligence.Models;
using CarbonEngine.Intelligence.Services;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace CarbonEngine.Tests;

public class CarbonEngineCoreTests
{
    private static string BuildValidAccessKey44(string base43)
    {
        int sum = 0;
        int weight = 2;
        for (int i = base43.Length - 1; i >= 0; i--)
        {
            sum += (base43[i] - '0') * weight;
            weight = weight == 9 ? 2 : weight + 1;
        }
        int rem = sum % 11;
        int dv = rem is 0 or 1 ? 0 : 11 - rem;
        return base43 + dv;
    }

    [Fact]
    public void SefazAccessKeyValidator_AcceptsValidMod11Key_AndRejectsTamperedDv()
    {
        var validKey = BuildValidAccessKey44("3526114892109400017255001000010001100001000");
        var tamperedKey = validKey[..43] + ((validKey[43] - '0' + 1) % 10);

        Assert.True(SefazAccessKeyValidator.Validate(validKey).IsValid);
        Assert.False(SefazAccessKeyValidator.Validate(tamperedKey).IsValid);
        Assert.False(SefazAccessKeyValidator.Validate("12345").IsValid);
    }

    [Fact]
    public void IbgeMunicipalityCatalog_LoadsAllBrazilianMunicipalitiesOffline()
    {
        Assert.True(IbgeMunicipalityCatalog.Count >= 5570);

        Assert.True(IbgeMunicipalityCatalog.TryGetByCode("3550308", out var sp));
        Assert.Equal("SP", sp.Uf);
        Assert.Contains("Paulo", sp.Nome);

        Assert.True(IbgeMunicipalityCatalog.TryGetByCode("3305802", out var tere));
        Assert.Equal("RJ", tere.Uf);

        Assert.True(IbgeMunicipalityCatalog.TryGetByCode("4125506", out var sjp));
        Assert.Equal("PR", sjp.Uf);
    }

    [Fact]
    public void ReturnAuditAnalyzer_DetectsPriceMismatch_AndCalculatesScope3Co2e()
    {
        var analyzer = new ReturnAuditAnalyzer();
        var saleItemId = Guid.NewGuid();
        var returnItemId = Guid.NewGuid();

        var saleNote = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: BuildValidAccessKey44("3526114892109400017255001000020001100002000"),
            TotalNetWeightKg: 1000m,
            Items:
            [
                new FiscalItemInput(saleItemId, "TOM01", "07020000", "7891000000011", "TOMATE ITALIANO", "KG", 1000m, 5000m)
            ],
            EmitCnpj: "48921094000172",
            DestCnpj: "61412890000148");

        var returnNote = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: BuildValidAccessKey44("3526116141289000014855001000020002100002001"),
            TotalNetWeightKg: 200m,
            Items:
            [
                // Preço unitário inflado: R$ 7,50/kg vs R$ 5,00/kg na venda
                new FiscalItemInput(returnItemId, "TOM01", "07020000", "7891000000011", "TOMATE ITALIANO", "KG", 200m, 1500m)
            ],
            EmitCnpj: "61412890000148",
            DestCnpj: "48921094000172");

        var factors = new List<EmissionFactorInput>
        {
            new("0702", "Tomate", 1.4m, true, 0.68m, 0.09m, 15m)
        };

        var config = new AuditAnalysisConfigInput(
            DryTruckFactorPerTonKm: 0.13m,
            RefrigeratedTruckFactorPerTonKm: 0.21m,
            StopWords: new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "CX", "KG" });

        var result = analyzer.Analyze(
            saleNote,
            returnNote,
            new Dictionary<Guid, decimal>(),
            factors,
            config,
            100m);

        var item = Assert.Single(result);
        Assert.Equal(saleItemId, item.OriginalSaleItemId);
        Assert.True(item.DiscrepancyFlags.HasFlag(AuditDiscrepancyFlags.PriceMismatch));
        Assert.True(item.EmbeddedFoodCo2eKg > 0m);
        Assert.True(item.DeadFreightCo2eKg > 0m);
        Assert.True(item.DisposalCo2eKg > 0m);
    }

    [Fact]
    public void HmacSignatureHelper_AcceptsValidSignature_AndRejectsTamperedOrExpired()
    {
        const string secret = HmacSignatureHelper.DefaultDevSecret;
        const string method = "GET";
        const string path = "/api/v1/dashboard/kpis";
        const long now = 1732492800L;
        var ts = now.ToString();

        var sigHex = HmacSignatureHelper.ComputeSignatureHex(secret, method, path, ts);
        Assert.Equal(64, sigHex.Length);

        var ok = HmacSignatureHelper.Validate(secret, method, path, ts, sigHex, nowUnixSeconds: now);
        Assert.True(ok.IsValid);

        // Alteração de rota deve invalidar a assinatura
        var tamperedPath = HmacSignatureHelper.Validate(secret, method, "/api/v1/parameters", ts, sigHex, nowUnixSeconds: now);
        Assert.False(tamperedPath.IsValid);

        // Replay fora da janela (> 300s) deve falhar
        var expired = HmacSignatureHelper.Validate(secret, method, path, ts, sigHex, nowUnixSeconds: now + 600);
        Assert.False(expired.IsValid);

        // Hexadecimal inválido deve falhar sem lançar exceção
        var badHex = HmacSignatureHelper.Validate(secret, method, path, ts, "zz-not-hex", nowUnixSeconds: now);
        Assert.False(badHex.IsValid);

        // Formato estendido (Query String + X-Nonce + X-Content-Sha256) deve bloquear adulteração de query, nonce ou body
        const string postPathWithQuery = "/api/v1/audits/returns?page=1&status=DIVERGENTE";
        const string nonce = "b8c4f1d2-9a30-4e55-8f11-001122334455";
        const string bodyHash = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

        var extSig = HmacSignatureHelper.ComputeSignatureHex(secret, "POST", postPathWithQuery, ts, nonce, bodyHash);
        Assert.True(HmacSignatureHelper.Validate(secret, "POST", postPathWithQuery, ts, extSig, now, 300, nonce, bodyHash).IsValid);
        Assert.False(HmacSignatureHelper.Validate(secret, "POST", "/api/v1/audits/returns?page=1&status=OK", ts, extSig, now, 300, nonce, bodyHash).IsValid);
        Assert.False(HmacSignatureHelper.Validate(secret, "POST", postPathWithQuery, ts, extSig, now, 300, "other-nonce", bodyHash).IsValid);
        Assert.False(HmacSignatureHelper.Validate(secret, "POST", postPathWithQuery, ts, extSig, now, 300, nonce, "0000000000000000000000000000000000000000000000000000000000000000").IsValid);
    }

    [Fact]
    public void SefazAccessKeyValidator_ValidatesStructuralConsistencyAgainstXmlFields()
    {
        // Chave válida de SP (35), AAMM 2603, CNPJ 48921094000172, mod 55, serie 001, nNF 000118420
        var key = BuildValidAccessKey44("3526034892109400017255001000118420141209831");
        var dhEmi = DateTimeOffset.Parse("2026-03-24T05:15:00-03:00");

        var valid = SefazAccessKeyValidator.ValidateStructuralConsistency(
            key, "SP", dhEmi, "48.921.094/0001-72", expectedModel: 55, nNF: 118420);
        Assert.True(valid.IsValid);

        // DV válido, porém CNPJ do XML diferente do CNPJ embutido na chave -> deve reprovar!
        var mismatchedCnpj = SefazAccessKeyValidator.ValidateStructuralConsistency(
            key, "SP", dhEmi, "61.412.890/0001-48", expectedModel: 55, nNF: 118420);
        Assert.False(mismatchedCnpj.IsValid);

        // DV válido, porém nNF do XML diferente da chave -> deve reprovar!
        var mismatchedNnf = SefazAccessKeyValidator.ValidateStructuralConsistency(
            key, "SP", dhEmi, "48921094000172", expectedModel: 55, nNF: 999999);
        Assert.False(mismatchedNnf.IsValid);
    }

    [Fact]
    public void ReturnAuditAnalyzer_HandlesDiscountRateioWithoutFalsePositive_AndDetectsCumulative60Plus60OverReturn()
    {
        var analyzer = new ReturnAuditAnalyzer();
        var saleItemId = Guid.NewGuid();

        // Venda de 1000 kg de Tomate: bruto R$ 6.000 (R$ 6,00/kg) com desconto comercial vDesc = R$ 600 (líquido R$ 5,40/kg)
        var saleNote = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: BuildValidAccessKey44("3526034892109400017255001000118590152318942"),
            TotalNetWeightKg: 1000m,
            Items:
            [
                new FiscalItemInput(saleItemId, "TOM01", "07020000", "7891000000011", "TOMATE ITALIANO", "KG", 1000m, 6000m, VDesc: 600m)
            ],
            EmitCnpj: "48921094000172",
            DestCnpj: "19283746000115");

        // 1ª Devolução parcial de 60% (600 kg) pelo preço líquido de R$ 5,40/kg (vProd = 3240) -> passa isolada e SEM falso positivo R06!
        var returnNote1 = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: BuildValidAccessKey44("3526031928374600011555001000045902129384711"),
            TotalNetWeightKg: 600m,
            Items:
            [
                new FiscalItemInput(Guid.NewGuid(), "TOM01", "07020000", "7891000000011", "TOMATE ITALIANO", "KG", 600m, 3240m)
            ],
            EmitCnpj: "19283746000115",
            DestCnpj: "48921094000172");

        // 2ª Devolução parcial de mais 60% (600 kg) -> passa se olhada sozinha, mas acumulada (600 + 600 = 1200 kg > 1000 kg) estoura R04!
        var returnNote2 = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: BuildValidAccessKey44("3526031928374600011555001000045918129384722"),
            TotalNetWeightKg: 600m,
            Items:
            [
                new FiscalItemInput(Guid.NewGuid(), "TOM01", "07020000", "7891000000011", "TOMATE ITALIANO", "KG", 600m, 3240m)
            ],
            EmitCnpj: "19283746000115",
            DestCnpj: "48921094000172");

        var factors = new List<EmissionFactorInput> { new("0702", "Tomate", 1.4m, false, 0.65m, 0.09m, 20m) };
        var config = new AuditAnalysisConfigInput(0.13m, 0.21m, new HashSet<string>(StringComparer.OrdinalIgnoreCase));

        var res1 = Assert.Single(analyzer.Analyze(saleNote, returnNote1, new Dictionary<Guid, decimal>(), factors, config, 100m));
        Assert.False(res1.DiscrepancyFlags.HasFlag(AuditDiscrepancyFlags.PriceMismatch));
        Assert.False(res1.DiscrepancyFlags.HasFlag(AuditDiscrepancyFlags.OverReturn));

        var previous = new Dictionary<Guid, decimal> { [saleItemId] = res1.ReturnedWeightKg };
        var res2 = Assert.Single(analyzer.Analyze(saleNote, returnNote2, previous, factors, config, 100m));
        Assert.True(res2.DiscrepancyFlags.HasFlag(AuditDiscrepancyFlags.OverReturn));
    }

    [Fact]
    public void FiscalDocumentParser_ExtractsDfeReferenciadoItem11_AndPopulatesReferencedKeys()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddFiscalParser();
        using var provider = services.BuildServiceProvider();
        var parser = provider.GetRequiredService<IFiscalDocumentParser>();

        var referencedKey = BuildValidAccessKey44("3326114892109400017255001000090005100090005");
        var returnKey = BuildValidAccessKey44("3326115192837400016655001000090012100090012");

        var xml = $"""
            <?xml version="1.0" encoding="utf-8"?>
            <nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">
              <NFe>
                <infNFe Id="NFe{returnKey}" versao="4.00">
                  <ide>
                    <cUF>33</cUF>
                    <natOp>DEVOLUCAO DE MERCADORIA</natOp>
                    <mod>55</mod>
                    <serie>1</serie>
                    <nNF>90012</nNF>
                    <dhEmi>2026-11-25T10:30:00-03:00</dhEmi>
                    <tpNF>1</tpNF>
                    <finNFe>4</finNFe>
                  </ide>
                  <emit>
                    <CNPJ>51928374000166</CNPJ>
                    <xNome>SUPERMERCADO SERRANO DEMO LTDA</xNome>
                    <enderEmit><cMun>3305802</cMun><xMun>TERESOPOLIS</xMun><UF>RJ</UF><CEP>25960000</CEP><xPais>BRASIL</xPais></enderEmit>
                  </emit>
                  <dest>
                    <CNPJ>48921094000172</CNPJ>
                    <xNome>DISTRIBUIDORA FLV RJ DEMO LTDA</xNome>
                    <enderDest><cMun>3304557</cMun><xMun>RIO DE JANEIRO</xMun><UF>RJ</UF><CEP>20931000</CEP><xPais>BRASIL</xPais></enderDest>
                  </dest>
                  <det nItem="1">
                    <prod>
                      <cProd>CLI-998</cProd>
                      <cEAN>SEM GTIN</cEAN>
                      <xProd>MAMAO PAPAYA CAIXA</xProd>
                      <NCM>08072000</NCM>
                      <CFOP>5202</CFOP>
                      <uCom>KG</uCom>
                      <qCom>150.0000</qCom>
                      <vUnCom>8.0000</vUnCom>
                      <vProd>1200.00</vProd>
                    </prod>
                    <DFeReferenciado>
                      <chaveAcesso>{referencedKey}</chaveAcesso>
                      <nItem>11</nItem>
                    </DFeReferenciado>
                  </det>
                  <transp><modFrete>0</modFrete></transp>
                </infNFe>
              </NFe>
              <protNFe versao="4.00">
                <infProt>
                  <chNFe>{returnKey}</chNFe>
                  <cStat>100</cStat>
                </infProt>
              </protNFe>
            </nfeProc>
            """;

        var parsed = parser.Parse(Encoding.UTF8.GetBytes(xml));
        var nfe = Assert.IsType<ParsedNfe55>(parsed);
        Assert.True(nfe.IsSuccess);
        Assert.Contains(referencedKey, nfe.ChavesNFeReferenciadas);

        var item = Assert.Single(nfe.prod);
        Assert.Equal(referencedKey, item.refNfeKey);
        Assert.Equal(11, item.refNfeItem);
    }

    [Fact]
    public void ReturnAuditAnalyzer_PrioritizesDfeReferenciadoFirst_BeforeEanAndNcm()
    {
        var analyzer = new ReturnAuditAnalyzer();
        var parentKey = BuildValidAccessKey44("3326114892109400017255001000090005100090005");

        var item1Id = Guid.NewGuid();
        var item11Id = Guid.NewGuid();

        // Dois itens com o MESMO EAN, MESMO NCM e MESMO preço na venda (nItem=1 tem 100 kg; nItem=11 tem 500 kg).
        // Se o motor buscasse por EAN primeiro, pegaria o nItem=1 (100 kg) e acusaria OverReturn falso para 350 kg!
        // Com <DFeReferenciado><nItem>11</nItem> como PRIMEIRA busca, deve casar exatamente com o item11Id!
        var saleNote = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: parentKey,
            TotalNetWeightKg: 600m,
            Items:
            [
                new FiscalItemInput(item1Id, "PROD-A", "07020000", "7891000000011", "TOMATE LOTE MANHA", "KG", 100m, 800m, NItem: 1, SaleAccessKey: parentKey),
                new FiscalItemInput(item11Id, "PROD-B", "07020000", "7891000000011", "TOMATE LOTE TARDE", "KG", 500m, 4000m, NItem: 11, SaleAccessKey: parentKey)
            ],
            EmitCnpj: "48921094000172",
            DestCnpj: "51928374000166");

        var returnNote = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: BuildValidAccessKey44("3326115192837400016655001000090012100090012"),
            TotalNetWeightKg: 350m,
            Items:
            [
                new FiscalItemInput(
                    Guid.NewGuid(),
                    "COD-CLIENTE-QUALQUER",
                    "07020000",
                    "7891000000011",
                    "DEVOLUCAO ITEM 11",
                    "KG",
                    350m,
                    2800m,
                    NItem: 1,
                    RefNfeKey: parentKey,
                    RefNfeItem: 11)
            ],
            EmitCnpj: "51928374000166",
            DestCnpj: "48921094000172");

        var factors = new List<EmissionFactorInput> { new("0702", "Tomate", 1.4m, false, 0.65m, 0.09m, 20m) };
        var config = new AuditAnalysisConfigInput(0.13m, 0.21m, new HashSet<string>(StringComparer.OrdinalIgnoreCase));

        var audited = Assert.Single(analyzer.Analyze(saleNote, returnNote, new Dictionary<Guid, decimal>(), factors, config, 80m));
        Assert.Equal(item11Id, audited.OriginalSaleItemId);
        Assert.Equal(ItemMatchStrategy.DfeReferenciado, audited.MatchStrategy);
        Assert.Equal(AuditDiscrepancyFlags.None, audited.DiscrepancyFlags);
    }

    [Fact]
    public void ReturnAuditAnalyzer_MixedKgAndUnItems_WithPartialSalePesoL_DoesNotProduceFalseOverReturnOr6831Price()
    {
        // Cenário sintético de venda mista: itens em UN (Bertalha, Alface, Cheiro Verde a R$ 2,90/UN) + Repolho em KG (40 KG a R$ 4,50/KG),
        // onde o ERP preencheu <pesoL> na venda apenas com os itens em KG (ex: 40 kg), enquanto a devolução veio sem <pesoL>.
        var analyzer = new ReturnAuditAnalyzer();
        var saleKey = BuildValidAccessKey44("3326114892109400017255001000090005100090005");
        var retKey = BuildValidAccessKey44("3326115192837400016655001000090050100090050");

        var bertalhaId = Guid.NewGuid();
        var alfaceId = Guid.NewGuid();
        var repolhoId = Guid.NewGuid();
        var cheiroVerdeId = Guid.NewGuid();

        var saleNote = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: saleKey,
            TotalNetWeightKg: 40m, // <pesoL> parcial apenas do Repolho!
            Items:
            [
                new FiscalItemInput(bertalhaId, "P01", "07099990", "SEM GTIN", "BERTALHA IN NATURA UN", "UN", 5m, 14.50m, NItem: 1, SaleAccessKey: saleKey),
                new FiscalItemInput(alfaceId, "P02", "07051100", "SEM GTIN", "ALFACE LISA IN NATURA UN", "UN", 24m, 69.60m, NItem: 2, SaleAccessKey: saleKey),
                new FiscalItemInput(repolhoId, "P03", "07049000", "SEM GTIN", "REPOLHO VERDE KG", "KG", 40m, 180.00m, NItem: 3, SaleAccessKey: saleKey),
                new FiscalItemInput(cheiroVerdeId, "P04", "07099990", "SEM GTIN", "CHEIRO VERDE IN NATURA UN", "UN", 140m, 406.00m, NItem: 4, SaleAccessKey: saleKey)
            ],
            EmitCnpj: "48921094000172",
            DestCnpj: "51928374000166");

        var returnNote = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: retKey,
            TotalNetWeightKg: null, // Devolução sem <pesoL>
            Items:
            [
                new FiscalItemInput(Guid.NewGuid(), "C01", "07099990", "SEM GTIN", "BERTALHA IN NATURA UN", "UN", 5m, 14.50m, NItem: 1),
                new FiscalItemInput(Guid.NewGuid(), "C02", "07051100", "SEM GTIN", "ALFACE LISA IN NATURA UN", "UN", 22m, 63.80m, NItem: 2),
                new FiscalItemInput(Guid.NewGuid(), "C03", "07049000", "SEM GTIN", "REPOLHO VERDE KG", "KG", 24m, 108.00m, NItem: 3),
                new FiscalItemInput(Guid.NewGuid(), "C04", "07099990", "SEM GTIN", "CHEIRO VERDE IN NATURA UN", "UN", 60m, 174.00m, NItem: 4)
            ],
            EmitCnpj: "51928374000166",
            DestCnpj: "48921094000172");

        var factors = new List<EmissionFactorInput>
        {
            new("DEFAULT", "Hortifrúti Geral", 0.80m, false, 0.85m, 0.08m, 15m)
        };
        var config = new AuditAnalysisConfigInput(0.13m, 0.21m, new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "IN", "NATURA", "UN", "KG" });

        var results = analyzer.Analyze(saleNote, returnNote, new Dictionary<Guid, decimal>(), factors, config, 100m);
        Assert.Equal(4, results.Count);

        // Todos os 4 itens são devoluções legítimas <= quantidade vendida e com preço idêntico -> NENHUM falso positivo!
        foreach (var r in results)
        {
            Assert.Equal(AuditDiscrepancyFlags.None, r.DiscrepancyFlags);
            Assert.Equal(0m, r.UnitPriceDifference);
        }

        // Cheiro Verde (item[3]) casou corretamente com Cheiro Verde (140 UN @ R$ 2,90) e NÃO com Bertalha (5 UN @ R$ 2,90)!
        Assert.Equal(cheiroVerdeId, results[3].OriginalSaleItemId);
        Assert.Equal(2.90m, results[3].SoldUnitPrice);
        Assert.Equal(2.90m, results[3].ReturnedUnitPrice);
        Assert.Equal(15.0m, results[3].ReturnedWeightKg); // 60 UN * 0.25 kg/maço = 15 kg (não 60 kg!)
    }

    [Fact]
    public void ReturnAuditAnalyzer_Agriao50UnTo43Un_ViaDfeReferenciado_IsConciliated_UnlessGenuinelyExceededByPriorReturn()
    {
        // Cenário sintético de devolução parcial (AGRIAO IN NATURA UN, NCM 07099990, 50 UN -> 43 UN @ R$ 2,80/UN via <DFeReferenciado>):
        // 1) Sozinha (previousReturns vazio, sem auto-soma entre blocos), 43 UN (10,75 kg) <= 50 UN (12,50 kg) -> Conciliado (None)!
        // 2) Se realmente houver outra NF anterior que já devolveu 10 UN (2,50 kg), 10 UN + 43 UN = 53 UN (13,25 kg > 12,50 kg) -> OverReturn!
        var analyzer = new ReturnAuditAnalyzer();
        var saleKey = BuildValidAccessKey44("3326114892109400017255001000090005100090005");
        var retKey = BuildValidAccessKey44("3326115192837400016655001000090056100090056");
        var agriaoSaleItemId = Guid.NewGuid();

        var saleNote = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: saleKey,
            TotalNetWeightKg: null,
            Items:
            [
                new FiscalItemInput(agriaoSaleItemId, "AGR01", "07099990", "SEM GTIN", "AGRIAO IN NATURA UN", "UN", 50m, 140.00m, NItem: 5, SaleAccessKey: saleKey)
            ],
            EmitCnpj: "48921094000172",
            DestCnpj: "51928374000166");

        var returnNoteDfe = new FiscalNoteInput(
            Id: Guid.NewGuid(),
            AccessKey: retKey,
            TotalNetWeightKg: null,
            Items:
            [
                new FiscalItemInput(
                    Guid.NewGuid(),
                    "CLI-AGR",
                    "07099990",
                    "SEM GTIN",
                    "AGRIAO IN NATURA UN",
                    "UN",
                    43m,
                    120.40m,
                    NItem: 1,
                    RefNfeKey: saleKey,
                    RefNfeItem: 5)
            ],
            EmitCnpj: "51928374000166",
            DestCnpj: "48921094000172");

        var factors = new List<EmissionFactorInput> { new("DEFAULT", "Folhosas", 0.80m, false, 0.85m, 0.08m, 15m) };
        var config = new AuditAnalysisConfigInput(0.13m, 0.21m, new HashSet<string>(StringComparer.OrdinalIgnoreCase));

        // Caso 1: Devolução única de 43 UN contra 50 UN -> Conciliado!
        var singleResult = Assert.Single(analyzer.Analyze(saleNote, returnNoteDfe, new Dictionary<Guid, decimal>(), factors, config, 80m));
        Assert.Equal(ItemMatchStrategy.DfeReferenciado, singleResult.MatchStrategy);
        Assert.Equal(12.5m, singleResult.SoldWeightKg);
        Assert.Equal(10.75m, singleResult.ReturnedWeightKg);
        Assert.Equal(2.80m, singleResult.SoldUnitPrice);
        Assert.Equal(2.80m, singleResult.ReturnedUnitPrice);
        Assert.Equal(AuditDiscrepancyFlags.None, singleResult.DiscrepancyFlags);

        // Caso 2: Devolução anterior legítima de 10 UN (2,50 kg) + 43 UN (10,75 kg) = 53 UN (13,25 kg > 12,50 kg) -> Acumulado > Vendido!
        var priorReturns = new Dictionary<Guid, decimal> { [agriaoSaleItemId] = 2.50m };
        var cumulativeResult = Assert.Single(analyzer.Analyze(saleNote, returnNoteDfe, priorReturns, factors, config, 80m));
        Assert.True(cumulativeResult.DiscrepancyFlags.HasFlag(AuditDiscrepancyFlags.OverReturn));
    }
}

