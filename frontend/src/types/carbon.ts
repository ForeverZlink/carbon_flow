export type DocumentType = 'NF-e Devolução (finNFe=4)' | 'CT-e Frete Morto';

export type WeightStatus = 'Direto XML' | 'IA (<infCpl>)';

export type RouteEfficiency = 'efficient' | 'moderate' | 'critical' | 'optimized';

export interface SecondaryHub {
  id: string;
  nome: string;
  tipo: 'Cozinha Industrial (Desconto 30%)' | ' Atacarejo Regional (Venda Rápida)' | 'Banco de Alimentos (Doação Isenta ICMS)';
  distanciaDaLojaKm: number;
  coordinates: [number, number];
  recuperacaoFinanceiraPct: number;
}

export interface SupplierNode {
  id: string;
  codigoCliente: string; // Ex: CLI-00482
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  cidade: string;
  uf: string;
  ibge: string;
  coordinates: [number, number];
  insumo: string; // Ex: Morango Bandeja, Tomate Italiano, Alface Americana
  itemCode: string; // Ex: FLV-0089
  categoriaInsumo: 'Frutas Sensíveis (NCM 08)' | 'Folhosas & Ervas (NCM 07)' | 'Legumes & Frutos (NCM 07)' | 'Raízes & Tubérculos (NCM 07)';
  ncm: string;
  distanciaKm: number;
  taxaDevolucaoPct: number; // % Dev
  motivoPrincipalQuebra: string;
  padraoCronicoDetectado: string;
  modalTransporte: string;
  combustivelFrota: string;
  pesoTotalTon: number; // Toneladas devolvidas/perdidas no trimestre
  emissaoComprasTon: number; // CO2e do Alimento Perdido (Cultivo + Metano Aterro)
  emissaoFreteTon: number;   // CO2e do Frete Morto (Ida + Volta CT-e)
  emissaoTotalTon: number;   // Soma Climática Total
  tkmTotal: number;
  efficiency: RouteEfficiency;
  fatorEmissaoFonte: string;
  custoFreteTrimestralBRL: number; // Prejuízo Total em R$ (Mercadoria CMV + Frete Morto)
  prejuizoMercadoriaBRL: number;
  prejuizoFreteMortoBRL: number;
  hubEscoamento15km: SecondaryHub;
  isSimulatedReplacement?: boolean;
  replacesSupplierId?: string;
}

export interface FiscalAuditRecord {
  id: string;
  chaveAcesso: string; // Chave da NF-e de Devolução (finNFe=4)
  chaveNfeOriginalRef: string; // Tag <NFref><refNFe> da venda original (finNFe=1)
  numeroDoc: string;
  numeroNfeVendaOriginal: string;
  cfop: string; // Ex: 1202 / 5202
  dataEmissao: string;
  tipo: DocumentType;
  codigoCliente: string;
  emitenteRazaoSocial: string;
  emitenteCnpj: string;
  supplierId: string;
  itemCode: string;
  ncmCodigo: string;
  insumoDescricao: string;
  categoriaInsumo: 'Frutas Sensíveis (NCM 08)' | 'Folhosas & Ervas (NCM 07)' | 'Legumes & Frutos (NCM 07)' | 'Raízes & Tubérculos (NCM 07)' | 'Frete Morto Reverso';
  pesoKg: number;
  taxaDevNotaPct: number;
  origemCidadeUf: string;
  origemIbge: string;
  destinoCidadeUf: string;
  destinoIbge: string;
  distanciaKm: number;
  fatorUsadoValor: string;
  fatorUsadoUnidade: string;
  fatorFonteCientifica: 'FAO / Poore & Nemecek' | 'IPCC Metano Aterro (Cat. 5)' | 'GHG Protocol Brasil (CT-e)' | 'Ecoinvent 3.10 Agriculture';
  statusPeso: WeightStatus;
  motivoQuebraExtraidoIa: string;
  textoInfCplOriginal: string;
  notaIaSanitizacao?: string;
  co2eAlimentoAterroKg: number;
  co2eFreteMortoKg: number;
  co2eEmitidoKg: number;
  valorNotaBRL: number; // Prejuízo financeiro (R$ CMV + Frete)
  loteOrigem?: string;
}

export interface WhatIfScenario {
  id: string;
  tempoMotor: 'Tempo 1 • Motor Preventivo (Pré-Saída)' | 'Tempo 2 • Triagem em Rota (Raio 15 km)';
  titulo: string;
  subtitulo: string;
  categoria: 'Bloqueio Preventivo de Doca' | 'Escoamento em Rota (15 km)' | 'Ajuste de Frio & Embalagem';
  fornecedorAtualId: string;
  fornecedorAtualNome: string;
  fornecedorAtualLocal: string;
  fornecedorAtualDistanciaKm: number;
  fornecedorNovo: SupplierNode;
  reducaoCo2eTon: number;
  reducaoPercentualLote: number;
  economiaFreteBRL: number; // R$ Recuperados (CMV salvo + Frete Morto evitado)
  detalheTecnico: string;
  impactoComprasDeltaTon: number; // Abatimento CO2e Alimento + Aterro
  impactoFreteDeltaTon: number;   // Abatimento CO2e Frete Morto
}

export interface MonthlyTrendPoint {
  mes: string;
  comprasNfeTon: number; // CO2e Alimento + Metano Aterro
  freteCteTon: number;   // CO2e Frete Morto
  metaSetorialTon: number;
  aposOtimizacaoTon?: number;
}

export interface KpiSummaryData {
  emissoesTotaisTon: number;
  comparacaoSetorialPct: number;
  intensidadeComprasTon: number; // CO2e Alimento + Aterro (94%)
  percentualCompras: number;
  pegadaLogisticaTon: number;    // CO2e Frete Morto (6%)
  percentualLogistica: number;
  totalTkm: number;
  totalNfeCount: number;
  totalCteCount: number;
  coberturaAuditavelPct: number;
  itensSanitizadosIaCount: number;
  economiaProjetadaTon: number;
  economiaFreteBRL: number;
  prejuizoTotalBRL: number;
  taxaDevolucaoMediaPct: number;
  toneladasAlimentoPerdido: number;
}
