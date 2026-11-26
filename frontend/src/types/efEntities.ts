/**
 * Espelho fiel em TypeScript das entidades C# / Entity Framework Core (CarbonEngine.Infrastructure.Entities)
 * Tabelas: fiscal_documents, nfe_55, nfe_55_volumes, nfe_55_itens, cte_57,
 * audit_documents, audit_items, emission_factors, transport_emission_factors,
 * audit_stop_words, route_distance_cache.
 */

export type CarbonCalculationStatus =
  | 'Pending'
  | 'Processing'
  | 'Completed'
  | 'Failed';

export type ProcessingStatus =
  | 'Pending'
  | 'Processing'
  | 'Completed'
  | 'Failed';

export type TypeDocumentBR = 'NFe55' | 'CTe57';

export type FiscalParseStatus = 'Parsed' | 'InvalidXml' | 'Deactivated';

export type ItemMatchStrategy =
  | 'DfeReferenciado'
  | 'ExactCodeAndEan'
  | 'NcmAndSemanticStopWords'
  | 'InfCplAiBoxWeightNormalization'
  | 'Unmatched';

export type AuditDiscrepancyFlag =
  | 'None'
  | 'QuantityExceeded'
  | 'UnitPriceDivergence'
  | 'UnitMismatchNormalized'
  | 'CfopIncoherent'
  | 'LateReturnWindow'
  | 'MissingCteEvidence'
  | 'OrphanItem'
  | 'BranchDifferent';

export type DisposalDestination =
  | 'Landfill'
  | 'Composting'
  | 'FoodBankDonation'
  | 'DiscountRedirection'
  | 'StoreDisposalNoReturn';

export interface FiscalDocumentEntityDto {
  id: string;
  documentModel: 55 | 57;
  documentType: TypeDocumentBR;
  accessKey: string; // varchar(44)
  issuedAt: string;
  issuerCnpj: string; // varchar(14)
  status: FiscalParseStatus;
  processingMessage?: string;
  errorMessage?: string;
  createdAt: string;
  isDeactivated: boolean;
  deactivatedAt?: string;
  calculationStatus: CarbonCalculationStatus;
  processingStatus: ProcessingStatus;
  calculatedAt?: string;
  calculationEngineVersion?: string; // ex: "v1.0.0"
  calculationError?: string;
}

export interface NfeActorOwnedDto {
  cnpjCpf: string;
  xNome: string;
  cMun: string; // 7 dígitos IBGE
  xMun: string;
  uf: string;
  cep: string;
  xPais: string;
}

export interface NfeVolEntityDto {
  id: string;
  nfe55Id: string;
  qVol: number;
  esp: string; // ex: "CAIXA PLASTICA VAZADA", "BANDEJA TERMOFORMADA"
  pesoL: number; // numeric(15,3)
  pesoB: number; // numeric(15,3)
}

export interface NfeItemEntityDto {
  id: string;
  nfe55Id: string;
  nItem: number; // <det nItem="...">
  cProd: string;
  ncm: string; // varchar(8)
  xProd: string;
  cfop: number;
  uCom: string; // "KG", "CX", "UN"
  qCom: number; // numeric(15,4)
  vProd: number; // numeric(15,2)
  cEAN: string;
  refNfeKey?: string;
  refNfeItem?: number;
}

export interface Nfe55EntityDto extends FiscalDocumentEntityDto {
  documentModel: 55;
  documentType: 'NFe55';
  natOp: string;
  nNF: number;
  dhEmi: string;
  dhSaiEnt?: string;
  emit: NfeActorOwnedDto;
  dest: NfeActorOwnedDto;
  modFrete: number;
  finNFe: 1 | 4; // 1 = Saída Normal, 4 = Devolução
  infCpl: string;
  infAdFisco: string;
  cStat: number; // 100 = Autorizado o uso da NF-e
  chavesNFeReferenciadas: string[]; // text[] no PostgreSQL
  volumes: NfeVolEntityDto[];
  itens: NfeItemEntityDto[];
  xmlRaw: string;
}

export interface Cte57EntityDto extends FiscalDocumentEntityDto {
  documentModel: 57;
  documentType: 'CTe57';
  nCT: number;
  dhEmi: string;
  tpCTe: number; // 0 = Normal, 1 = Complemento, 3 = Substituição
  tpServ: number; // 0 = Normal (Retorno / Reversa)
  toma: number; // 0 = Remetente, 3 = Destinatário
  emitDoc: string; // CNPJ Transportadora
  emitNome: string;
  remDoc: string;
  destDoc: string;
  cMunIni: string;
  xMunIni: string;
  ufIni: string;
  cMunFim: string;
  xMunFim: string;
  ufFim: string;
  proPred: string; // Produto predominante
  vCarga: number; // numeric(15,2)
  qCargaKg: number; // numeric(15,4)
  vTPrest: number; // Valor total da prestação do frete morto (R$)
  modal: number; // 1 = Rodoviário
  transportFactorCode: 'DRY_TRUCK' | 'REFRIGERATED_TRUCK';
  chavesNFe: string[]; // text[] GIN index
}

export interface AuditItemEntityDto {
  id: string;
  auditId: string;
  originalSaleItemId?: string;
  originalSaleItem?: NfeItemEntityDto;
  returnItemId: string;
  returnItem?: NfeItemEntityDto;
  returnNfeNumber: number;
  returnNfeAccessKey: string;

  // Identificação Fiscal e Produto
  ncm: string;
  ean?: string;
  cfop?: string;
  productDescription: string;
  emissionCategoryName: string;
  requiresRefrigeration: boolean;

