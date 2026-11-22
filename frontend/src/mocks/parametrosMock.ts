import { ParametrosSistema } from '@/types/carbon';

export const PARAMETROS_PADRAO: ParametrosSistema = {
  fatoresNcm: [
    {
      ncm: '0810.10.00',
      produto: 'Morango Fresco Bandeja 250g',
      fatorProducaoKgCo2ePorKg: 1.55,
      incertezaMinPct: 12,
      incertezaMaxPct: 18,
      vidaUtilBaseHoras: 18,
      tempReferenciaC: 4,
      precoReferenciaBrlKg: 16.5,
      fonte: 'FAO Food Loss & Waste / Poore & Nemecek (2018) - Berries',
    },
    {
      ncm: '0705.11.00',
      produto: 'Alface Americana / Folhosas Hidropônicas',
      fatorProducaoKgCo2ePorKg: 1.18,
      incertezaMinPct: 10,
      incertezaMaxPct: 15,
      vidaUtilBaseHoras: 16,
      tempReferenciaC: 4,
      precoReferenciaBrlKg: 8.2,
      fonte: 'Ecoinvent 3.10 Agriculture BR / Embrapa Hortaliças',
    },
    {
      ncm: '0702.00.00',
      produto: 'Tomate Carmem / Italiano (Caixa 20kg)',
      fatorProducaoKgCo2ePorKg: 1.4,
      incertezaMinPct: 11,
      incertezaMaxPct: 16,
      vidaUtilBaseHoras: 36,
      tempReferenciaC: 10,
      precoReferenciaBrlKg: 6.4,
      fonte: 'FAO / Poore & Nemecek (2018) - Greenhouse & Open Field Tomato',
    },
    {
      ncm: '0201.30.00',
      produto: 'Carne Bovina Resfriada Desossada',
      fatorProducaoKgCo2ePorKg: 22.0,
      incertezaMinPct: 15,
      incertezaMaxPct: 24,
      vidaUtilBaseHoras: 24,
      tempReferenciaC: 2,
      precoReferenciaBrlKg: 38.0,
      fonte: 'IPCC / SEEG Brasil Pecuária de Corte (Escopo 3 Cat. 1)',
    },
    {
      ncm: '0406.10.10',
      produto: 'Laticínios / Queijo Mussarela Refrigerado',
      fatorProducaoKgCo2ePorKg: 8.5,
      incertezaMinPct: 12,
      incertezaMaxPct: 18,
      vidaUtilBaseHoras: 30,
      tempReferenciaC: 4,
      precoReferenciaBrlKg: 31.5,
      fonte: 'IDF (International Dairy Federation) / Ecoinvent 3.10',
    },
  ],
  dieselRefrigeradoKgCo2ePorTkm: {
    valor: 0.096,
    incertezaMinPct: 8,
    incertezaMaxPct: 12,
    fonte: 'Programa Brasileiro GHG Protocol (2025) - Caminhão Semipesado Baú Frigorífico',
  },
  fatorMetanoAterroKgCo2ePorKg: {
    valor: 0.68,
    incertezaMinPct: 15,
    incertezaMaxPct: 22,
    fonte: 'IPCC 2019 Refinement to 2006 Guidelines - Solid Waste Disposal (Escopo 3 Cat. 5)',
  },
  gwpVersion: 'IPCC AR6 (GWP-100: CH4 = 27.9)',
  gwpFonte: 'IPCC Sixth Assessment Report (AR6, Working Group I, Tabela 7.15)',
  recuperacaoDestinoPct: {
    REDIRECT_DISCOUNT: {
      valorPct: 70,
      fonte: 'Média histórica de revenda secundária B2B (Atacarejo / Food Service)',
    },
    FOOD_BANK_DONATION: {
      valorPct: 0,
      fonte: 'Lei nº 14.016/2020 (Doação de excedentes alimentares c/ isenção de ICMS)',
    },
    COMPOSTING: {
      abateMetanoPct: 85,
      fonte: 'EPA WARM Model / IPCC Composting Biological Treatment',
    },
    LANDFILL: {
      valorPct: 0,
      fonte: 'Cenário base sem mitigação (aterro sanitário classe IIA)',
    },
  },
  pesosScore: {
    CRITICA: 40,
    ALTA: 20,
    MEDIA: 8,
    BAIXA: 3,
  },
  pesosScoreFonte: 'Matriz de Risco de Auditoria Interna Fiscal / Compliance Tributário SEFAZ',
  velocidadeMediaUrbanaKmh: {
    valor: 38,
    fonte: 'Telemetria média VUC / Toco Refrigerado em corredores metropolitanos SP',
  },
  custoKmFreteMortoBrlPorTon: {
    valor: 2.35,
    fonte: 'Tabela ANTT Piso Mínimo de Frete - Carga Frigorificada (2026)',
  },
};

export function clonarParametrosPadrao(): ParametrosSistema {
  return JSON.parse(JSON.stringify(PARAMETROS_PADRAO)) as ParametrosSistema;
}

