export type DocumentType = 'NF-e Devolução (finNFe=4)' | 'CT-e Frete Morto';

export type WeightStatus = 'Direto XML' | 'IA (<infCpl>)';

export type RouteEfficiency = 'efficient' | 'moderate' | 'critical' | 'optimized';

export type AiIncidentClassification =
  | 'DOCK_DELAY'
  | 'PHYSICAL_DAMAGE'
  | 'COLD_CHAIN_BREAK'
  | 'COMMERCIAL_ERROR';

export type TriageDestination =
  | 'REDIRECT_DISCOUNT'
  | 'FOOD_BANK_DONATION'
  | 'COMPOSTING'
  | 'LANDFILL';

export interface TriageResolution {
  incidentId: string;
  destination: TriageDestination;
  usabilityPercent: number;
  targetLocationId: string;
  targetLocationName?: string;
  suggestedPricePerKgBrl?: number;
  savedBrl: number;
  savedCo2eKg: number;
  savedCo2eRangeKg?: [number, number];
}

export interface RefusedLoadIncident {
  id: string;
  auditId?: string;
  auditItemId?: string;
  blockId?: string;
  source: 'XML_NFE' | 'MANUAL_DOCK';
  nfeNumber: string;
  accessKey: string;
  clientName: string;
  clientId?: string;
  routeDistanceKm: number;
  ncm: string;
  productName: string;
  refusedWeightKg: number;
  loadValueBrl: number;
  deadFreightBrl: number;
  infCplRaw: string;
  aiClassification: AiIncidentClassification;
  suggestedUsabilityPercent: number;
  tempC?: number;
  elapsedHours?: number;
  docaLat?: number;
  docaLng?: number;
  emissions: {
    transportCo2eKg: number;
    productionCo2eKg: number;
    landfillMethaneCo2eKg: number;
  };
  status: 'PENDING' | 'MITIGATED';
  resolution?: TriageResolution;
}

// ============================================================================
// NOVOS TIPOS — AUDITORIA DE INTEGRIDADE, RELÓGIO DE VIDA ÚTIL, ISÓCRONA E LAUDO
// ============================================================================

export type SeveridadeFalha = 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAIXA';

export type RegraAuditoriaCodigo =
  | 'R01 REFNFE_AUSENTE_OU_DV_INVALIDO'
  | 'R02 REFNFE_NAO_PERTENCE'
  | 'R03 PARTES_INVERTIDAS'
  | 'R04 QTD_DEVOLVIDA_EXCEDE_VENDIDA'
  | 'R05 FINALIDADE_CFOP_INCOERENTE'
  | 'R06 PRECO_DIVERGENTE'
  | 'R07 DEVOLUCAO_DUPLICADA'
  | 'R08 TEXTO_X_ESTRUTURA'
  | 'R09 PRAZO_SUSPEITO'
  | 'R10 ITEM_DIVERGENTE'
  | 'R11 MOTIVO_VAGO'
  | 'R12 SEM_EVIDENCIA_LOGISTICA';

export interface Falha {
  regra: string;
  severidade: SeveridadeFalha;
  descricao: string;
  xpath: string;
  encontrado: string;
  esperado: string;
}

export type StatusIntegridadeDevolucao = 'OK' | 'SUSPEITA' | 'CRITICA';

export interface Devolucao {
  id: string;
  numeroNfe: string;
  chaveDevolucao: string;
  refNFe: string;
  clienteCod: string;
  clienteNome: string;
  clienteCnpj: string;
  cidadeUf: string;
  cfop: string;
  ncm: string;
  itemCod: string;
  itemNome: string;
  qtdDevolvidaKg: number;
  qtdVendidaOriginalKg: number;
  valor: number;
  dhEmi: string;
  infCpl: string;
  xml: string;
  score: number;
  status: StatusIntegridadeDevolucao;
  falhas: Falha[];
}

export interface ItemRecusaInput {
  cProd: string;
  xProd?: string;
  ncm?: string;
  qtdEnviadaKg?: number;
  qtdKg: number;
  valorUnitBrl?: number;
}

export interface Recusa {
  id: string;
  nfSaidaChave: string;
  nfSaidaNumero?: string;
  clienteCod?: string;
  clienteNome?: string;
  itens: {
    cProd: string;
    xProd?: string;
    ncm?: string;
    qtdEnviadaKg?: number;
    qtdKg: number;
    valorUnitBrl?: number;
  }[];
  motivo: string;
  observacao?: string;
  tempC: number;
  horasDecorridas?: number;
  docaLat: number;
  docaLng: number;
  docaCidade?: string;
  distanciaKm?: number;
  fotoPreviewUrl?: string;
  criadoEm: string;
}

export type TipoReceptor =
  | 'ATACAREJO'
  | 'COZINHA'
  | 'BANCO_ALIMENTOS'
  | 'COMPOSTAGEM';

export interface Receptor {
  id: string;
  nome: string;
  tipo: TipoReceptor;
  lat: number;
  lng: number;
  regiaoDoca: 'Campinas' | 'Ribeirão Preto' | 'Santos / Baixada' | 'Grande SP';
  endereco: string;
  capacidadeRecebimentoKg: number;
}

export interface ReceptorAlcancavel extends Receptor {
  distanciaKm: number;
  tempoEstimadoMinutos: number;
  dentroDaJanela: boolean;
}