  // Comparativo Físico (Quantidades e Pesos normalizados)
  soldQuantity: number;
  soldUnit: string;
  returnedQuantity: number;
  returnedUnit: string;
  soldWeightKg: number;
  returnedWeightKg: number;
  physicalLossPercent: number;
  cumulativeReturnedQuantity?: number;
  cumulativeReturnedWeightKg?: number;
  siblingReturnNfeNumbers?: number[];

  // Comparativo Financeiro (VProd / QCom)
  soldUnitPrice: number;
  returnedUnitPrice: number;
  unitPriceDifference: number;
  soldTotalValue: number;
  returnedTotalValue: number;

  // Diagnóstico da Auditoria
  matchStrategy: ItemMatchStrategy;
  discrepancyFlags: AuditDiscrepancyFlag[];
  stopWordsRemoved?: string[];

  // Impacto Ambiental (Escopo 3 em kg CO2e)
  embeddedFoodCo2eKg: number;
  deadFreightCo2eKg: number;
  disposalCo2eKg: number;
  totalCo2eKg: number;

  disposalDestination: DisposalDestination;
  createdAtUtc: string;
}

export interface AuditEntityDto {
  id: string;
  idGuidBlockAudit: string;
  processingStatus: ProcessingStatus;
  active: boolean;
  accessKey: string; // Chave da NF-e Pai ou bloco
  documentModel: number;
  documentType: TypeDocumentBR;
  dateInserted: string;
  dateUpdated?: string;
  fiscalObjectRefKeys: string[]; // text[] GIN index (Chaves de todas as NF-es de devolução e CT-es do bloco)

  // Rota e Totais Físicos/Financeiros Consolidados
  originMunCode: string;
  originMunName: string;
  destinationMunCode: string;
  destinationMunName: string;
  routeDistanceKm: number;
  totalReturnedWeightKg: number;
  totalFinancialLossBrl: number;

  // Emissões Consolidadas de Escopo 3 (kg CO2e)
  totalEmbeddedFoodCo2eKg: number;
  totalDeadFreightCo2eKg: number;
  totalDisposalCo2eKg: number;
  totalCo2eKg: number;

  // Classificação da Causa Raiz (extraída do InfCpl via IA ou regra)
  lossReasonCategory: string;
  lossReasonSummary: string;

  // Score de integridade calculado para o bloco (0 a 100)
  integrityScore: number;
  unbackedReturnValueBrl: number; // Valor devolvido com divergência de preço ou excesso de quantidade

  // Rótulos GHG Protocol e Check-in Físico de Doca
  transportScopeLabel?: string;
  disposalScopeLabel?: string;
  latestDockCheckin?: DockCheckinDto | null;

  items: AuditItemEntityDto[];
}

export type DockPhysicalStatus =
  | 'ARRIVED_AT_DOCK'
  | 'RETAINED_AT_CLIENT'
  | 'NO_PHYSICAL_ENTRY'
  | 'DISPOSED_AT_STORE';

export type DockSanitaryCondition =
  | 'HUMAN_CONSUMPTION'
  | 'INDUSTRIAL_PROCESSING'
  | 'CONDEMNED';

export interface DockCheckinDto {
  id: string;
  auditId: string;
  blockAuditId: string;
  returnNfeAccessKey?: string;
  physicalStatus: DockPhysicalStatus;
  scaleWeightKg: number;
  measuredTempC: number;
  sanitaryCondition: DockSanitaryCondition;
  vehiclePlate?: string;
  romaneioNumber?: string;
  inspectorName: string;
  notes?: string;
  checkedInAtUtc: string;
}

export interface EmissionFactorEntityDto {
  id: string;
  ncmPrefix: string; // "0702", "0810", "0705", "0201", "0406", "DEFAULT"
  categoryName: string;
  productionCo2ePerKg: number;
  requiresRefrigeration: boolean;
  landfillCo2ePerKg: number;
  compostingCo2ePerKg: number;
  averageWeightPerBoxKg?: number;
  sourceReference: string;
}

export interface TransportEmissionFactorEntityDto {
  id: string;
  code: string;
  description: string;
  co2ePerTonKm: number;
  sourceReference: string;
  active: boolean;
}

export interface FailedFiscalDocumentEntityDto extends FiscalDocumentEntityDto {}

export interface AuditStopWordEntityDto {
  id: string;
  word: string;
  active: boolean;
}

export interface RouteDistanceCacheEntityDto {
  originCep: string;
  originIbgeCode: string;
  destinationCep: string;
  destinationIbgeCode: string;
  originLat: number;
  originLon: number;
  destinationLat: number;
  destinationLon: number;
  distanceKm: number;
  source: 'OSRM';
  createdAt: string;
}

/**
 * Representa um Bloco Completo da Cadeia Documental (Linhagem Fiscal):
 * 1 Nota Fiscal de Saída Pai (FinNFe = 1)
 * ↳ N Notas Fiscais de Devolução Filhas (FinNFe = 4) apontando via ChavesNFeReferenciadas
 * ↳ M Conhecimentos de Transporte (CT-e 57) apontando via ChavesNFe
 * ↳ 1 Entidade Consolidada de Auditoria (AuditEntity + AuditItemEntity[])
 */
export interface FiscalLineageBlock {
  idGuidBlockAudit: string;
  tituloBloco: string;
  parentSaleNfe: Nfe55EntityDto;
  returnNfes: Nfe55EntityDto[];
  freightCtes: Cte57EntityDto[];
  auditDocument: AuditEntityDto;
  routeCache: RouteDistanceCacheEntityDto;
}

