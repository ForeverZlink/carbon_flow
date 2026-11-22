import {
  Devolucao,
  Falha,
  KpiSummaryData,
  NotaFiscalSaidaMock,
  ParametrosSistema,
  Receptor,
  ReceptorAlcancavel,
  Recusa,
  RefusedLoadIncident,
  SeveridadeFalha,
} from '@/types/carbon';
import {
  AuditDiscrepancyFlag,
  AuditItemEntityDto,
  DisposalDestination,
  EmissionFactorEntityDto,
  FiscalLineageBlock,
  NfeActorOwnedDto,
  TransportEmissionFactorEntityDto,
} from '@/types/efEntities';
import {
  clonarParametrosPadrao,
  PARAMETROS_PADRAO,
} from '@/mocks/parametrosMock';
import { RECEPTORES_MOCK } from '@/mocks/receptoresMock';
import {
  criarDevolucaoSuspeitaDemo,
  gerarDevolucoesSeed,
  NOTAS_SAIDA_MOCK,
} from '@/mocks/devolucoesMock';
import {
  AUDIT_STOP_WORDS_SEED,
  EMISSION_FACTORS_SEED,
  FISCAL_LINEAGE_BLOCKS,
  ROUTE_DISTANCE_CACHE_SEED,
  TRANSPORT_EMISSION_FACTORS_SEED,
} from '@/mocks/efChainDataset';
import {
  calcularScoreIntegridade,
  classificarStatusDevolucao,
  isDevolucaoSemLastro,
} from '@/lib/score';
import {
  filtrarReceptoresPorIsocrona,
  getIsocrona,
  IsocronaResult,
} from '@/lib/isocrona';

function resolveApiBaseUrl(): string {
  const raw =
    (import.meta as unknown as { env?: Record<string, string> }).env
      ?.VITE_API_BASE_URL ?? 'http://localhost:5250';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/api/v1')) {
    return trimmed;
  }
  return `${trimmed}/api/v1`;
}

export const API_BASE_URL: string = resolveApiBaseUrl();

export type ApiSourceMode = 'AUTO_DOTNET' | 'FORCE_MOCK';
let apiSourceMode: ApiSourceMode = 'AUTO_DOTNET';
let lastApiCallSucceeded = false;

export function getApiStatus(): {
  baseUrl: string;
  mode: ApiSourceMode;
  connectedToDotNet: boolean;
} {
  return {
    baseUrl: API_BASE_URL,
    mode: apiSourceMode,
    connectedToDotNet: apiSourceMode === 'AUTO_DOTNET' && lastApiCallSucceeded,
  };
}

export function setApiSourceMode(mode: ApiSourceMode): void {
  apiSourceMode = mode;
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
}