export interface NotaFiscalSaidaMock {
  chave: string;
  numero: string;
  serie: string;
  dhEmi: string;
  clienteCod: string;
  clienteNome: string;
  clienteCnpj: string;
  cidadeUf: string;
  docaLat: number;
  docaLng: number;
  distanciaRotaKm: number;
  itens: {
    cProd: string;
    xProd: string;
    ncm: string;
    qtdEnviadaKg: number;
    valorUnitBrl: number;
    tempIdealC: number;
  }[];
}

export interface FatorNcmParametro {
  ncm: string;
  produto: string;
  fatorProducaoKgCo2ePorKg: number;
  incertezaMinPct: number;
  incertezaMaxPct: number;
  vidaUtilBaseHoras: number;
  tempReferenciaC: number;
  precoReferenciaBrlKg: number;
  fonte: string;
}

export interface PesosScoreIntegridade {
  CRITICA: number;
  ALTA: number;
  MEDIA: number;
  BAIXA: number;
}

export interface ParametrosSistema {
  fatoresNcm: FatorNcmParametro[];
  dieselRefrigeradoKgCo2ePorTkm: {
    valor: number;
    incertezaMinPct: number;
    incertezaMaxPct: number;
    fonte: string;
  };
  fatorMetanoAterroKgCo2ePorKg: {
    valor: number;
    incertezaMinPct: number;
    incertezaMaxPct: number;
    fonte: string;
  };
  gwpVersion: 'IPCC AR6 (GWP-100: CH4 = 27.9)' | 'IPCC AR5 (GWP-100: CH4 = 28.0)';
  gwpFonte: string;
  recuperacaoDestinoPct: {
    REDIRECT_DISCOUNT: { valorPct: number; fonte: string };
    FOOD_BANK_DONATION: { valorPct: number; fonte: string };
    COMPOSTING: { abateMetanoPct: number; fonte: string };
    LANDFILL: { valorPct: number; fonte: string };
  };
  pesosScore: PesosScoreIntegridade;
  pesosScoreFonte: string;
  velocidadeMediaUrbanaKmh: {
    valor: number;
    fonte: string;
  };
  custoKmFreteMortoBrlPorTon: {
    valor: number;
    fonte: string;
  };
}

export interface EvidenceTraceData {
  titulo: string;
  valorFormatado: string;
  unidade?: string;
  formula: string;
  fatoresUsados: { nome: string; valor: string; fonte: string }[];
  chaveAcesso44?: string;
  refNFe44?: string;
  trechoInfCpl?: string;
  faixaIncerteza?: {
    minFormatado: string;
    maxFormatado: string;
    notaMetodologica: string;
  };
}

// ============================================================================
// TIPOS EXISTENTES MANTIDOS
// ============================================================================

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
  codigoCliente: string;
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  cidade: string;
  uf: string;
  ibge: string;
  coordinates: [number, number];
  insumo: string;
  itemCode: string;
  categoriaInsumo: 'Frutas Sensíveis (NCM 08)' | 'Folhosas & Ervas (NCM 07)' | 'Legumes & Frutos (NCM 07)' | 'Raízes & Tubérculos (NCM 07)';
  ncm: string;
  distanciaKm: number;
  taxaDevolucaoPct: number;
  motivoPrincipalQuebra: string;
  padraoCronicoDetectado: string;
  modalTransporte: string;
  combustivelFrota: string;
  pesoTotalTon: number;
  emissaoComprasTon: number;
  emissaoFreteTon: number;
  emissaoTotalTon: number;
  tkmTotal: number;
  efficiency: RouteEfficiency;
  fatorEmissaoFonte: string;
  custoFreteTrimestralBRL: number;
  prejuizoMercadoriaBRL: number;
  prejuizoFreteMortoBRL: number;
  hubEscoamento15km: SecondaryHub;
  isSimulatedReplacement?: boolean;
  replacesSupplierId?: string;
}

export interface FiscalAuditRecord {
  id: string;
  chaveAcesso: string;
  chaveNfeOriginalRef: string;
  numeroDoc: string;
  numeroNfeVendaOriginal: string;
  cfop: string;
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
  valorNotaBRL: number;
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
  economiaFreteBRL: number;
  detalheTecnico: string;
  impactoComprasDeltaTon: number;
  impactoFreteDeltaTon: number;
}

export interface MonthlyTrendPoint {
  mes: string;
  comprasNfeTon: number;
  freteCteTon: number;
  metaSetorialTon: number;
  aposOtimizacaoTon?: number;
}

export interface KpiSummaryData {
  emissoesTotaisTon: number;
  comparacaoSetorialPct: number;
  intensidadeComprasTon: number;
  percentualCompras: number;
  pegadaLogisticaTon: number;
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
  // Novos KPIs separados (contrafactual científico + auditoria de integridade)
  emissaoIncorridaEvitavelTon?: number; // Frete morto + metano aterro
  emissaoIncorridaRangeTon?: [number, number];
  emissaoEmbutidaDesperdicadaTon?: number; // Produção agrícola à parte
  emissaoEmbutidaRangeTon?: [number, number];
  valorDevolvidoSemLastroBrl?: number; // Soma de devoluções c/ falha Crítica ou Alta
  devolucoesSemLastroCount?: number;
}