async function tryFetchApi<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 2500
): Promise<T | null> {
  if (apiSourceMode === 'FORCE_MOCK') {
    return null;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const response = await fetch(`${API_BASE_URL}${cleanPath}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      return null;
    }
    const text = await response.text();
    if (!text) return null;
    const data = JSON.parse(text) as T;
    lastApiCallSucceeded = true;
    return data;
  } catch {
    lastApiCallSucceeded = false;
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function simulateNetworkDelay(ms = 160): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// NORMALIZADORES DEFENSIVOS (Evitam White Screen com Payloads Reais do C#)
// ============================================================================

const DEFAULT_ACTOR: NfeActorOwnedDto = {
  cnpjCpf: '48921094000172',
  xNome: 'EMPRESA PARTICIPANTE DA OPERACAO',
  cMun: '3550308',
  xMun: 'SAO PAULO',
  uf: 'SP',
  cep: '05316900',
  xPais: 'BRASIL',
};

function normalizeActor(raw: unknown, fallback = DEFAULT_ACTOR): NfeActorOwnedDto {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  return {
    cnpjCpf: String(obj.cnpjCpf ?? obj.CnpjCpf ?? fallback.cnpjCpf),
    xNome: String(obj.xNome ?? obj.XNome ?? fallback.xNome),
    cMun: String(obj.cMun ?? obj.CMun ?? fallback.cMun),
    xMun: String(obj.xMun ?? obj.XMun ?? fallback.xMun),
    uf: String(obj.uf ?? obj.UF ?? fallback.uf),
    cep: String(obj.cep ?? obj.CEP ?? fallback.cep),
    xPais: String(obj.xPais ?? obj.XPais ?? fallback.xPais),
  };
}

/**
 * Converte DiscrepancyFlags vindas do C# (que podem vir como int bitwise 0,1,2,4,
 * string separada por vírgula ou array) sempre para um array seguro AuditDiscrepancyFlag[].
 */
export function normalizeDiscrepancyFlags(
  raw: unknown
): AuditDiscrepancyFlag[] {
  const validFlags: AuditDiscrepancyFlag[] = [
    'None',
    'QuantityExceeded',
    'UnitPriceDivergence',
    'UnitMismatchNormalized',
    'CfopIncoherent',
    'LateReturnWindow',
    'MissingCteEvidence',
  ];

  if (Array.isArray(raw)) {
    const filtered = raw
      .map((item) => String(item))
      .filter((s): s is AuditDiscrepancyFlag =>
        validFlags.includes(s as AuditDiscrepancyFlag)
      );
    return filtered.length > 0 ? filtered : ['None'];
  }

  if (typeof raw === 'number') {
    if (raw === 0) return ['None'];
    const result: AuditDiscrepancyFlag[] = [];
    if (raw & 1) result.push('QuantityExceeded');
    if (raw & 2) result.push('UnitPriceDivergence');
    if (raw & 4) result.push('UnitMismatchNormalized');
    if (raw & 8) result.push('CfopIncoherent');
    if (raw & 16) result.push('LateReturnWindow');
    if (raw & 32) result.push('MissingCteEvidence');
    return result.length > 0 ? result : ['None'];
  }

  if (typeof raw === 'string' && raw.trim() !== '') {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s): s is AuditDiscrepancyFlag =>
        validFlags.includes(s as AuditDiscrepancyFlag)
      );
    return parts.length > 0 ? parts : ['None'];
  }

  return ['None'];
}

function normalizeAuditItem(
  raw: unknown,
  idx: number
): AuditItemEntityDto {
  const fallback = FISCAL_LINEAGE_BLOCKS[0].auditDocument.items[0];
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const embedded = Number(obj.embeddedFoodCo2eKg ?? fallback.embeddedFoodCo2eKg);
  const deadFreight = Number(obj.deadFreightCo2eKg ?? fallback.deadFreightCo2eKg);
  const disposal = Number(obj.disposalCo2eKg ?? fallback.disposalCo2eKg);

  return {
    ...fallback,
    id: String(obj.id ?? `audit-item-${idx}`),
    auditId: String(obj.auditId ?? fallback.auditId),
    originalSaleItemId: String(
      obj.originalSaleItemId ?? fallback.originalSaleItemId
    ),
    returnItemId: String(obj.returnItemId ?? fallback.returnItemId),
    returnNfeNumber: Number(obj.returnNfeNumber ?? fallback.returnNfeNumber),
    returnNfeAccessKey: String(
      obj.returnNfeAccessKey ?? fallback.returnNfeAccessKey
    ),
    ncm: String(obj.ncm ?? fallback.ncm),
    cfop: String(obj.cfop ?? obj.CFOP ?? fallback.cfop ?? '5202'),
    productDescription: String(
      obj.productDescription ?? fallback.productDescription
    ),
    emissionCategoryName: String(
      obj.emissionCategoryName ?? fallback.emissionCategoryName
    ),
    requiresRefrigeration: Boolean(
      obj.requiresRefrigeration ?? fallback.requiresRefrigeration
    ),
    soldQuantity: Number(obj.soldQuantity ?? fallback.soldQuantity),
    soldUnit: String(obj.soldUnit ?? fallback.soldUnit ?? 'KG'),
    returnedQuantity: Number(obj.returnedQuantity ?? fallback.returnedQuantity),
    returnedUnit: String(obj.returnedUnit ?? fallback.returnedUnit ?? 'KG'),
    soldWeightKg: Number(obj.soldWeightKg ?? fallback.soldWeightKg),
    returnedWeightKg: Number(obj.returnedWeightKg ?? fallback.returnedWeightKg),
    physicalLossPercent: Number(
      obj.physicalLossPercent ?? fallback.physicalLossPercent
    ),
    soldUnitPrice: Number(obj.soldUnitPrice ?? fallback.soldUnitPrice),
    returnedUnitPrice: Number(
      obj.returnedUnitPrice ?? fallback.returnedUnitPrice
    ),
    unitPriceDifference: Number(
      obj.unitPriceDifference ?? fallback.unitPriceDifference
    ),
    soldTotalValue: Number(obj.soldTotalValue ?? fallback.soldTotalValue),
    returnedTotalValue: Number(
      obj.returnedTotalValue ?? fallback.returnedTotalValue
    ),
    matchStrategy: 'ExactCodeAndEan',
    discrepancyFlags: normalizeDiscrepancyFlags(obj.discrepancyFlags),
    embeddedFoodCo2eKg: embedded,
    deadFreightCo2eKg: deadFreight,
    disposalCo2eKg: disposal,
    totalCo2eKg: Number(
      obj.totalCo2eKg ?? (embedded + deadFreight + disposal).toFixed(1)
    ),
    disposalDestination: (['Landfill', 'Composting', 'FoodBankDonation', 'DiscountRedirection'].includes(
      String(obj.disposalDestination)
    )
      ? String(obj.disposalDestination)
      : 'Landfill') as DisposalDestination,
    createdAtUtc: String(obj.createdAtUtc ?? new Date().toISOString()),
  };
}

function normalizeLineageBlock(
  raw: unknown,
  idx: number
): FiscalLineageBlock {
  const fallback =
    FISCAL_LINEAGE_BLOCKS[idx % FISCAL_LINEAGE_BLOCKS.length] ??
    FISCAL_LINEAGE_BLOCKS[0];
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const rawParent = (obj.parentSaleNfe as Record<string, unknown>) ?? {};
  const rawAudit = (obj.auditDocument as Record<string, unknown>) ?? {};
  const rawRoute = (obj.routeCache as Record<string, unknown>) ?? {};

  const parentItens = Array.isArray(rawParent.itens) && rawParent.itens.length > 0
    ? rawParent.itens.map((it: unknown, i: number) => {
        const io = (it as Record<string, unknown>) ?? {};
        const fbIt = fallback.parentSaleNfe.itens[0];
        return {
          id: String(io.id ?? `it-p-${i}`),
          nfe55Id: String(io.nfe55Id ?? fallback.parentSaleNfe.id),
          nItem: Number(io.nItem ?? i + 1),
          cProd: String(io.cProd ?? fbIt.cProd),
          ncm: String(io.ncm ?? io.NCM ?? fbIt.ncm),
          xProd: String(io.xProd ?? fbIt.xProd),
          cfop: Number(io.cfop ?? io.CFOP ?? fbIt.cfop),
          uCom: String(io.uCom ?? fbIt.uCom),
          qCom: Number(io.qCom ?? fbIt.qCom),
          vProd: Number(io.vProd ?? fbIt.vProd),
          cEAN: String(io.cEAN ?? fbIt.cEAN),
        };
      })
    : fallback.parentSaleNfe.itens;

  const returnNfes = Array.isArray(obj.returnNfes) && obj.returnNfes.length > 0
    ? obj.returnNfes.map((rn: unknown, rIdx: number) => {
        const ro = (rn as Record<string, unknown>) ?? {};
        const fbRet =
          fallback.returnNfes[rIdx % fallback.returnNfes.length] ??
          fallback.returnNfes[0];
        const retItens =
          Array.isArray(ro.itens) && ro.itens.length > 0
            ? ro.itens.map((it: unknown, i: number) => {
                const io = (it as Record<string, unknown>) ?? {};
                const fbIt = fbRet.itens[0];
                return {
                  id: String(io.id ?? `it-r-${rIdx}-${i}`),
                  nfe55Id: String(ro.id ?? fbRet.id),
                  nItem: Number(io.nItem ?? i + 1),
                  cProd: String(io.cProd ?? fbIt.cProd),
                  ncm: String(io.ncm ?? io.NCM ?? fbIt.ncm),
                  xProd: String(io.xProd ?? fbIt.xProd),
                  cfop: Number(io.cfop ?? io.CFOP ?? fbIt.cfop),
                  uCom: String(io.uCom ?? fbIt.uCom),
                  qCom: Number(io.qCom ?? fbIt.qCom),
                  vProd: Number(io.vProd ?? fbIt.vProd),
                  cEAN: String(io.cEAN ?? fbIt.cEAN),
                };
              })
            : fbRet.itens;

        return {
          ...fbRet,
          id: String(ro.id ?? `${fbRet.id}-${rIdx}`),
          accessKey: String(ro.accessKey ?? fbRet.accessKey),
          nNF: Number(ro.nNF ?? fbRet.nNF),
          natOp: String(ro.natOp ?? fbRet.natOp),
          infCpl: String(ro.infCpl ?? fbRet.infCpl),
          emit: normalizeActor(ro.emit, fbRet.emit),
          dest: normalizeActor(ro.dest, fbRet.dest),
          chavesNFeReferenciadas: Array.isArray(ro.chavesNFeReferenciadas)
            ? ro.chavesNFeReferenciadas.map(String)
            : fbRet.chavesNFeReferenciadas,
          volumes:
            Array.isArray(ro.volumes) && ro.volumes.length > 0
              ? (ro.volumes as typeof fbRet.volumes)
              : fbRet.volumes,
          itens: retItens,
          xmlRaw: String(ro.xmlRaw ?? fbRet.xmlRaw),
        };
      })
    : fallback.returnNfes;

  const freightCtes = Array.isArray(obj.freightCtes)
    ? obj.freightCtes.map((ct: unknown, cIdx: number) => {
        const co = (ct as Record<string, unknown>) ?? {};
        const fbCte = fallback.freightCtes[0];
        return {
          ...fbCte,
          id: String(co.id ?? `cte-${cIdx}`),
          accessKey: String(co.accessKey ?? fbCte.accessKey),
          nCT: Number(co.nCT ?? fbCte.nCT),
          emitNome: String(co.emitNome ?? fbCte.emitNome),
          cMunIni: String(co.cMunIni ?? fbCte.cMunIni),
          xMunIni: String(co.xMunIni ?? co.cMunIni ?? fbCte.xMunIni),
          ufIni: String(co.ufIni ?? fbCte.ufIni),
          cMunFim: String(co.cMunFim ?? fbCte.cMunFim),
          xMunFim: String(co.xMunFim ?? co.cMunFim ?? fbCte.xMunFim),
          ufFim: String(co.ufFim ?? fbCte.ufFim),
          qCargaKg: Number(co.qCargaKg ?? fbCte.qCargaKg),
          vCarga: Number(co.vCarga ?? fbCte.vCarga),
          vTPrest: Number(co.vTPrest ?? fbCte.vTPrest),
          chavesNFe: Array.isArray(co.chavesNFe)
            ? co.chavesNFe.map(String)
            : fbCte.chavesNFe,
        };
      })
    : fallback.freightCtes;

  const auditItems =
    Array.isArray(rawAudit.items) && rawAudit.items.length > 0
      ? rawAudit.items.map(normalizeAuditItem)
      : fallback.auditDocument.items;

  return {
    idGuidBlockAudit: String(
      obj.idGuidBlockAudit ??
        rawAudit.idGuidBlockAudit ??
        fallback.idGuidBlockAudit
    ),
    tituloBloco: String(obj.tituloBloco ?? fallback.tituloBloco),
    routeCache: {
      ...ROUTE_DISTANCE_CACHE_SEED[0],
      originCep: String(
        rawRoute.originCep ?? ROUTE_DISTANCE_CACHE_SEED[0].originCep
      ),
      originIbgeCode: String(
        rawRoute.originIbgeCode ?? ROUTE_DISTANCE_CACHE_SEED[0].originIbgeCode
      ),
      destinationCep: String(
        rawRoute.destinationCep ?? ROUTE_DISTANCE_CACHE_SEED[0].destinationCep
      ),
      destinationIbgeCode: String(
        rawRoute.destinationIbgeCode ??
          ROUTE_DISTANCE_CACHE_SEED[0].destinationIbgeCode
      ),
      originLat: Number(
        rawRoute.originLat ?? ROUTE_DISTANCE_CACHE_SEED[0].originLat
      ),
      originLon: Number(
        rawRoute.originLon ?? ROUTE_DISTANCE_CACHE_SEED[0].originLon
      ),
      destinationLat: Number(
        rawRoute.destinationLat ?? ROUTE_DISTANCE_CACHE_SEED[0].destinationLat
      ),
      destinationLon: Number(
        rawRoute.destinationLon ?? ROUTE_DISTANCE_CACHE_SEED[0].destinationLon
      ),
      distanceKm: Number(
        rawRoute.distanceKm ??
          rawAudit.routeDistanceKm ??
          ROUTE_DISTANCE_CACHE_SEED[0].distanceKm
      ),
      source: 'OSRM',
      createdAt: String(
        rawRoute.createdAt ?? ROUTE_DISTANCE_CACHE_SEED[0].createdAt
      ),
    },
    parentSaleNfe: {
      ...fallback.parentSaleNfe,
      id: String(rawParent.id ?? fallback.parentSaleNfe.id),
      accessKey: String(
        rawParent.accessKey ?? fallback.parentSaleNfe.accessKey
      ),
      nNF: Number(rawParent.nNF ?? fallback.parentSaleNfe.nNF),
      natOp: String(rawParent.natOp ?? fallback.parentSaleNfe.natOp),
      infCpl: String(rawParent.infCpl ?? fallback.parentSaleNfe.infCpl),
      emit: normalizeActor(rawParent.emit, fallback.parentSaleNfe.emit),
      dest: normalizeActor(rawParent.dest, fallback.parentSaleNfe.dest),
      volumes:
        Array.isArray(rawParent.volumes) && rawParent.volumes.length > 0
          ? (rawParent.volumes as typeof fallback.parentSaleNfe.volumes)
          : fallback.parentSaleNfe.volumes,
      itens: parentItens,
      xmlRaw: String(rawParent.xmlRaw ?? fallback.parentSaleNfe.xmlRaw),
    },
    returnNfes,
    freightCtes,
    auditDocument: {
      ...fallback.auditDocument,
      id: String(rawAudit.id ?? fallback.auditDocument.id),
      idGuidBlockAudit: String(
        rawAudit.idGuidBlockAudit ??
          obj.idGuidBlockAudit ??
          fallback.idGuidBlockAudit
      ),
      originMunCode: String(
        rawAudit.originMunCode ?? fallback.auditDocument.originMunCode
      ),
      originMunName: String(
        rawAudit.originMunName ?? fallback.auditDocument.originMunName
      ),
      destinationMunCode: String(
        rawAudit.destinationMunCode ??
          fallback.auditDocument.destinationMunCode
      ),
      destinationMunName: String(
        rawAudit.destinationMunName ??
          fallback.auditDocument.destinationMunName
      ),
      routeDistanceKm: Number(
        rawAudit.routeDistanceKm ?? fallback.auditDocument.routeDistanceKm
      ),
      totalReturnedWeightKg: Number(
        rawAudit.totalReturnedWeightKg ??
          fallback.auditDocument.totalReturnedWeightKg
      ),
      totalFinancialLossBrl: Number(
        rawAudit.totalFinancialLossBrl ??
          fallback.auditDocument.totalFinancialLossBrl
      ),
      totalEmbeddedFoodCo2eKg: Number(
        rawAudit.totalEmbeddedFoodCo2eKg ??
          fallback.auditDocument.totalEmbeddedFoodCo2eKg
      ),
      totalDeadFreightCo2eKg: Number(
        rawAudit.totalDeadFreightCo2eKg ??
          fallback.auditDocument.totalDeadFreightCo2eKg
      ),
      totalDisposalCo2eKg: Number(
        rawAudit.totalDisposalCo2eKg ??
          fallback.auditDocument.totalDisposalCo2eKg
      ),
      totalCo2eKg: Number(
        rawAudit.totalCo2eKg ?? fallback.auditDocument.totalCo2eKg
      ),
      lossReasonCategory: String(
        rawAudit.lossReasonCategory ??
          fallback.auditDocument.lossReasonCategory
      ),
      lossReasonSummary: String(
        rawAudit.lossReasonSummary ?? fallback.auditDocument.lossReasonSummary
      ),
      integrityScore: Number(
        rawAudit.integrityScore ?? fallback.auditDocument.integrityScore
      ),
      unbackedReturnValueBrl: Number(
        rawAudit.unbackedReturnValueBrl ??
          fallback.auditDocument.unbackedReturnValueBrl
      ),
      items: auditItems,
    },
  };
}

function normalizeDevolucao(raw: unknown, idx: number): Devolucao {
  const fallback = devolucoesState[idx % devolucoesState.length] ?? devolucoesState[0];
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const falhas: Falha[] = Array.isArray(obj.falhas)
    ? obj.falhas.map((f: unknown) => {
        const fo = (f as Record<string, unknown>) ?? {};
        const sev = String(fo.severidade ?? 'MEDIA').toUpperCase();
        return {
          regra: String(fo.regra ?? 'R11 MOTIVO_VAGO'),
          severidade: (['CRITICA', 'ALTA', 'MEDIA', 'BAIXA'].includes(sev)
            ? sev
            : 'MEDIA') as SeveridadeFalha,
          descricao: String(fo.descricao ?? 'Inconsistência detectada.'),
          xpath: String(fo.xpath ?? '/nfeProc/NFe/infNFe'),
          encontrado: String(fo.encontrado ?? '—'),
          esperado: String(fo.esperado ?? '—'),
        };
      })
    : [];

  const score =
    typeof obj.score === 'number'
      ? obj.score
      : calcularScoreIntegridade(falhas, parametrosState.pesosScore);

  const status = classificarStatusDevolucao(score, falhas);

  return {
    id: String(obj.id ?? obj.returnNfeId ?? `dev-api-${idx}`),
    numeroNfe: String(obj.numeroNfe ?? obj.nNF ?? fallback.numeroNfe),
    chaveDevolucao: String(
      obj.chaveDevolucao ?? obj.accessKey ?? fallback.chaveDevolucao
    ),
    refNFe: String(obj.refNFe ?? fallback.refNFe),
    clienteCod: String(obj.clienteCod ?? fallback.clienteCod),
    clienteNome: String(
      obj.clienteNome ?? obj.emitenteNome ?? fallback.clienteNome
    ),
    clienteCnpj: String(
      obj.clienteCnpj ?? obj.emitenteCnpj ?? fallback.clienteCnpj
    ),
    cidadeUf: String(obj.cidadeUf ?? fallback.cidadeUf),
    cfop: String(obj.cfop ?? fallback.cfop),
    ncm: String(obj.ncm ?? fallback.ncm),
    itemCod: String(obj.itemCod ?? obj.cProd ?? fallback.itemCod),
    itemNome: String(obj.itemNome ?? obj.xProd ?? fallback.itemNome),
    qtdDevolvidaKg: Number(
      obj.qtdDevolvidaKg ?? obj.returnedWeightKg ?? fallback.qtdDevolvidaKg
    ),
    qtdVendidaOriginalKg: Number(
      obj.qtdVendidaOriginalKg ??
        obj.soldWeightKg ??
        fallback.qtdVendidaOriginalKg
    ),
    valor: Number(obj.valor ?? obj.vProd ?? fallback.valor),
    dhEmi: String(obj.dhEmi ?? obj.issuedAt ?? fallback.dhEmi),
    infCpl: String(obj.infCpl ?? fallback.infCpl),
    xml: String(obj.xml ?? obj.xmlRaw ?? fallback.xml),
    score,
    status,
    falhas,
  };
}

// Estado determinístico em memória (usado como fallback ou modo offline)
let parametrosState: ParametrosSistema = clonarParametrosPadrao();
let devolucoesState: Devolucao[] = gerarDevolucoesSeed(
  parametrosState.pesosScore
);
let lineageBlocksState: FiscalLineageBlock[] = JSON.parse(
  JSON.stringify(FISCAL_LINEAGE_BLOCKS)
) as FiscalLineageBlock[];
let emissionFactorsDbState: EmissionFactorEntityDto[] = JSON.parse(
  JSON.stringify(EMISSION_FACTORS_SEED)
) as EmissionFactorEntityDto[];
let recusasState: Recusa[] = [];
let demoSequenceCounter = 1;

export type DemoSseEventType =
  | 'DEMO_RECUSA_DOCA'
  | 'DEMO_DEVOLUCAO_SUSPEITA'
  | 'PARAMETROS_ATUALIZADOS';

export interface DemoRecusaEventDetail {
  recusa: Recusa;
  incident: RefusedLoadIncident;
  receptorRecomendado: ReceptorAlcancavel;
  descontoSugeridoPct: number;
  caixasEstimadas: number;
}

class CarbonEventBus extends EventTarget {
  private sseSource: EventSource | null = null;

  emit<T>(type: DemoSseEventType, detail: T) {
    this.dispatchEvent(new CustomEvent<T>(type, { detail }));
  }

  connectSseStream() {
    if (typeof window === 'undefined' || this.sseSource) return;
    try {
      const source = new EventSource(`${API_BASE_URL}/dock-refusals/stream`);
      source.addEventListener('DEMO_RECUSA_DOCA', (evt) => {
        try {
          const data = JSON.parse(
            (evt as MessageEvent).data
          ) as DemoRecusaEventDetail;
          if (data && data.incident && data.receptorRecomendado) {
            this.emit('DEMO_RECUSA_DOCA', data);
          }
        } catch {
          // Ignora payload malformado
        }
      });
      source.onerror = () => {
        source.close();
        this.sseSource = null;
      };
      this.sseSource = source;
    } catch {
      this.sseSource = null;
    }
  }
}

export const carbonEventBus = new CarbonEventBus();

// ============================================================================
// GRUPO A — GET /api/v1/dashboard/kpis
// ============================================================================

export async function obterDashboardKpis(): Promise<Partial<KpiSummaryData> | null> {
  const raw = await tryFetchApi<Record<string, unknown>>('/dashboard/kpis');
  if (!raw || typeof raw !== 'object') return null;

  // Se o banco real ainda estiver zerado (0 NF-es), mantém os valores demonstrativos
  // mas sinaliza que a API .NET respondeu
  const totalNfe = Number(raw.totalNfeCount ?? 0);
  const prej = Number(raw.prejuizoTotalBRL ?? 0);
  if (totalNfe === 0 && prej === 0) {
    return null;
  }

  return {
    prejuizoTotalBRL: Number(raw.prejuizoTotalBRL ?? 248920),
    valorDevolvidoSemLastroBrl: Number(
      raw.valorDevolvidoSemLastroBrl ?? 341280.5
    ),
    devolucoesSemLastroCount: Number(raw.devolucoesSemLastroCount ?? 26),
    toneladasAlimentoPerdido: Number(raw.toneladasAlimentoPerdido ?? 48.8),
    taxaDevolucaoMediaPct: Number(raw.taxaDevolucaoMediaPct ?? 11.4),
    emissaoIncorridaEvitavelTon: Number(
      raw.emissaoIncorridaEvitavelTon ?? 54.6
    ),
    emissaoEmbutidaDesperdicadaTon: Number(
      raw.emissaoEmbutidaDesperdicadaTon ?? 94.0
    ),
  };
}

// ============================================================================
// GRUPO B.1 & B.3 — GET /api/v1/audits/lineage-blocks & PATCH destination
// ============================================================================

export async function listarLineageBlocks(): Promise<FiscalLineageBlock[]> {
  const fromApi = await tryFetchApi<unknown[]>('/audits/lineage-blocks');
  if (fromApi && Array.isArray(fromApi) && fromApi.length > 0) {
    const normalized = fromApi.map(normalizeLineageBlock);
    lineageBlocksState = normalized;
    return normalized;
  }
  await simulateNetworkDelay(150);
  return [...lineageBlocksState];
}

export async function atualizarDestinoAuditItem(
  auditItemId: string,
  disposalDestination: DisposalDestination,
  usabilityPercent = 85,
  targetLocationId?: string
): Promise<FiscalLineageBlock | null> {
  const fromApi = await tryFetchApi<unknown>(
    `/audits/items/${encodeURIComponent(auditItemId)}/destination`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        disposalDestination,
        usabilityPercent,
        targetLocationId,
      }),
    }
  );
  if (fromApi && typeof fromApi === 'object') {
    const normalized = normalizeLineageBlock(fromApi, 0);
    lineageBlocksState = lineageBlocksState.map((b) =>
      b.idGuidBlockAudit === normalized.idGuidBlockAudit ? normalized : b
    );
    return normalized;
  }

  await simulateNetworkDelay(140);
  return null;
}

// ============================================================================
// GRUPO B.2 — GET /api/v1/audits/returns & GET /api/v1/audits/returns/{id}
// ============================================================================

export interface FiltroDevolucoes {
  severidade?: 'ALL' | SeveridadeFalha;
  clienteCod?: string;
  regra?: string;
  valorMin?: number;
  valorMax?: number;
  busca?: string;
  page?: number;
  pageSize?: number;
}

export interface ResumoAuditoriaIntegridade {
  totalAuditadas: number;
  valorDevolvidoSemLastroBrl: number;
  devolucoesSemLastroCount: number;
  percentualComSuspeita: number;
  scoreMedio: number;
}

function recalcularScoresComParametrosAtuais(): void {
  devolucoesState = devolucoesState.map((dev) => {
    const novoScore = calcularScoreIntegridade(
      dev.falhas,
      parametrosState.pesosScore
    );
    const novoStatus = classificarStatusDevolucao(novoScore, dev.falhas);
    return {
      ...dev,
      score: novoScore,
      status: novoStatus,
    };
  });
}

export async function listarDevolucoes(
  filtros?: FiltroDevolucoes
): Promise<Devolucao[]> {
  const params = new URLSearchParams();
  if (filtros?.severidade && filtros.severidade !== 'ALL')
    params.set('severidade', filtros.severidade);
  if (filtros?.clienteCod && filtros.clienteCod !== 'ALL')
    params.set('clienteCod', filtros.clienteCod);
  if (filtros?.regra && filtros.regra !== 'ALL')
    params.set('regra', filtros.regra);
  if (filtros?.valorMin !== undefined)
    params.set('valorMin', String(filtros.valorMin));
  if (filtros?.valorMax !== undefined)
    params.set('valorMax', String(filtros.valorMax));
  if (filtros?.busca) params.set('busca', filtros.busca);
  params.set('page', String(filtros?.page ?? 1));
  params.set('pageSize', String(Math.min(100, filtros?.pageSize ?? 60)));

  const fromApi = await tryFetchApi<unknown>(
    `/audits/returns?${params.toString()}`
  );

  if (fromApi) {
    const rawList = Array.isArray(fromApi)
      ? fromApi
      : Array.isArray((fromApi as { items?: unknown[] }).items)
      ? (fromApi as { items: unknown[] }).items
      : [];

    if (rawList.length > 0) {
      return rawList.map(normalizeDevolucao);
    }
  }

  await simulateNetworkDelay(160);
  recalcularScoresComParametrosAtuais();

  if (!filtros) return [...devolucoesState];

  return devolucoesState.filter((d) => {
    if (filtros.severidade && filtros.severidade !== 'ALL') {
      const temSeveridade = d.falhas.some(
        (f) => f.severidade === filtros.severidade
      );
      if (!temSeveridade) return false;
    }

    if (filtros.clienteCod && filtros.clienteCod !== 'ALL') {
      if (d.clienteCod !== filtros.clienteCod) return false;
    }

    if (filtros.regra && filtros.regra !== 'ALL') {
      const temRegra = d.falhas.some((f) => f.regra.startsWith(filtros.regra!));
      if (!temRegra) return false;
    }

    if (filtros.valorMin !== undefined && d.valor < filtros.valorMin) {
      return false;
    }

    if (filtros.valorMax !== undefined && d.valor > filtros.valorMax) {
      return false;
    }

    if (filtros.busca && filtros.busca.trim() !== '') {
      const q = filtros.busca.toLowerCase().trim();
      const match =
        d.numeroNfe.toLowerCase().includes(q) ||
        d.chaveDevolucao.includes(q) ||
        d.refNFe.includes(q) ||
        d.clienteNome.toLowerCase().includes(q) ||
        d.clienteCod.toLowerCase().includes(q) ||
        d.itemNome.toLowerCase().includes(q);
      if (!match) return false;
    }

    return true;
  });
}

export async function inspecionarDevolucaoPorId(
  returnNfeId: string
): Promise<Devolucao | null> {
  const fromApi = await tryFetchApi<unknown>(
    `/audits/returns/${encodeURIComponent(returnNfeId)}`
  );
  if (fromApi && typeof fromApi === 'object') {
    return normalizeDevolucao(fromApi, 0);
  }

  await simulateNetworkDelay(130);
  return devolucoesState.find((d) => d.id === returnNfeId) ?? null;
}

export async function obterResumoAuditoria(): Promise<ResumoAuditoriaIntegridade> {
  await simulateNetworkDelay(140);
  recalcularScoresComParametrosAtuais();

  const totalAuditadas = devolucoesState.length;
  const semLastroList = devolucoesState.filter((d) =>
    isDevolucaoSemLastro(d.falhas)
  );
  const valorDevolvidoSemLastroBrl = semLastroList.reduce(
    (acc, d) => acc + d.valor,
    0
  );
  const comSuspeitaCount = devolucoesState.filter(
    (d) => d.status !== 'OK'
  ).length;
  const somaScores = devolucoesState.reduce((acc, d) => acc + d.score, 0);

  return {
    totalAuditadas,
    valorDevolvidoSemLastroBrl: Number(valorDevolvidoSemLastroBrl.toFixed(2)),
    devolucoesSemLastroCount: semLastroList.length,
    percentualComSuspeita:
      totalAuditadas > 0
        ? Number(((comSuspeitaCount / totalAuditadas) * 100).toFixed(1))
        : 0,
    scoreMedio:
      totalAuditadas > 0 ? Math.round(somaScores / totalAuditadas) : 100,
  };
}

export async function injetarDevolucaoSuspeita(): Promise<Devolucao> {
  await simulateNetworkDelay(200);
  const nova = criarDevolucaoSuspeitaDemo(
    demoSequenceCounter++,
    parametrosState.pesosScore
  );
  devolucoesState = [nova, ...devolucoesState];
  carbonEventBus.emit('DEMO_DEVOLUCAO_SUSPEITA', nova);
  return nova;
}

// ============================================================================
// GRUPO C.1 & C.2 — GET /api/v1/nfe-saida/by-key/{accessKey44} & POST /api/v1/dock-refusals
// ============================================================================

export async function listarNotasSaida(): Promise<NotaFiscalSaidaMock[]> {
  await simulateNetworkDelay(120);
  return [...NOTAS_SAIDA_MOCK];
}

export async function buscarNotaSaidaPorChave(
  chave44: string
): Promise<NotaFiscalSaidaMock | null> {
  const limpo = chave44.replace(/\D/g, '');
  const fromApi = await tryFetchApi<Record<string, unknown>>(
    `/nfe-saida/by-key/${encodeURIComponent(limpo)}`
  );

  if (
    fromApi &&
    typeof fromApi === 'object' &&
    Array.isArray(fromApi.itens) &&
    fromApi.itens.length > 0
  ) {
    const fb = NOTAS_SAIDA_MOCK[0];
    return {
      chave: String(fromApi.chave ?? fromApi.accessKey ?? limpo),
      numero: String(fromApi.numero ?? fromApi.nNF ?? fb.numero),
      serie: String(fromApi.serie ?? '001'),
      dhEmi: String(fromApi.dhEmi ?? new Date().toISOString()),
      clienteCod: String(fromApi.clienteCod ?? fb.clienteCod),
      clienteNome: String(fromApi.clienteNome ?? fb.clienteNome),
      clienteCnpj: String(fromApi.clienteCnpj ?? fb.clienteCnpj),
      cidadeUf: String(fromApi.cidadeUf ?? fb.cidadeUf),
      docaLat: Number(fromApi.docaLat ?? fromApi.destinationLat ?? fb.docaLat),
      docaLng: Number(fromApi.docaLng ?? fromApi.destinationLon ?? fb.docaLng),
      distanciaRotaKm: Number(
        fromApi.distanciaRotaKm ?? fromApi.distanceKm ?? fb.distanciaRotaKm
      ),
      itens: fromApi.itens.map((it: unknown) => {
        const io = (it as Record<string, unknown>) ?? {};
        const qCom = Number(io.qtdEnviadaKg ?? io.qCom ?? 500);
        const vProd = Number(io.vProd ?? qCom * 16.5);
        return {
          cProd: String(io.cProd ?? 'ITM-0810'),
          xProd: String(io.xProd ?? 'Produto Perecível'),
          ncm: String(io.ncm ?? io.NCM ?? '0810.10.00'),
          qtdEnviadaKg: qCom,
          valorUnitBrl: Number(
            io.valorUnitBrl ?? (qCom > 0 ? (vProd / qCom).toFixed(2) : 16.5)
          ),
          tempIdealC: Number(io.tempIdealC ?? 4),
        };
      }),
    };
  }

  await simulateNetworkDelay(160);
  const encontrada = NOTAS_SAIDA_MOCK.find((nf) => nf.chave === limpo);
  if (encontrada) return encontrada;

  if (limpo.length === 44) {
    const numeroExtraido = limpo.slice(25, 34);
    return {
      chave: limpo,
      numero: `${numeroExtraido.slice(0, 3)}.${numeroExtraido.slice(3, 6)}.${numeroExtraido.slice(6)}`,
      serie: limpo.slice(22, 25),
      dhEmi: new Date().toISOString(),
      clienteCod: 'CLI-00104',
      clienteNome: 'Supermercados Bandeirantes Campinas S.A.',
      clienteCnpj: '61412890000148',
      cidadeUf: 'Campinas - SP',
      docaLat: -22.9099,
      docaLng: -47.0626,
      distanciaRotaKm: 98,
      itens: [
        {
          cProd: 'ITM-0810',
          xProd: 'Morango Fresco Bandeja 250g (Caixa 12 un)',
          ncm: '0810.10.00',
          qtdEnviadaKg: 600,
          valorUnitBrl: 16.5,
          tempIdealC: 4,
        },
        {
          cProd: 'ITM-0705',
          xProd: 'Mix Alface Americana & Rúcula Hidropônica Lavada',
          ncm: '0705.11.00',
          qtdEnviadaKg: 450,
          valorUnitBrl: 8.2,
          tempIdealC: 4,
        },
      ],
    };
  }

  return null;
}

export async function registrarRecusaDoca(
  input: Omit<Recusa, 'id' | 'criadoEm'>
): Promise<DemoRecusaEventDetail> {
  // Envia para o endpoint C# POST /api/v1/dock-refusals
  const apiResult = await tryFetchApi<Record<string, unknown>>(
    '/dock-refusals',
    {
      method: 'POST',
      body: JSON.stringify({
        nfSaidaChave: input.nfSaidaChave,
        itens: input.itens.map((i) => ({ cProd: i.cProd, qtdKg: i.qtdKg })),
        motivo: input.motivo,
        tempC: input.tempC,
        observacao: input.observacao,
      }),
    }
  );

  // Mesmo se a API C# responder um DTO parcial, garantimos todos os campos necessários para a UI
  if (!apiResult) {
    await simulateNetworkDelay(220);
  }

  const novaRecusa: Recusa = {
    ...input,
    id: String(apiResult?.id ?? `recusa-${Date.now()}`),
    criadoEm: new Date().toISOString(),
  };
  recusasState = [novaRecusa, ...recusasState];

  const itemPrincipal = novaRecusa.itens[0] ?? {
    cProd: 'ITM-0810',
    xProd: 'Morango Fresco Bandeja 250g',
    ncm: '0810.10.00',
    qtdKg: 126,
    valorUnitBrl: 16.5,
  };

  const pesoTotalRecusadoKg = novaRecusa.itens.reduce(
    (acc, it) => acc + it.qtdKg,
    0
  );

  const ncmParam =
    parametrosState.fatoresNcm.find((f) => f.ncm === itemPrincipal.ncm) ??
    parametrosState.fatoresNcm[0];

  const valorTotalBrl = novaRecusa.itens.reduce(
    (acc, it) =>
      acc + it.qtdKg * (it.valorUnitBrl ?? ncmParam.precoReferenciaBrlKg),
    0
  );

  const distanciaKm = novaRecusa.distanciaKm ?? 98;
  const deadFreightBrl = Math.round(
    (pesoTotalRecusadoKg / 1000) *
      distanciaKm *
      2 *
      parametrosState.custoKmFreteMortoBrlPorTon.valor +
      260
  );

  const transportCo2eKg = Number(
    (
      (pesoTotalRecusadoKg / 1000) *
      distanciaKm *
      2 *
      parametrosState.dieselRefrigeradoKgCo2ePorTkm.valor
    ).toFixed(1)
  );
  const productionCo2eKg = Number(
    (pesoTotalRecusadoKg * ncmParam.fatorProducaoKgCo2ePorKg).toFixed(1)
  );
  const landfillMethaneCo2eKg = Number(
    (
      pesoTotalRecusadoKg * parametrosState.fatorMetanoAterroKgCo2ePorKg.valor
    ).toFixed(1)
  );

  const classificacaoMap: Record<
    string,
    RefusedLoadIncident['aiClassification']
  > = {
    DOCK_DELAY: 'DOCK_DELAY',
    COLD_CHAIN_BREAK: 'COLD_CHAIN_BREAK',
    PHYSICAL_DAMAGE: 'PHYSICAL_DAMAGE',
    COMMERCIAL_ERROR: 'COMMERCIAL_ERROR',
  };

  const aiClass = classificacaoMap[novaRecusa.motivo] ?? 'DOCK_DELAY';
  const suggestedUsabilityPercent =
    novaRecusa.tempC > ncmParam.tempReferenciaC + 6
      ? 65
      : aiClass === 'DOCK_DELAY'
      ? 90
      : 80;

  const incident: RefusedLoadIncident = {
    id: `inc-live-${Date.now()}`,
    source: 'MANUAL_DOCK',
    nfeNumber: novaRecusa.nfSaidaNumero ?? '000.118.420',
    accessKey: novaRecusa.nfSaidaChave,
    clientName:
      novaRecusa.clienteNome ??
      'Supermercados Bandeirantes Campinas (CLI-00104)',
    clientId: novaRecusa.clienteCod ?? 'CLI-00104',
    routeDistanceKm: distanciaKm,
    ncm: itemPrincipal.ncm ?? ncmParam.ncm,
    productName: itemPrincipal.xProd ?? ncmParam.produto,
    refusedWeightKg: pesoTotalRecusadoKg,
    loadValueBrl: Number(valorTotalBrl.toFixed(2)),
    deadFreightBrl,
    infCplRaw:
      novaRecusa.observacao ||
      `RECUSA DOCA (${novaRecusa.motivo}): ${pesoTotalRecusadoKg} KG DE ${(
        itemPrincipal.xProd ?? ncmParam.produto
      ).toUpperCase()} — TEMP AFERIDA ${novaRecusa.tempC}°C.`,
    aiClassification: aiClass,
    suggestedUsabilityPercent,
    tempC: novaRecusa.tempC,
    elapsedHours: novaRecusa.horasDecorridas ?? 2.2,
    docaLat: novaRecusa.docaLat,
    docaLng: novaRecusa.docaLng,
    emissions: {
      transportCo2eKg,
      productionCo2eKg,
      landfillMethaneCo2eKg,
    },
    status: 'PENDING',
  };

  const alcancaveis = filtrarReceptoresPorIsocrona(
    novaRecusa.docaLat,
    novaRecusa.docaLng,
    RECEPTORES_MOCK,
    180,
    parametrosState.velocidadeMediaUrbanaKmh.valor
  );

  const receptorRecomendado =
    alcancaveis.find((r) => r.tipo === 'ATACAREJO') ?? alcancaveis[0];

  const detail: DemoRecusaEventDetail = {
    recusa: novaRecusa,
    incident,
    receptorRecomendado,
    descontoSugeridoPct: 35,
    caixasEstimadas: Math.max(1, Math.round(pesoTotalRecusadoKg / 3)),
  };

  carbonEventBus.emit('DEMO_RECUSA_DOCA', detail);
  return detail;
}

// ============================================================================
// GRUPO D — GET /api/v1/map/isochrone
// ============================================================================

export async function obterIsocronaEReceptores(
  lat: number,
  lng: number,
  minutosJanela: number,
  ncm = '0810',
  tempAtualC = 11.5,
  horasDecorridas = 3.5
): Promise<{
  isocrona: IsocronaResult;
  receptores: ReceptorAlcancavel[];
  todosReceptores: Receptor[];
}> {
  const qs = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    ncm,
    tempAtualC: String(tempAtualC),
    horasDecorridas: String(horasDecorridas),
  });
  await tryFetchApi<unknown>(`/map/isochrone?${qs.toString()}`);

  const vel = parametrosState.velocidadeMediaUrbanaKmh.valor;
  const isocrona = getIsocrona(lat, lng, minutosJanela, vel);
  const receptores = filtrarReceptoresPorIsocrona(
    lat,
    lng,
    RECEPTORES_MOCK,
    minutosJanela,
    vel
  );

  return {
    isocrona,
    receptores,
    todosReceptores: RECEPTORES_MOCK,
  };
}

// ============================================================================
// GRUPO E — GET /api/v1/parameters & PUT /api/v1/parameters/emission-factors/{id}
// ============================================================================

export interface ParametrosBackendPayload {
  emissionFactors: EmissionFactorEntityDto[];
  transportEmissionFactors: TransportEmissionFactorEntityDto[];
  auditStopWords: string[];
}

export async function obterParametrosBackend(): Promise<ParametrosBackendPayload> {
  const fromApi = await tryFetchApi<Record<string, unknown>>('/parameters');
  if (fromApi && typeof fromApi === 'object') {
    const rawFactors = Array.isArray(fromApi.emissionFactors)
      ? fromApi.emissionFactors
      : [];
    const rawStopWords = Array.isArray(fromApi.auditStopWords)
      ? fromApi.auditStopWords
      : [];

    // C# retorna AuditStopWordEntity[] ({ id, word, active }) ou string[] — normaliza sempre p/ string[]!
    const normalizedStopWords: string[] =
      rawStopWords.length > 0
        ? rawStopWords.map((item: unknown) => {
            if (typeof item === 'string') return item;
            if (item && typeof item === 'object') {
              const obj = item as Record<string, unknown>;
              return String(obj.word ?? obj.Word ?? '');
            }
            return '';
          }).filter(Boolean)
        : AUDIT_STOP_WORDS_SEED;

    if (rawFactors.length > 0) {
      emissionFactorsDbState = rawFactors.map((f: unknown, i: number) => {
        const fo = (f as Record<string, unknown>) ?? {};
        const fb = EMISSION_FACTORS_SEED[i % EMISSION_FACTORS_SEED.length];
        return {
          id: String(fo.id ?? fb.id),
          ncmPrefix: String(fo.ncmPrefix ?? fb.ncmPrefix),
          categoryName: String(fo.categoryName ?? fb.categoryName),
          productionCo2ePerKg: Number(
            fo.productionCo2ePerKg ?? fb.productionCo2ePerKg
          ),
          requiresRefrigeration: Boolean(
            fo.requiresRefrigeration ?? fb.requiresRefrigeration
          ),
          landfillCo2ePerKg: Number(
            fo.landfillCo2ePerKg ?? fb.landfillCo2ePerKg
          ),
          compostingCo2ePerKg: Number(
            fo.compostingCo2ePerKg ?? fb.compostingCo2ePerKg
          ),
          averageWeightPerBoxKg: Number(
            fo.averageWeightPerBoxKg ?? fb.averageWeightPerBoxKg ?? 10
          ),
          sourceReference: String(fo.sourceReference ?? fb.sourceReference),
        };
      });
    }

    return {
      emissionFactors: emissionFactorsDbState,
      transportEmissionFactors: TRANSPORT_EMISSION_FACTORS_SEED,
      auditStopWords: normalizedStopWords,
    };
  }

  await simulateNetworkDelay(130);
  return {
    emissionFactors: emissionFactorsDbState,
    transportEmissionFactors: TRANSPORT_EMISSION_FACTORS_SEED,
    auditStopWords: AUDIT_STOP_WORDS_SEED,
  };
}

export async function atualizarEmissionFactorBackend(
  id: string,
  dto: EmissionFactorEntityDto
): Promise<EmissionFactorEntityDto> {
  await tryFetchApi<unknown>(
    `/parameters/emission-factors/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(dto),
    }
  );

  emissionFactorsDbState = emissionFactorsDbState.map((f) =>
    f.id === id ? dto : f
  );
  return dto;
}

export async function obterParametrosSistema(): Promise<ParametrosSistema> {
  await simulateNetworkDelay(120);
  return JSON.parse(JSON.stringify(parametrosState)) as ParametrosSistema;
}

export function obterParametrosSincrono(): ParametrosSistema {
  return parametrosState;
}

export async function salvarParametrosSistema(
  novos: ParametrosSistema
): Promise<ParametrosSistema> {
  await simulateNetworkDelay(150);
  parametrosState = JSON.parse(JSON.stringify(novos)) as ParametrosSistema;
  recalcularScoresComParametrosAtuais();
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return parametrosState;
}

export async function restaurarParametrosPadrao(): Promise<ParametrosSistema> {
  await simulateNetworkDelay(150);
  parametrosState = clonarParametrosPadrao();
  emissionFactorsDbState = JSON.parse(
    JSON.stringify(EMISSION_FACTORS_SEED)
  ) as EmissionFactorEntityDto[];
  recalcularScoresComParametrosAtuais();
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return parametrosState;
}

export { PARAMETROS_PADRAO, NOTAS_SAIDA_MOCK };
