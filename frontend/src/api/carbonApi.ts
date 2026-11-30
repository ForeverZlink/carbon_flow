import {
  AiIncidentClassification,
  Devolucao,
  Falha,
  NotaFiscalSaidaMock,
  ParametrosSistema,
  Receptor,
  ReceptorAlcancavel,
  Recusa,
  RefusedLoadIncident,
  SeveridadeFalha,
  StatusIntegridadeDevolucao,
  TipoReceptor,
} from '@/types/carbon';
import {
  AuditDiscrepancyFlag,
  AuditItemEntityDto,
  AuditStopWordEntityDto,
  Cte57EntityDto,
  DisposalDestination,
  DockCheckinDto,
  DockPhysicalStatus,
  DockSanitaryCondition,
  EmissionFactorEntityDto,
  FiscalLineageBlock,
  ItemMatchStrategy,
  Nfe55EntityDto,
  NfeActorOwnedDto,
  NfeItemEntityDto,
  NfeVolEntityDto,
  ProcessingStatus,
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
import {
  calcularVidaUtilRestante,
  CalculoVidaUtilOutput,
} from '@/lib/vidaUtil';

// ============================================================================
// CONFIGURAÇÃO DE FONTE DE DADOS (API REAL vs MOCK LOCAL) & URL BASE
// ============================================================================

const STORAGE_MODE_KEY = 'carbonEngine.dataSourceMode';
const STORAGE_URL_KEY = 'carbonEngine.apiBaseUrl';

export type ApiSourceMode = 'API' | 'MOCK';
export type ApiConnectionState = 'idle' | 'checking' | 'online' | 'error';

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://localhost:5250/api/v1';
  if (trimmed.endsWith('/api/v1')) return trimmed;
  return `${trimmed}/api/v1`;
}

function resolveDefaultApiBaseUrl(): string {
  const envUrl =
    (import.meta as unknown as { env?: Record<string, string> }).env
      ?.VITE_API_BASE_URL ?? 'http://localhost:5250';
  return normalizeBaseUrl(envUrl);
}

function readStoredMode(): ApiSourceMode {
  if (typeof window === 'undefined') return 'API';
  const saved = window.localStorage.getItem(STORAGE_MODE_KEY);
  if (saved === 'API' || saved === 'MOCK') return saved;
  return 'API';
}

function readStoredBaseUrl(): string {
  if (typeof window === 'undefined') return resolveDefaultApiBaseUrl();
  const saved = window.localStorage.getItem(STORAGE_URL_KEY);
  if (saved && saved.trim()) return normalizeBaseUrl(saved);
  return resolveDefaultApiBaseUrl();
}

export const DEFAULT_API_BASE_URL: string = resolveDefaultApiBaseUrl();

let apiBaseUrl: string = readStoredBaseUrl();
let apiSourceMode: ApiSourceMode = readStoredMode();
let connectionState: ApiConnectionState = 'idle';
let lastApiError: string | null = null;
let lastCheckedAt: string | null = null;

export interface ApiStatusSnapshot {
  baseUrl: string;
  mode: ApiSourceMode;
  connectionState: ApiConnectionState;
  connectedToDotNet: boolean;
  lastError: string | null;
  lastCheckedAt: string | null;
}

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

export function getApiSourceMode(): ApiSourceMode {
  return apiSourceMode;
}

export function getApiStatus(): ApiStatusSnapshot {
  return {
    baseUrl: apiBaseUrl,
    mode: apiSourceMode,
    connectionState,
    connectedToDotNet: apiSourceMode === 'API' && connectionState === 'online',
    lastError: lastApiError,
    lastCheckedAt,
  };
}

export function setApiSourceMode(mode: ApiSourceMode): void {
  apiSourceMode = mode;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_MODE_KEY, mode);
  }
  if (mode === 'MOCK') {
    carbonEventBus.disconnectSseStream();
    lastApiError = null;
  } else {
    carbonEventBus.connectSseStream();
  }
  carbonEventBus.emit('DATA_SOURCE_CHANGED', getApiStatus());
}

export function setApiBaseUrl(rawUrl: string): string {
  apiBaseUrl = normalizeBaseUrl(rawUrl);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_URL_KEY, apiBaseUrl);
  }
  connectionState = 'idle';
  lastApiError = null;
  if (apiSourceMode === 'API') {
    carbonEventBus.disconnectSseStream();
    carbonEventBus.connectSseStream();
  }
  carbonEventBus.emit('DATA_SOURCE_CHANGED', getApiStatus());
  return apiBaseUrl;
}

export function resetApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_URL_KEY);
  }
  return setApiBaseUrl(DEFAULT_API_BASE_URL);
}

// ============================================================================
// ERRO ESTRUTURADO DA API (RFC 7807 ProblemDetails / ValidationProblem)
// ============================================================================

export class ApiError extends Error {
  status: number;
  title: string;
  detail: string;
  validationErrors?: Record<string, string[]>;

  constructor(params: {
    status: number;
    title: string;
    detail: string;
    validationErrors?: Record<string, string[]>;
  }) {
    super(params.detail || params.title);
    this.name = 'ApiError';
    this.status = params.status;
    this.title = params.title;
    this.detail = params.detail;
    this.validationErrors = params.validationErrors;
  }
}

export function formatApiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.validationErrors) {
      const firstMessages = Object.values(err.validationErrors)
        .flat()
        .filter(Boolean);
      if (firstMessages.length > 0) {
        return firstMessages.join(' ');
      }
    }
    return err.detail || err.title;
  }
  if (err instanceof Error) return err.message;
  return 'Erro inesperado ao comunicar com a API.';
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let title = `Erro HTTP ${response.status}`;
  let detail = response.statusText || 'Falha na requisição à API.';
  let validationErrors: Record<string, string[]> | undefined;

  try {
    const text = await response.text();
    if (text) {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (typeof parsed.title === 'string') title = parsed.title;
      if (typeof parsed.detail === 'string') detail = parsed.detail;
      else if (typeof parsed.error === 'string') detail = parsed.error;
      else if (typeof parsed.message === 'string') detail = parsed.message;

      if (parsed.errors && typeof parsed.errors === 'object') {
        validationErrors = parsed.errors as Record<string, string[]>;
        const flat = Object.values(validationErrors).flat().filter(Boolean);
        if (flat.length > 0 && detail === (response.statusText || 'Falha na requisição à API.')) {
          detail = flat.join(' ');
        }
      }
    }
  } catch {
    // Mantém fallback padrão
  }

  return new ApiError({
    status: response.status,
    title,
    detail,
    validationErrors,
  });
}

// ============================================================================
// ASSINATURA HMAC-SHA256 (WEB CRYPTO NATIVO — ZERO DEPENDÊNCIAS EXTERNAS)
// ============================================================================

const DEFAULT_HMAC_SECRET = 'carbonflow-hmac-secret-2026-v1';

function resolveHmacSecret(): string {
  const envSecret = (
    import.meta as unknown as { env?: Record<string, string> }
  ).env?.VITE_HMAC_SECRET;
  return envSecret && envSecret.trim() ? envSecret.trim() : DEFAULT_HMAC_SECRET;
}

let cachedCryptoKey: { secret: string; key: CryptoKey } | null = null;

async function getHmacCryptoKey(secret: string): Promise<CryptoKey> {
  if (cachedCryptoKey && cachedCryptoKey.secret === secret) {
    return cachedCryptoKey.key;
  }
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  cachedCryptoKey = { secret, key };
  return key;
}

function extractPathname(fullUrl: string): string {
  try {
    return new URL(fullUrl).pathname;
  } catch {
    const withoutQuery = fullUrl.split('?')[0] ?? '/';
    return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  }
}

function extractPathAndQuery(fullUrl: string): string {
  try {
    const parsed = new URL(fullUrl, 'http://localhost');
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return fullUrl.startsWith('/') ? fullUrl : `/${fullUrl}`;
  }
}

function generateRequestNonce(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function computeSha256Hex(rawText: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(rawText)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface HmacSignatureOptions {
  nonce?: string;
  bodySha256?: string;
  secretOverride?: string;
}

export async function computeHmacSignature(
  method: string,
  pathAndQuery: string,
  timestampSec?: string | number,
  optionsOrSecret?: string | HmacSignatureOptions
): Promise<{ timestamp: string; signature: string }> {
  const ts = String(timestampSec ?? Math.floor(Date.now() / 1000)).trim();
  const cleanMethod = (method || 'GET').trim().toUpperCase();
  const cleanPath = pathAndQuery.trim() || '/';

  const opts: HmacSignatureOptions =
    typeof optionsOrSecret === 'string'
      ? { secretOverride: optionsOrSecret }
      : (optionsOrSecret ?? {});

  const cleanNonce = opts.nonce?.trim() ?? '';
  const cleanBodyHash = opts.bodySha256?.trim().toLowerCase() ?? '';

  const payload =
    cleanNonce.length === 0 && cleanBodyHash.length === 0
      ? `${cleanMethod}\n${cleanPath}\n${ts}`
      : `${cleanMethod}\n${cleanPath}\n${ts}\n${cleanNonce}\n${cleanBodyHash}`;

  const secret = opts.secretOverride ?? resolveHmacSecret();
  const key = await getHmacCryptoKey(secret);
  const sigBuffer = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payload)
  );
  const signature = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return { timestamp: ts, signature };
}

async function buildHmacHeaders(
  method: string,
  fullUrl: string,
  rawJsonBody?: string
): Promise<Record<string, string>> {
  const pathAndQuery = extractPathAndQuery(fullUrl);
  const nonce = generateRequestNonce();
  const bodySha256 =
    typeof rawJsonBody === 'string'
      ? await computeSha256Hex(rawJsonBody)
      : undefined;

  const { timestamp, signature } = await computeHmacSignature(
    method,
    pathAndQuery,
    undefined,
    { nonce, bodySha256 }
  );

  const headers: Record<string, string> = {
    'X-Timestamp': timestamp,
    'X-Nonce': nonce,
    'X-Signature': signature,
  };
  if (bodySha256) {
    headers['X-Content-Sha256'] = bodySha256;
  }
  return headers;
}

async function fetchApiJson<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = 8000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${apiBaseUrl}${cleanPath}`;
  const method = (init?.method ?? 'GET').toUpperCase();

  try {
    const isFormData =
      typeof FormData !== 'undefined' && init?.body instanceof FormData;
    const headers: Record<string, string> = isFormData
      ? {}
      : { 'Content-Type': 'application/json' };
    const rawJsonBody =
      typeof init?.body === 'string' ? init.body : undefined;
    const hmacHeaders = await buildHmacHeaders(method, url, rawJsonBody);

    const response = await fetch(url, {
      ...init,
      headers: {
        ...headers,
        ...hmacHeaders,
        ...((init?.headers as Record<string, string>) ?? {}),
      },
      signal: controller.signal,
    });

    lastCheckedAt = new Date().toISOString();

    if (!response.ok) {
      // 4xx indica que o servidor respondeu normalmente (erro de domínio/validação)
      if (response.status >= 400 && response.status < 500) {
        connectionState = 'online';
        lastApiError = null;
      } else {
        connectionState = 'error';
      }
      const apiErr = await parseErrorResponse(response);
      if (response.status >= 500) {
        lastApiError = apiErr.detail || apiErr.title;
      }
      throw apiErr;
    }

    connectionState = 'online';
    lastApiError = null;
    const text = await response.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    connectionState = 'error';
    lastCheckedAt = new Date().toISOString();
    const isAbort =
      err instanceof DOMException && err.name === 'AbortError';
    const message = isAbort
      ? `Tempo limite excedido ao conectar em ${apiBaseUrl}.`
      : `Não foi possível conectar à API em ${apiBaseUrl}. Verifique se o back-end .NET está rodando e com CORS habilitado.`;
    lastApiError = message;
    throw new ApiError({
      status: 0,
      title: 'API indisponível',
      detail: message,
    });
  } finally {
    clearTimeout(timer);
  }
}

function simulateNetworkDelay(ms = 140): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// NORMALIZADORES ESTRITOS (SEM INJETAR DADOS MOCKADOS QUANDO EM MODO API)
// ============================================================================

const IBGE_MUNICIPALITY_NAMES: Record<string, string> = {
  '3550308': 'São Paulo',
  '3509502': 'Campinas',
  '3543402': 'Ribeirão Preto',
  '3548500': 'Santos',
  '3549904': 'São José dos Campos',
  '3552205': 'Sorocaba',
  '3152501': 'Pouso Alegre',
};

function resolveMunName(ibge?: string | null, fallbackName?: string | null): string {
  if (fallbackName && fallbackName.trim()) return fallbackName.trim();
  if (ibge && IBGE_MUNICIPALITY_NAMES[ibge]) return IBGE_MUNICIPALITY_NAMES[ibge];
  return ibge || 'Não informado';
}

function pick<T = unknown>(
  obj: Record<string, unknown>,
  ...keys: string[]
): T | undefined {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null) return obj[k] as T;
  }
  return undefined;
}

const EMPTY_ACTOR: NfeActorOwnedDto = {
  cnpjCpf: '',
  xNome: 'Não informado',
  cMun: '',
  xMun: '',
  uf: '',
  cep: '',
  xPais: 'BRASIL',
};

function normalizeActorStrict(raw: unknown): NfeActorOwnedDto {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_ACTOR };
  const obj = raw as Record<string, unknown>;
  return {
    cnpjCpf: String(pick(obj, 'cnpjCpf', 'CnpjCpf') ?? ''),
    xNome: String(pick(obj, 'xNome', 'XNome') ?? 'Não informado'),
    cMun: String(pick(obj, 'cMun', 'CMun') ?? ''),
    xMun: String(pick(obj, 'xMun', 'XMun') ?? ''),
    uf: String(pick(obj, 'uf', 'UF') ?? pick(obj, 'Uf', 'UF') ?? ''),
    cep: String(pick(obj, 'cep', 'CEP') ?? pick(obj, 'Cep', 'CEP') ?? ''),
    xPais: String(pick(obj, 'xPais', 'XPais') ?? 'BRASIL'),
  };
}

export function normalizeDiscrepancyFlags(raw: unknown): AuditDiscrepancyFlag[] {
  const validFlags: AuditDiscrepancyFlag[] = [
    'None',
    'QuantityExceeded',
    'UnitPriceDivergence',
    'UnitMismatchNormalized',
    'CfopIncoherent',
    'LateReturnWindow',
    'MissingCteEvidence',
    'OrphanItem',
    'BranchDifferent',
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

function synthesizeXmlPreviewFromNfe(nfe: {
  accessKey: string;
  nNF: number;
  dhEmi: string;
  finNFe: number;
  emit: NfeActorOwnedDto;
  dest: NfeActorOwnedDto;
  chavesNFeReferenciadas: string[];
  itens: NfeItemEntityDto[];
  infCpl: string;
}): string {
  const refTags = nfe.chavesNFeReferenciadas
    .map((k) => `      <NFref><refNFe>${k}</refNFe></NFref>`)
    .join('\n');

  const detBlocks = nfe.itens
    .map((item, idx) => {
      const dfeRefBlock =
        item.refNfeKey || item.refNfeItem
          ? `\n        <DFeReferenciado>\n          <chaveAcesso>${
              item.refNfeKey || nfe.chavesNFeReferenciadas[0] || ''
            }</chaveAcesso>${
              item.refNfeItem ? `\n          <nItem>${item.refNfeItem}</nItem>` : ''
            }\n        </DFeReferenciado>`
          : '';
      return `      <det nItem="${item.nItem || idx + 1}">
        <prod>
          <cProd>${item.cProd}</cProd>
          <xProd>${item.xProd}</xProd>
          <NCM>${item.ncm}</NCM>
          <CFOP>${item.cfop}</CFOP>
          <uCom>${item.uCom}</uCom>
          <qCom>${item.qCom}</qCom>
          <vProd>${item.vProd.toFixed(2)}</vProd>
        </prod>${dfeRefBlock}
      </det>`;
    })
    .join('\n');

  const totalVProd = nfe.itens.reduce((acc, it) => acc + it.vProd, 0);

  return `<nfeProc versao="4.00">
  <NFe>
    <infNFe Id="NFe${nfe.accessKey}" versao="4.00">
      <ide>
        <mod>55</mod>
        <nNF>${nfe.nNF}</nNF>
        <dhEmi>${nfe.dhEmi}</dhEmi>
        <finNFe>${nfe.finNFe}</finNFe>
${refTags}
      </ide>
      <emit><CNPJ>${nfe.emit.cnpjCpf}</CNPJ><xNome>${nfe.emit.xNome}</xNome></emit>
      <dest><CNPJ>${nfe.dest.cnpjCpf}</CNPJ><xNome>${nfe.dest.xNome}</xNome></dest>
${detBlocks}
      <total><ICMSTot><vProd>${totalVProd.toFixed(2)}</vProd></ICMSTot></total>
      <infAdic><infCpl>${nfe.infCpl}</infCpl></infAdic>
    </infNFe>
  </NFe>
</nfeProc>`;
}

function normalizeNfeItemStrict(raw: unknown, nfe55Id: string, idx: number): NfeItemEntityDto {
  const io = (raw as Record<string, unknown>) ?? {};
  return {
    id: String(pick(io, 'id', 'Id') ?? `item-${idx}`),
    nfe55Id,
    nItem: Number(pick(io, 'nItem', 'NItem', 'nitem') ?? idx + 1),
    cProd: String(pick(io, 'cProd', 'CProd', 'cprod') ?? ''),
    ncm: String(pick(io, 'ncm', 'Ncm', 'NCM') ?? ''),
    xProd: String(pick(io, 'xProd', 'XProd', 'xprod') ?? 'Item sem descrição'),
    cfop: Number(pick(io, 'cfop', 'Cfop', 'CFOP') ?? 0),
    uCom: String(pick(io, 'uCom', 'UCom', 'ucom') ?? 'KG'),
    qCom: Number(pick(io, 'qCom', 'QCom', 'qcom') ?? 0),
    vProd: Number(pick(io, 'vProd', 'VProd', 'vprod') ?? 0),
    cEAN: String(pick(io, 'cean', 'cEAN', 'CEAN') ?? ''),
    refNfeKey: pick<string>(io, 'refNfeKey', 'RefNfeKey') ?? undefined,
    refNfeItem:
      pick(io, 'refNfeItem', 'RefNfeItem') !== undefined &&
      pick(io, 'refNfeItem', 'RefNfeItem') !== null
        ? Number(pick(io, 'refNfeItem', 'RefNfeItem'))
        : undefined,
  };
}

function normalizeNfeVolStrict(raw: unknown, nfe55Id: string, idx: number): NfeVolEntityDto {
  const vo = (raw as Record<string, unknown>) ?? {};
  return {
    id: String(pick(vo, 'id', 'Id') ?? `vol-${idx}`),
    nfe55Id,
    qVol: Number(pick(vo, 'qVol', 'QVol', 'qvol') ?? 0),
    esp: String(pick(vo, 'esp', 'Esp') ?? ''),
    pesoL: Number(pick(vo, 'pesoL', 'PesoL') ?? 0),
    pesoB: Number(pick(vo, 'pesoB', 'PesoB') ?? 0),
  };
}

function normalizeNfe55Strict(raw: unknown, fallbackFinNFe: 1 | 4): Nfe55EntityDto {
  const obj = (raw as Record<string, unknown>) ?? {};
  const id = String(pick(obj, 'id', 'Id') ?? `nfe-${Date.now()}`);
  const emit = normalizeActorStrict(pick(obj, 'emit', 'Emit'));
  const dest = normalizeActorStrict(pick(obj, 'dest', 'Dest'));
  const rawItens = pick<unknown[]>(obj, 'itens', 'Itens');
  const itens = Array.isArray(rawItens)
    ? rawItens.map((it, i) => normalizeNfeItemStrict(it, id, i))
    : [];
  const rawVolumes = pick<unknown[]>(obj, 'volumes', 'Volumes');
  const volumes = Array.isArray(rawVolumes)
    ? rawVolumes.map((v, i) => normalizeNfeVolStrict(v, id, i))
    : [];
  const rawRefs = pick<unknown[]>(obj, 'chavesNFeReferenciadas', 'ChavesNFeReferenciadas');
  const chavesNFeReferenciadas = Array.isArray(rawRefs) ? rawRefs.map(String) : [];

  const accessKey = String(pick(obj, 'accessKey', 'AccessKey') ?? '');
  const nNF = Number(pick(obj, 'nnf', 'nNF', 'NNF') ?? 0);
  const dhEmi = String(pick(obj, 'dhEmi', 'DhEmi') ?? new Date().toISOString());
  const finNFeRaw = Number(pick(obj, 'finNFe', 'FinNFe') ?? fallbackFinNFe);
  const finNFe: 1 | 4 = finNFeRaw === 4 ? 4 : 1;
  const infCpl = String(pick(obj, 'infCpl', 'InfCpl') ?? '');
  const rawXml = pick<string>(obj, 'xmlRaw', 'XmlRaw');

  return {
    id,
    documentModel: 55,
    documentType: 'NFe55',
    accessKey,
    issuedAt: dhEmi,
    issuerCnpj: emit.cnpjCpf,
    status: 'Parsed',
    createdAt: dhEmi,
    isDeactivated: false,
    calculationStatus: (String(pick(obj, 'calculationStatus', 'CalculationStatus') ?? 'Completed') as Nfe55EntityDto['calculationStatus']),
    processingStatus: (String(pick(obj, 'processingStatus', 'ProcessingStatus') ?? 'Completed') as ProcessingStatus),
    calculationEngineVersion: String(pick(obj, 'calculationEngineVersion', 'CalculationEngineVersion') ?? 'v1.0.0'),
    natOp: String(pick(obj, 'natOp', 'NatOp') ?? ''),
    nNF,
    dhEmi,
    emit,
    dest,
    modFrete: Number(pick(obj, 'modFrete', 'ModFrete') ?? 0),
    finNFe,
    infCpl,
    infAdFisco: '',
    cStat: Number(pick(obj, 'cStat', 'CStat') ?? 100),
    chavesNFeReferenciadas,
    volumes,
    itens,
    xmlRaw: rawXml || synthesizeXmlPreviewFromNfe({
      accessKey,
      nNF,
      dhEmi,
      finNFe,
      emit,
      dest,
      chavesNFeReferenciadas,
      itens,
      infCpl,
    }),
  };
}

function normalizeCte57Strict(raw: unknown, idx: number): Cte57EntityDto {
  const co = (raw as Record<string, unknown>) ?? {};
  const cMunIni = String(pick(co, 'cMunIni', 'CMunIni') ?? '');
  const cMunFim = String(pick(co, 'cMunFim', 'CMunFim') ?? '');
  const rawKeys = pick<unknown[]>(co, 'chavesNFe', 'ChavesNFe');
  const dhEmi = String(pick(co, 'dhEmi', 'DhEmi') ?? new Date().toISOString());

  return {
    id: String(pick(co, 'id', 'Id') ?? `cte-${idx}`),
    documentModel: 57,
    documentType: 'CTe57',
    accessKey: String(pick(co, 'accessKey', 'AccessKey') ?? ''),
    issuedAt: dhEmi,
    issuerCnpj: '',
    status: 'Parsed',
    createdAt: dhEmi,
    isDeactivated: false,
    calculationStatus: 'Completed',
    processingStatus: 'Completed',
    nCT: Number(pick(co, 'nct', 'nCT', 'NCT') ?? 0),
    dhEmi,
    tpCTe: 0,
    tpServ: 0,
    toma: 0,
    emitDoc: '',
    emitNome: String(pick(co, 'emitNome', 'EmitNome') ?? 'Transportadora CT-e 57'),
    remDoc: '',
    destDoc: '',
    cMunIni,
    xMunIni: resolveMunName(cMunIni, pick<string>(co, 'xMunIni', 'XMunIni')),
    ufIni: String(pick(co, 'ufIni', 'UfIni') ?? ''),
    cMunFim,
    xMunFim: resolveMunName(cMunFim, pick<string>(co, 'xMunFim', 'XMunFim')),
    ufFim: String(pick(co, 'ufFim', 'UfFim') ?? ''),
    proPred: '',
    vCarga: Number(pick(co, 'vCarga', 'VCarga') ?? 0),
    qCargaKg: Number(pick(co, 'qCargaKg', 'QCargaKg') ?? 0),
    vTPrest: Number(pick(co, 'vtPrest', 'vTPrest', 'VTPrest') ?? 0),
    modal: 1,
    transportFactorCode:
      String(pick(co, 'transportFactorCode', 'TransportFactorCode')) === 'DRY_TRUCK'
        ? 'DRY_TRUCK'
        : 'REFRIGERATED_TRUCK',
    chavesNFe: Array.isArray(rawKeys) ? rawKeys.map(String) : [],
  };
}

function normalizeAuditItemStrict(
  raw: unknown,
  idx: number,
  returnNfes: Nfe55EntityDto[]
): AuditItemEntityDto {
  const obj = (raw as Record<string, unknown>) ?? {};
  const embedded = Number(pick(obj, 'embeddedFoodCo2eKg', 'EmbeddedFoodCo2eKg') ?? 0);
  const deadFreight = Number(pick(obj, 'deadFreightCo2eKg', 'DeadFreightCo2eKg') ?? 0);
  const disposal = Number(pick(obj, 'disposalCo2eKg', 'DisposalCo2eKg') ?? 0);
  const returnNfeNumber = Number(pick(obj, 'returnNfeNumber', 'ReturnNfeNumber') ?? 0);
  const matchedReturnNfe = returnNfes.find((r) => r.nNF === returnNfeNumber);
  const returnItemId = String(pick(obj, 'returnItemId', 'ReturnItemId') ?? '');
  const matchedReturnItem = matchedReturnNfe?.itens.find((it) => it.id === returnItemId);
  const rawDest = String(pick(obj, 'disposalDestination', 'DisposalDestination') ?? 'Landfill');
  const disposalDestination: DisposalDestination = (
    [
      'Landfill',
      'Composting',
      'FoodBankDonation',
      'DiscountRedirection',
      'StoreDisposalNoReturn',
    ].includes(rawDest)
      ? rawDest
      : 'Landfill'
  ) as DisposalDestination;

  const rawStrategy = String(pick(obj, 'matchStrategy', 'MatchStrategy') ?? 'Unmatched');
  const matchStrategy: ItemMatchStrategy = (
    [
      'DfeReferenciado',
      'ExactCodeAndEan',
      'NcmAndSemanticStopWords',
      'InfCplAiBoxWeightNormalization',
      'Unmatched',
    ].includes(rawStrategy)
      ? rawStrategy
      : 'Unmatched'
  ) as ItemMatchStrategy;

  const fallbackReturnItem: NfeItemEntityDto = matchedReturnItem ?? {
    id: returnItemId || `ret-item-${idx}`,
    nfe55Id: matchedReturnNfe?.id ?? '',
    nItem: idx + 1,
    cProd: '',
    ncm: String(pick(obj, 'ncm', 'Ncm') ?? ''),
    xProd: String(pick(obj, 'productDescription', 'ProductDescription') ?? 'Item'),
    cfop: Number(pick(obj, 'cfop', 'Cfop') ?? 5202),
    uCom: String(pick(obj, 'returnedUnit', 'ReturnedUnit') ?? 'KG'),
    qCom: Number(pick(obj, 'returnedQuantity', 'ReturnedQuantity') ?? 0),
    vProd: Number(pick(obj, 'returnedTotalValue', 'ReturnedTotalValue') ?? 0),
    cEAN: '',
  };

  const rawSiblingNfes = pick<unknown[]>(
    obj,
    'siblingReturnNfeNumbers',
    'SiblingReturnNfeNumbers'
  );
  const siblingReturnNfeNumbers = Array.isArray(rawSiblingNfes)
    ? rawSiblingNfes.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
    : undefined;
  const rawCumQty = pick<number>(
    obj,
    'cumulativeReturnedQuantity',
    'CumulativeReturnedQuantity'
  );
  const rawCumKg = pick<number>(
    obj,
    'cumulativeReturnedWeightKg',
    'CumulativeReturnedWeightKg'
  );

  return {
    id: String(pick(obj, 'id', 'Id') ?? `audit-item-${idx}`),
    auditId: String(pick(obj, 'auditId', 'AuditId') ?? ''),
    originalSaleItemId: pick<string>(obj, 'originalSaleItemId', 'OriginalSaleItemId') ?? undefined,
    returnItemId,
    returnItem: fallbackReturnItem,
    returnNfeNumber,
    returnNfeAccessKey: String(
      pick(obj, 'returnNfeAccessKey', 'ReturnNfeAccessKey') ??
        matchedReturnNfe?.accessKey ??
        ''
    ),
    ncm: String(pick(obj, 'ncm', 'Ncm') ?? ''),
    cfop: String(pick(obj, 'cfop', 'Cfop') ?? obj.CFOP ?? '5202'),
    productDescription: String(pick(obj, 'productDescription', 'ProductDescription') ?? 'Item auditado'),
    emissionCategoryName: String(pick(obj, 'emissionCategoryName', 'EmissionCategoryName') ?? 'Geral'),
    requiresRefrigeration: Boolean(pick(obj, 'requiresRefrigeration', 'RequiresRefrigeration') ?? false),
    soldQuantity: Number(pick(obj, 'soldQuantity', 'SoldQuantity') ?? 0),
    soldUnit: String(pick(obj, 'soldUnit', 'SoldUnit') ?? 'KG'),
    returnedQuantity: Number(pick(obj, 'returnedQuantity', 'ReturnedQuantity') ?? 0),
    returnedUnit: String(pick(obj, 'returnedUnit', 'ReturnedUnit') ?? 'KG'),
    soldWeightKg: Number(pick(obj, 'soldWeightKg', 'SoldWeightKg') ?? 0),
    returnedWeightKg: Number(pick(obj, 'returnedWeightKg', 'ReturnedWeightKg') ?? 0),
    physicalLossPercent: Number(pick(obj, 'physicalLossPercent', 'PhysicalLossPercent') ?? 0),
    cumulativeReturnedQuantity: rawCumQty != null ? Number(rawCumQty) : undefined,
    cumulativeReturnedWeightKg: rawCumKg != null ? Number(rawCumKg) : undefined,
    siblingReturnNfeNumbers,
    soldUnitPrice: Number(pick(obj, 'soldUnitPrice', 'SoldUnitPrice') ?? 0),
    returnedUnitPrice: Number(pick(obj, 'returnedUnitPrice', 'ReturnedUnitPrice') ?? 0),
    unitPriceDifference: Number(pick(obj, 'unitPriceDifference', 'UnitPriceDifference') ?? 0),
    soldTotalValue: Number(pick(obj, 'soldTotalValue', 'SoldTotalValue') ?? 0),
    returnedTotalValue: Number(pick(obj, 'returnedTotalValue', 'ReturnedTotalValue') ?? 0),
    matchStrategy,
    discrepancyFlags: normalizeDiscrepancyFlags(pick(obj, 'discrepancyFlags', 'DiscrepancyFlags')),
    embeddedFoodCo2eKg: embedded,
    deadFreightCo2eKg: deadFreight,
    disposalCo2eKg: disposal,
    totalCo2eKg: Number(
      pick(obj, 'totalCo2eKg', 'TotalCo2eKg') ?? Number((deadFreight + disposal).toFixed(2))
    ),
    disposalDestination,
    createdAtUtc: String(pick(obj, 'createdAtUtc', 'CreatedAtUtc') ?? new Date().toISOString()),
  };
}

function normalizeLineageBlockStrict(raw: unknown, idx: number): FiscalLineageBlock {
  const obj = (raw as Record<string, unknown>) ?? {};
  const rawParent = pick<Record<string, unknown>>(obj, 'parentSaleNfe', 'ParentSaleNfe') ?? {};
  const rawReturns = pick<unknown[]>(obj, 'returnNfes', 'ReturnNfes');
  const rawCtes = pick<unknown[]>(obj, 'freightCtes', 'FreightCtes');
  const rawAudit = pick<Record<string, unknown>>(obj, 'auditDocument', 'AuditDocument') ?? {};
  const rawRoute = pick<Record<string, unknown>>(obj, 'routeCache', 'RouteCache') ?? {};

  const parentSaleNfe = normalizeNfe55Strict(rawParent, 1);
  const returnNfes = Array.isArray(rawReturns)
    ? rawReturns.map((rn) => normalizeNfe55Strict(rn, 4))
    : [];
  const freightCtes = Array.isArray(rawCtes)
    ? rawCtes.map((ct, i) => normalizeCte57Strict(ct, i))
    : [];
  const rawItems = pick<unknown[]>(rawAudit, 'items', 'Items');
  const auditItems = Array.isArray(rawItems)
    ? rawItems.map((it, i) => normalizeAuditItemStrict(it, i, returnNfes))
    : [];

  const blockId = String(
    pick(obj, 'idGuidBlockAudit', 'IdGuidBlockAudit') ??
      pick(rawAudit, 'idGuidBlockAudit', 'IdGuidBlockAudit') ??
      `block-${idx}`
  );

  const originMunCode = String(
    pick(rawAudit, 'originMunCode', 'OriginMunCode') ?? parentSaleNfe.emit.cMun ?? ''
  );
  const destinationMunCode = String(
    pick(rawAudit, 'destinationMunCode', 'DestinationMunCode') ??
      parentSaleNfe.dest.cMun ??
      returnNfes[0]?.emit.cMun ??
      ''
  );

  const originMunName = resolveMunName(
    originMunCode,
    pick<string>(rawAudit, 'originMunName', 'OriginMunName') ?? parentSaleNfe.emit.xMun
  );
  const destinationMunName = resolveMunName(
    destinationMunCode,
    pick<string>(rawAudit, 'destinationMunName', 'DestinationMunName') ??
      parentSaleNfe.dest.xMun ??
      returnNfes[0]?.emit.xMun
  );

  return {
    idGuidBlockAudit: blockId,
    tituloBloco: String(
      pick(obj, 'tituloBloco', 'TituloBloco') ??
        `NF Saída #${parentSaleNfe.nNF} • ${destinationMunName}`
    ),
    routeCache: (() => {
      const origLat = Number(pick(rawRoute, 'originLat', 'OriginLat') ?? -23.5329);
      const origLon = Number(pick(rawRoute, 'originLon', 'OriginLon') ?? -46.7361);
      const destLat = Number(
        pick(rawRoute, 'destinationLat', 'DestinationLat') ?? origLat
      );
      const destLon = Number(
        pick(rawRoute, 'destinationLon', 'DestinationLon') ?? origLon
      );
      return {
        originCep: String(pick(rawRoute, 'originCep', 'OriginCep') ?? parentSaleNfe.emit.cep ?? ''),
        originIbgeCode: String(pick(rawRoute, 'originIbgeCode', 'OriginIbgeCode') ?? originMunCode),
        destinationCep: String(pick(rawRoute, 'destinationCep', 'DestinationCep') ?? parentSaleNfe.dest.cep ?? ''),
        destinationIbgeCode: String(pick(rawRoute, 'destinationIbgeCode', 'DestinationIbgeCode') ?? destinationMunCode),
        originLat: origLat,
        originLon: origLon,
        destinationLat: destLat,
        destinationLon: destLon,
        distanceKm: Number(pick(rawRoute, 'distanceKm', 'DistanceKm') ?? pick(rawAudit, 'routeDistanceKm', 'RouteDistanceKm') ?? 0),
        source: 'OSRM' as const,
        createdAt: String(pick(rawRoute, 'createdAt', 'CreatedAt') ?? new Date().toISOString()),
      };
    })(),
    parentSaleNfe,
    returnNfes,
    freightCtes,
    auditDocument: {
      id: String(pick(rawAudit, 'id', 'Id') ?? `audit-${idx}`),
      idGuidBlockAudit: blockId,
      processingStatus: (String(pick(rawAudit, 'processingStatus', 'ProcessingStatus') ?? 'Completed') as ProcessingStatus),
      active: true,
      accessKey: String(pick(rawAudit, 'accessKey', 'AccessKey') ?? parentSaleNfe.accessKey),
      documentModel: 55,
      documentType: 'NFe55',
      dateInserted: new Date().toISOString(),
      fiscalObjectRefKeys: returnNfes.map((r) => r.accessKey),
      originMunCode,
      originMunName,
      destinationMunCode,
      destinationMunName,
      routeDistanceKm: Number(pick(rawAudit, 'routeDistanceKm', 'RouteDistanceKm') ?? pick(rawRoute, 'distanceKm', 'DistanceKm') ?? 0),
      totalReturnedWeightKg: Number(pick(rawAudit, 'totalReturnedWeightKg', 'TotalReturnedWeightKg') ?? 0),
      totalFinancialLossBrl: Number(pick(rawAudit, 'totalFinancialLossBrl', 'TotalFinancialLossBrl') ?? 0),
      totalEmbeddedFoodCo2eKg: Number(pick(rawAudit, 'totalEmbeddedFoodCo2eKg', 'TotalEmbeddedFoodCo2eKg') ?? 0),
      totalDeadFreightCo2eKg: Number(pick(rawAudit, 'totalDeadFreightCo2eKg', 'TotalDeadFreightCo2eKg') ?? 0),
      totalDisposalCo2eKg: Number(pick(rawAudit, 'totalDisposalCo2eKg', 'TotalDisposalCo2eKg') ?? 0),
      totalCo2eKg: Number(pick(rawAudit, 'totalCo2eKg', 'TotalCo2eKg') ?? 0),
      lossReasonCategory: String(pick(rawAudit, 'lossReasonCategory', 'LossReasonCategory') ?? 'DOCK_DELAY'),
      lossReasonSummary: String(pick(rawAudit, 'lossReasonSummary', 'LossReasonSummary') ?? ''),
      integrityScore: Number(pick(rawAudit, 'integrityScore', 'IntegrityScore') ?? 100),
      unbackedReturnValueBrl: Number(pick(rawAudit, 'unbackedReturnValueBrl', 'UnbackedReturnValueBrl') ?? 0),
      transportScopeLabel: String(
        pick(rawAudit, 'transportScopeLabel', 'TransportScopeLabel') ??
          (freightCtes.length > 0
            ? 'Escopo 3 • Cat. 4 (Frete Contratado c/ CT-e)'
            : (returnNfes[0]?.modFrete ?? parentSaleNfe.modFrete) === 3
            ? 'Escopo 1 (Frota Própria)'
            : 'Escopo 3 • Cat. 4 (Transporte)')
      ),
      disposalScopeLabel: String(
        pick(rawAudit, 'disposalScopeLabel', 'DisposalScopeLabel') ??
          'Escopo 3 • Cat. 5 (Resíduos no CD)'
      ),
      latestDockCheckin: normalizeDockCheckinOptional(
        pick(rawAudit, 'latestDockCheckin', 'LatestDockCheckin')
      ),
      items: auditItems,
    },
  };
}

function normalizeDockCheckinOptional(raw: unknown): DockCheckinDto | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const statusRaw = String(pick(o, 'physicalStatus', 'PhysicalStatus') ?? 'ARRIVED_AT_DOCK').toUpperCase();
  const physicalStatus: DockPhysicalStatus = (
    ['ARRIVED_AT_DOCK', 'RETAINED_AT_CLIENT', 'NO_PHYSICAL_ENTRY', 'DISPOSED_AT_STORE'].includes(statusRaw)
      ? statusRaw
      : 'ARRIVED_AT_DOCK'
  ) as DockPhysicalStatus;

  const sanRaw = String(pick(o, 'sanitaryCondition', 'SanitaryCondition') ?? 'HUMAN_CONSUMPTION').toUpperCase();
  const sanitaryCondition: DockSanitaryCondition = (
    ['HUMAN_CONSUMPTION', 'INDUSTRIAL_PROCESSING', 'CONDEMNED'].includes(sanRaw)
      ? sanRaw
      : 'HUMAN_CONSUMPTION'
  ) as DockSanitaryCondition;

  return {
    id: String(pick(o, 'id', 'Id') ?? `chk-${Date.now()}`),
    auditId: String(pick(o, 'auditId', 'AuditId') ?? ''),
    blockAuditId: String(pick(o, 'blockAuditId', 'BlockAuditId') ?? ''),
    returnNfeAccessKey: pick<string>(o, 'returnNfeAccessKey', 'ReturnNfeAccessKey') ?? undefined,
    physicalStatus,
    scaleWeightKg: Number(pick(o, 'scaleWeightKg', 'ScaleWeightKg') ?? 0),
    measuredTempC: Number(pick(o, 'measuredTempC', 'MeasuredTempC') ?? 8),
    sanitaryCondition,
    vehiclePlate: pick<string>(o, 'vehiclePlate', 'VehiclePlate') ?? undefined,
    romaneioNumber: pick<string>(o, 'romaneioNumber', 'RomaneioNumber') ?? undefined,
    inspectorName: String(pick(o, 'inspectorName', 'InspectorName') ?? 'Conferência Portaria/Doca'),
    notes: pick<string>(o, 'notes', 'Notes') ?? undefined,
    checkedInAtUtc: String(pick(o, 'checkedInAtUtc', 'CheckedInAtUtc') ?? new Date().toISOString()),
  };
}

function normalizeFalhaStrict(raw: unknown): Falha {
  const fo = (raw as Record<string, unknown>) ?? {};
  const sev = String(pick(fo, 'severidade', 'Severidade') ?? 'MEDIA').toUpperCase();
  return {
    regra: String(pick(fo, 'regra', 'Regra') ?? 'R11 MOTIVO_VAGO'),
    severidade: (['CRITICA', 'ALTA', 'MEDIA', 'BAIXA'].includes(sev)
      ? sev
      : 'MEDIA') as SeveridadeFalha,
    descricao: String(pick(fo, 'descricao', 'Descricao') ?? 'Inconsistência detectada.'),
    xpath: String(pick(fo, 'xpath', 'Xpath') ?? '/nfeProc/NFe/infNFe'),
    encontrado: String(pick(fo, 'encontrado', 'Encontrado') ?? '—'),
    esperado: String(pick(fo, 'esperado', 'Esperado') ?? '—'),
  };
}

function normalizeDevolucaoStrict(raw: unknown, idx: number): Devolucao {
  const obj = (raw as Record<string, unknown>) ?? {};
  const rawFalhas = pick<unknown[]>(obj, 'falhas', 'Falhas');
  const falhas: Falha[] = Array.isArray(rawFalhas)
    ? rawFalhas.map(normalizeFalhaStrict)
    : [];

  const rawScore = pick<number>(obj, 'score', 'Score');
  const score =
    typeof rawScore === 'number'
      ? rawScore
      : calcularScoreIntegridade(falhas, parametrosState.pesosScore);

  const rawStatus = String(pick(obj, 'status', 'Status') ?? '').toUpperCase();
  const status: StatusIntegridadeDevolucao =
    rawStatus === 'OK' || rawStatus === 'SUSPEITA' || rawStatus === 'CRITICA'
      ? rawStatus
      : classificarStatusDevolucao(score, falhas);

  return {
    id: String(pick(obj, 'id', 'Id') ?? `dev-api-${idx}`),
    numeroNfe: String(pick(obj, 'numeroNfe', 'NumeroNfe') ?? ''),
    chaveDevolucao: String(pick(obj, 'chaveDevolucao', 'ChaveDevolucao') ?? ''),
    refNFe: String(pick(obj, 'refNFe', 'RefNFe') ?? ''),
    clienteCod: String(pick(obj, 'clienteCod', 'ClienteCod') ?? ''),
    clienteNome: String(pick(obj, 'clienteNome', 'ClienteNome') ?? 'Cliente B2B'),
    clienteCnpj: String(pick(obj, 'clienteCnpj', 'ClienteCnpj') ?? ''),
    cidadeUf: String(pick(obj, 'cidadeUf', 'CidadeUf') ?? ''),
    cfop: String(pick(obj, 'cfop', 'Cfop') ?? ''),
    ncm: String(pick(obj, 'ncm', 'Ncm') ?? ''),
    itemCod: String(pick(obj, 'itemCod', 'ItemCod') ?? ''),
    itemNome: String(pick(obj, 'itemNome', 'ItemNome') ?? 'Item Devolvido'),
    qtdDevolvidaKg: Number(pick(obj, 'qtdDevolvidaKg', 'QtdDevolvidaKg') ?? 0),
    qtdVendidaOriginalKg: Number(pick(obj, 'qtdVendidaOriginalKg', 'QtdVendidaOriginalKg') ?? 0),
    valor: Number(pick(obj, 'valor', 'Valor') ?? 0),
    dhEmi: String(pick(obj, 'dhEmi', 'DhEmi') ?? new Date().toISOString()),
    infCpl: String(pick(obj, 'infCpl', 'InfCpl') ?? ''),
    xml: String(pick(obj, 'xml', 'Xml') ?? pick(obj, 'xmlSanitizado', 'XmlSanitizado') ?? ''),
    score,
    status,
    falhas,
  };
}

function normalizeAiClassification(raw: unknown): AiIncidentClassification {
  const val = String(raw ?? 'DOCK_DELAY').toUpperCase();
  if (
    val === 'DOCK_DELAY' ||
    val === 'COLD_CHAIN_BREAK' ||
    val === 'PHYSICAL_DAMAGE' ||
    val === 'COMMERCIAL_ERROR'
  ) {
    return val;
  }
  return 'DOCK_DELAY';
}

function normalizeTipoReceptor(raw: unknown): TipoReceptor {
  const val = String(raw ?? 'ATACAREJO').toUpperCase();
  if (
    val === 'ATACAREJO' ||
    val === 'COZINHA' ||
    val === 'BANCO_ALIMENTOS' ||
    val === 'COMPOSTAGEM'
  ) {
    return val;
  }
  return 'ATACAREJO';
}

function normalizeReachableReceiver(raw: unknown): ReceptorAlcancavel {
  const r = (raw as Record<string, unknown>) ?? {};
  return {
    id: String(pick(r, 'id', 'Id') ?? 'rec-api'),
    nome: String(pick(r, 'nome', 'Nome') ?? 'Receptor Secundário'),
    tipo: normalizeTipoReceptor(pick(r, 'tipo', 'Tipo')),
    lat: Number(pick(r, 'lat', 'Lat') ?? -22.9099),
    lng: Number(pick(r, 'lng', 'Lng') ?? -47.0626),
    regiaoDoca: (String(pick(r, 'regiaoDoca', 'RegiaoDoca') ?? 'Campinas') as Receptor['regiaoDoca']),
    endereco: String(pick(r, 'endereco', 'Endereco') ?? ''),
    capacidadeRecebimentoKg: Number(pick(r, 'capacidadeRecebimentoKg', 'CapacidadeRecebimentoKg') ?? 0),
    distanciaKm: Number(pick(r, 'distanciaKm', 'DistanciaKm') ?? 0),
    tempoEstimadoMinutos: Number(pick(r, 'tempoEstimadoMinutos', 'TempoEstimadoMinutos') ?? 15),
    dentroDaJanela: Boolean(pick(r, 'dentroDaJanela', 'DentroDaJanela') ?? true),
  };
}

function normalizeDockRefusalEventPayload(
  raw: Record<string, unknown>,
  fallbackRecusa?: Recusa
): DemoRecusaEventDetail | null {
  const rawInc = pick<Record<string, unknown>>(raw, 'incident', 'Incident');
  const rawRec = pick<Record<string, unknown>>(raw, 'receptorRecomendado', 'ReceptorRecomendado');
  if (!rawInc || !rawRec) return null;

  const rawEmissions = pick<Record<string, unknown>>(rawInc, 'emissions', 'Emissions') ?? {};
  const auditId = pick<string>(raw, 'auditId', 'AuditId');
  const blockId = pick<string>(raw, 'idGuidBlockAudit', 'IdGuidBlockAudit');

  const incident: RefusedLoadIncident = {
    id: String(pick(rawInc, 'id', 'Id') ?? `inc-api-${Date.now()}`),
    auditId: auditId ? String(auditId) : undefined,
    blockId: blockId ? String(blockId) : undefined,
    source:
      String(pick(rawInc, 'source', 'Source')) === 'XML_NFE'
        ? 'XML_NFE'
        : 'MANUAL_DOCK',
    nfeNumber: String(pick(rawInc, 'nfeNumber', 'NfeNumber') ?? ''),
    accessKey: String(pick(rawInc, 'accessKey', 'AccessKey') ?? ''),
    clientName: String(pick(rawInc, 'clientName', 'ClientName') ?? 'Cliente B2B'),
    clientId: pick<string>(rawInc, 'clientId', 'ClientId'),
    routeDistanceKm: Number(pick(rawInc, 'routeDistanceKm', 'RouteDistanceKm') ?? 0),
    ncm: String(pick(rawInc, 'ncm', 'Ncm') ?? ''),
    productName: String(pick(rawInc, 'productName', 'ProductName') ?? ''),
    refusedWeightKg: Number(pick(rawInc, 'refusedWeightKg', 'RefusedWeightKg') ?? 0),
    loadValueBrl: Number(pick(rawInc, 'loadValueBrl', 'LoadValueBrl') ?? 0),
    deadFreightBrl: Number(pick(rawInc, 'deadFreightBrl', 'DeadFreightBrl') ?? 0),
    infCplRaw: String(pick(rawInc, 'infCplRaw', 'InfCplRaw') ?? ''),
    aiClassification: normalizeAiClassification(
      pick(rawInc, 'aiClassification', 'AiClassification')
    ),
    suggestedUsabilityPercent: Number(
      pick(rawInc, 'suggestedUsabilityPercent', 'SuggestedUsabilityPercent') ?? 85
    ),
    tempC: Number(pick(rawInc, 'tempC', 'TempC') ?? 10),
    elapsedHours: Number(pick(rawInc, 'elapsedHours', 'ElapsedHours') ?? 2),
    docaLat: Number(pick(rawInc, 'docaLat', 'DocaLat') ?? -22.9099),
    docaLng: Number(pick(rawInc, 'docaLng', 'DocaLng') ?? -47.0626),
    emissions: {
      transportCo2eKg: Number(pick(rawEmissions, 'transportCo2eKg', 'TransportCo2eKg') ?? 0),
      productionCo2eKg: Number(pick(rawEmissions, 'productionCo2eKg', 'ProductionCo2eKg') ?? 0),
      landfillMethaneCo2eKg: Number(
        pick(rawEmissions, 'landfillMethaneCo2eKg', 'LandfillMethaneCo2eKg') ?? 0
      ),
    },
    status:
      String(pick(rawInc, 'status', 'Status')).toUpperCase() === 'MITIGATED'
        ? 'MITIGATED'
        : 'PENDING',
  };

  const receptorRecomendado = normalizeReachableReceiver(rawRec);
  const recusa: Recusa = fallbackRecusa ?? {
    id: String(auditId ?? incident.id),
    nfSaidaChave: incident.accessKey,
    nfSaidaNumero: incident.nfeNumber,
    clienteCod: incident.clientId,
    clienteNome: incident.clientName,
    itens: [
      {
        cProd: incident.ncm,
        xProd: incident.productName,
        ncm: incident.ncm,
        qtdKg: incident.refusedWeightKg,
      },
    ],
    motivo: incident.aiClassification,
    observacao: incident.infCplRaw,
    tempC: incident.tempC ?? 10,
    horasDecorridas: incident.elapsedHours,
    docaLat: incident.docaLat ?? -22.9099,
    docaLng: incident.docaLng ?? -47.0626,
    distanciaKm: incident.routeDistanceKm,
    criadoEm: new Date().toISOString(),
  };

  return {
    recusa,
    incident,
    receptorRecomendado,
    descontoSugeridoPct: Number(
      pick(raw, 'descontoSugeridoPct', 'DescontoSugeridoPct') ?? 35
    ),
    caixasEstimadas: Number(
      pick(raw, 'caixasEstimadas', 'CaixasEstimadas') ??
        Math.max(1, Math.round(incident.refusedWeightKg / 3))
    ),
  };
}

// ============================================================================
// ESTADO DETERMINÍSTICO EM MEMÓRIA (USADO EXCLUSIVAMENTE NO MODO MOCK)
// ============================================================================

let parametrosState: ParametrosSistema = clonarParametrosPadrao();
let devolucoesState: Devolucao[] = gerarDevolucoesSeed(parametrosState.pesosScore);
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
  | 'PARAMETROS_ATUALIZADOS'
  | 'DATA_SOURCE_CHANGED'
  | 'DATA_MUTATED';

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
    if (
      typeof window === 'undefined' ||
      this.sseSource ||
      apiSourceMode !== 'API'
    ) {
      return;
    }
    const streamUrl = `${apiBaseUrl}/dock-refusals/stream`;
    const sseNonce = generateRequestNonce();
    void computeHmacSignature('GET', extractPathname(streamUrl), undefined, {
      nonce: sseNonce,
    })
      .then(({ timestamp, signature }) => {
        if (this.sseSource || apiSourceMode !== 'API') return;
        try {
          const signedUrl = `${streamUrl}?ts=${encodeURIComponent(
            timestamp
          )}&nonce=${encodeURIComponent(sseNonce)}&sig=${encodeURIComponent(
            signature
          )}`;
          const source = new EventSource(signedUrl);
          source.addEventListener('DEMO_RECUSA_DOCA', (evt) => {
            try {
              const parsed = JSON.parse(
                (evt as MessageEvent).data
              ) as Record<string, unknown>;
              const normalized = normalizeDockRefusalEventPayload(parsed);
              if (normalized) {
                this.emit('DEMO_RECUSA_DOCA', normalized);
                this.emit('DATA_MUTATED', { source: 'SSE_DOCK_REFUSAL' });
              }
            } catch {
              // Ignora payload SSE malformado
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
      })
      .catch(() => {
        this.sseSource = null;
      });
  }

  disconnectSseStream() {
    if (this.sseSource) {
      this.sseSource.close();
      this.sseSource = null;
    }
  }
}

export const carbonEventBus = new CarbonEventBus();

// ============================================================================
// TESTE DE CONEXÃO & GRUPO A — GET /api/v1/dashboard/kpis
// ============================================================================

export interface DashboardKpisApiResponse {
  prejuizoTotalBRL: number;
  valorDevolvidoSemLastroBrl: number;
  devolucoesSemLastroCount: number;
  toneladasAlimentoPerdido: number;
  taxaDevolucaoMediaPct: number;
  emissaoIncorridaEvitavelTon: number;
  emissaoIncorridaRangeTon: [number, number];
  emissaoEmbutidaDesperdicadaTon: number;
  emissaoEmbutidaRangeTon: [number, number];
  economiaProjetadaTon: number;
  economiaFreteBRL: number;
  totalNfeCount: number;
  totalCteCount: number;
}

export async function obterDashboardKpis(): Promise<DashboardKpisApiResponse | null> {
  if (apiSourceMode === 'MOCK') return null;

  const raw = await fetchApiJson<Record<string, unknown>>('/dashboard/kpis');
  const rawIncRange = pick<unknown[]>(raw, 'emissaoIncorridaRangeTon', 'EmissaoIncorridaRangeTon');
  const rawEmbRange = pick<unknown[]>(raw, 'emissaoEmbutidaRangeTon', 'EmissaoEmbutidaRangeTon');
  const incTon = Number(pick(raw, 'emissaoIncorridaEvitavelTon', 'EmissaoIncorridaEvitavelTon') ?? 0);
  const embTon = Number(pick(raw, 'emissaoEmbutidaDesperdicadaTon', 'EmissaoEmbutidaDesperdicadaTon') ?? 0);

  return {
    prejuizoTotalBRL: Number(pick(raw, 'prejuizoTotalBRL', 'PrejuizoTotalBRL') ?? 0),
    valorDevolvidoSemLastroBrl: Number(pick(raw, 'valorDevolvidoSemLastroBrl', 'ValorDevolvidoSemLastroBrl') ?? 0),
    devolucoesSemLastroCount: Number(pick(raw, 'devolucoesSemLastroCount', 'DevolucoesSemLastroCount') ?? 0),
    toneladasAlimentoPerdido: Number(pick(raw, 'toneladasAlimentoPerdido', 'ToneladasAlimentoPerdido') ?? 0),
    taxaDevolucaoMediaPct: Number(pick(raw, 'taxaDevolucaoMediaPct', 'TaxaDevolucaoMediaPct') ?? 0),
    emissaoIncorridaEvitavelTon: incTon,
    emissaoIncorridaRangeTon:
      Array.isArray(rawIncRange) && rawIncRange.length >= 2
        ? [Number(rawIncRange[0]), Number(rawIncRange[1])]
        : [Number((incTon * 0.88).toFixed(1)), Number((incTon * 1.15).toFixed(1))],
    emissaoEmbutidaDesperdicadaTon: embTon,
    emissaoEmbutidaRangeTon:
      Array.isArray(rawEmbRange) && rawEmbRange.length >= 2
        ? [Number(rawEmbRange[0]), Number(rawEmbRange[1])]
        : [Number((embTon * 0.87).toFixed(1)), Number((embTon * 1.18).toFixed(1))],
    economiaProjetadaTon: Number(pick(raw, 'economiaProjetadaTon', 'EconomiaProjetadaTon') ?? 0),
    economiaFreteBRL: Number(pick(raw, 'economiaFreteBRL', 'EconomiaFreteBRL') ?? 0),
    totalNfeCount: Number(pick(raw, 'totalNfeCount', 'TotalNfeCount') ?? 0),
    totalCteCount: Number(pick(raw, 'totalCteCount', 'TotalCteCount') ?? 0),
  };
}

export async function testarConexaoApi(): Promise<ApiStatusSnapshot> {
  connectionState = 'checking';
  carbonEventBus.emit('DATA_SOURCE_CHANGED', getApiStatus());
  try {
    await fetchApiJson<Record<string, unknown>>('/dashboard/kpis', undefined, 5000);
  } catch {
    // Estado já atualizado dentro de fetchApiJson
  }
  const snap = getApiStatus();
  carbonEventBus.emit('DATA_SOURCE_CHANGED', snap);
  return snap;
}

// ============================================================================
// GRUPO B.1 & B.3 — GET /api/v1/audits/lineage-blocks & PATCH destination
// ============================================================================

export async function listarLineageBlocks(): Promise<FiscalLineageBlock[]> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<unknown[]>('/audits/lineage-blocks');
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizeLineageBlockStrict);
  }

  await simulateNetworkDelay(120);
  return [...lineageBlocksState];
}

export async function atualizarDestinoAuditItem(
  auditItemId: string,
  disposalDestination: DisposalDestination,
  usabilityPercent = 85,
  targetLocationId?: string
): Promise<FiscalLineageBlock | null> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<unknown>(
      `/audits/items/${encodeURIComponent(auditItemId)}/destination`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          disposalDestination,
          usabilityPercent,
          targetLocationId: targetLocationId || null,
        }),
      }
    );
    const updated = normalizeLineageBlockStrict(raw, 0);
    carbonEventBus.emit('DATA_MUTATED', { source: 'PATCH_DESTINATION', auditItemId });
    return updated;
  }

  await simulateNetworkDelay(120);
  let updatedBlock: FiscalLineageBlock | null = null;
  lineageBlocksState = lineageBlocksState.map((blk) => {
    const hasItem = blk.auditDocument.items.some((i) => i.id === auditItemId);
    if (!hasItem) return blk;
    const updatedItems = blk.auditDocument.items.map((item) => {
      if (item.id !== auditItemId) return item;
      const ef =
        emissionFactorsDbState.find((f) => item.ncm.startsWith(f.ncmPrefix)) ??
        emissionFactorsDbState[0];
      let newDisposal = item.returnedWeightKg * ef.landfillCo2ePerKg;
      if (disposalDestination === 'Composting') {
        newDisposal = item.returnedWeightKg * ef.compostingCo2ePerKg;
      } else if (
        disposalDestination === 'FoodBankDonation' ||
        disposalDestination === 'DiscountRedirection'
      ) {
        newDisposal = 0;
      }
      const rounded = Number(newDisposal.toFixed(1));
      const perTonKm = item.requiresRefrigeration ? 0.21 : 0.13;
      const routeKm = blk.auditDocument.routeDistanceKm > 0 ? blk.auditDocument.routeDistanceKm : 98.4;
      const oneWayCo2 = (item.returnedWeightKg / 1000) * routeKm * perTonKm;
      let newDeadFreight = Number((oneWayCo2 * 2).toFixed(1));
      if (disposalDestination === 'StoreDisposalNoReturn') {
        // Descarte em loja sem retorno: mantém 1x a ida da carga perdida (50% do ida+volta)
        newDeadFreight = Number(oneWayCo2.toFixed(1));
      } else if (
        disposalDestination === 'FoodBankDonation' ||
        disposalDestination === 'DiscountRedirection'
      ) {
        // Contrafactual: ida (1x) + frete curto de redistribuição até o receptor (~12 km)
        const diversionHopCo2 = (item.returnedWeightKg / 1000) * 12 * perTonKm;
        newDeadFreight = Number((oneWayCo2 + diversionHopCo2).toFixed(1));
      }
      return {
        ...item,
        disposalDestination,
        deadFreightCo2eKg: newDeadFreight,
        disposalCo2eKg: rounded,
        totalCo2eKg: Number((newDeadFreight + rounded).toFixed(1)),
      };
    });
    const totalDeadFreightCo2eKg = Number(
      updatedItems.reduce((acc, i) => acc + i.deadFreightCo2eKg, 0).toFixed(1)
    );
    const totalDisposalCo2eKg = Number(
      updatedItems.reduce((acc, i) => acc + i.disposalCo2eKg, 0).toFixed(1)
    );
    const anyStoreDisposal = updatedItems.some(
      (i) => i.disposalDestination === 'StoreDisposalNoReturn'
    );
    const allRescued =
      updatedItems.length > 0 &&
      updatedItems.every(
        (i) =>
          i.disposalDestination === 'FoodBankDonation' ||
          i.disposalDestination === 'DiscountRedirection'
      );
    updatedBlock = {
      ...blk,
      auditDocument: {
        ...blk.auditDocument,
        totalDeadFreightCo2eKg,
        totalDisposalCo2eKg,
        totalCo2eKg: Number(
          (totalDeadFreightCo2eKg + totalDisposalCo2eKg).toFixed(1)
        ),
        disposalScopeLabel: allRescued
          ? 'Aterro Evitado (Lei 14.016 / Escoamento)'
          : anyStoreDisposal
          ? 'Escopo 3 • Cat. 12 (Descarte Fim de Vida em Loja)'
          : 'Escopo 3 • Cat. 5 (Resíduos da Operação no CD)',
        items: updatedItems,
      },
    };
    return updatedBlock;
  });
  return updatedBlock;
}

export interface RegistrarCheckinDocaPayload {
  physicalStatus: DockPhysicalStatus;
  scaleWeightKg: number;
  measuredTempC: number;
  sanitaryCondition: DockSanitaryCondition;
  returnNfeAccessKey?: string;
  vehiclePlate?: string;
  romaneioNumber?: string;
  inspectorName?: string;
  notes?: string;
}

export interface RegistrarCheckinDocaResult {
  checkin: DockCheckinDto;
  updatedBlock: FiscalLineageBlock;
  vidaUtil: CalculoVidaUtilOutput;
}

export async function registrarCheckinDoca(
  auditIdOrBlockId: string,
  payload: RegistrarCheckinDocaPayload
): Promise<RegistrarCheckinDocaResult> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      `/audits/${encodeURIComponent(auditIdOrBlockId)}/dock-checkin`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const checkin =
      normalizeDockCheckinOptional(pick(raw, 'checkin', 'Checkin')) ?? {
        id: `chk-${Date.now()}`,
        auditId: auditIdOrBlockId,
        blockAuditId: auditIdOrBlockId,
        physicalStatus: payload.physicalStatus,
        scaleWeightKg: payload.scaleWeightKg,
        measuredTempC: payload.measuredTempC,
        sanitaryCondition: payload.sanitaryCondition,
        inspectorName: payload.inspectorName || 'Conferência Portaria/Doca',
        checkedInAtUtc: new Date().toISOString(),
      };
    const updatedBlock = normalizeLineageBlockStrict(
      pick(raw, 'updatedBlock', 'UpdatedBlock') ?? {},
      0
    );
    const ncmRef = updatedBlock.auditDocument.items[0]?.ncm ?? '08101000';
    const fator =
      parametrosState.fatoresNcm.find((f) =>
        ncmRef.startsWith(f.ncm.replace(/\D/g, '').slice(0, 4))
      ) ?? parametrosState.fatoresNcm[0];
    const vidaUtil = calcularVidaUtilRestante({
      vidaUtilBaseHoras: fator.vidaUtilBaseHoras,
      tempReferenciaC: fator.tempReferenciaC,
      tempAtualC: payload.measuredTempC,
      horasDecorridas: 2.5,
    });
    carbonEventBus.emit('DATA_MUTATED', {
      source: 'DOCK_CHECKIN',
      auditId: auditIdOrBlockId,
    });
    return { checkin, updatedBlock, vidaUtil };
  }

  await simulateNetworkDelay(140);
  let targetBlock =
    lineageBlocksState.find(
      (b) =>
        b.auditDocument.id === auditIdOrBlockId ||
        b.idGuidBlockAudit === auditIdOrBlockId
    ) ?? lineageBlocksState[0];

  const checkin: DockCheckinDto = {
    id: `chk-mock-${Date.now()}`,
    auditId: targetBlock.auditDocument.id,
    blockAuditId: targetBlock.idGuidBlockAudit,
    returnNfeAccessKey:
      payload.returnNfeAccessKey ?? targetBlock.returnNfes[0]?.accessKey,
    physicalStatus: payload.physicalStatus,
    scaleWeightKg: payload.scaleWeightKg,
    measuredTempC: payload.measuredTempC,
    sanitaryCondition: payload.sanitaryCondition,
    vehiclePlate: payload.vehiclePlate?.trim().toUpperCase() || undefined,
    romaneioNumber: payload.romaneioNumber?.trim() || undefined,
    inspectorName: payload.inspectorName?.trim() || 'Conferência Portaria/Doca',
    notes: payload.notes?.trim() || undefined,
    checkedInAtUtc: new Date().toISOString(),
  };

  lineageBlocksState = lineageBlocksState.map((blk) => {
    if (blk.idGuidBlockAudit !== targetBlock.idGuidBlockAudit) return blk;

    const routeKm = blk.auditDocument.routeDistanceKm > 0 ? blk.auditDocument.routeDistanceKm : 98.4;
    const updatedItems = blk.auditDocument.items.map((it) => {
      const perTonKm = it.requiresRefrigeration ? 0.21 : 0.13;
      const oneWayCo2 = Number(
        ((it.returnedWeightKg / 1000) * routeKm * perTonKm).toFixed(1)
      );
      if (payload.physicalStatus === 'NO_PHYSICAL_ENTRY') {
        return {
          ...it,
          deadFreightCo2eKg: 0,
          disposalCo2eKg: 0,
          totalCo2eKg: 0,
        };
      }
      if (payload.physicalStatus === 'DISPOSED_AT_STORE') {
        return {
          ...it,
          disposalDestination: 'StoreDisposalNoReturn' as DisposalDestination,
          deadFreightCo2eKg: oneWayCo2,
          totalCo2eKg: Number((oneWayCo2 + it.disposalCo2eKg).toFixed(1)),
        };
      }
      return it;
    });

    const totalDead = Number(
      updatedItems.reduce((s, i) => s + i.deadFreightCo2eKg, 0).toFixed(1)
    );
    const totalDisp = Number(
      updatedItems.reduce((s, i) => s + i.disposalCo2eKg, 0).toFixed(1)
    );
    const totalItemsLoss = updatedItems.reduce(
      (s, i) => s + i.returnedTotalValue,
      0
    );

    const nextBlock: FiscalLineageBlock = {
      ...blk,
      auditDocument: {
        ...blk.auditDocument,
        totalDeadFreightCo2eKg: totalDead,
        totalDisposalCo2eKg: totalDisp,
        totalCo2eKg: Number((totalDead + totalDisp).toFixed(1)),
        integrityScore:
          payload.physicalStatus === 'NO_PHYSICAL_ENTRY'
            ? Math.min(blk.auditDocument.integrityScore, 35)
            : blk.auditDocument.integrityScore,
        unbackedReturnValueBrl:
          payload.physicalStatus === 'NO_PHYSICAL_ENTRY'
            ? totalItemsLoss
            : blk.auditDocument.unbackedReturnValueBrl,
        transportScopeLabel:
          payload.physicalStatus === 'NO_PHYSICAL_ENTRY'
            ? 'Sem Transporte Real (Apenas NF-e)'
            : payload.physicalStatus === 'DISPOSED_AT_STORE'
            ? 'Escopo 3 • Cat. 4 (Apenas Ida — Sem Retorno)'
            : blk.auditDocument.transportScopeLabel,
        disposalScopeLabel:
          payload.physicalStatus === 'NO_PHYSICAL_ENTRY'
            ? 'Sem Descarte Físico (Contestação)'
            : payload.physicalStatus === 'DISPOSED_AT_STORE'
            ? 'Escopo 3 • Cat. 12 (Descarte Fim de Vida em Loja)'
            : blk.auditDocument.disposalScopeLabel,
        lossReasonSummary: `Check-in Doca (${payload.physicalStatus}) • ${payload.measuredTempC}°C • ${payload.scaleWeightKg} kg • ${checkin.inspectorName}`,
        latestDockCheckin: checkin,
        items: updatedItems,
      },
    };
    targetBlock = nextBlock;
    return nextBlock;
  });

  const ncmRef = targetBlock.auditDocument.items[0]?.ncm ?? '08101000';
  const fator =
    parametrosState.fatoresNcm.find((f) =>
      ncmRef.startsWith(f.ncm.replace(/\D/g, '').slice(0, 4))
    ) ?? parametrosState.fatoresNcm[0];
  const vidaUtil = calcularVidaUtilRestante({
    vidaUtilBaseHoras: fator.vidaUtilBaseHoras,
    tempReferenciaC: fator.tempReferenciaC,
    tempAtualC: payload.measuredTempC,
    horasDecorridas: 2.5,
  });

  carbonEventBus.emit('DATA_MUTATED', {
    source: 'DOCK_CHECKIN_MOCK',
    auditId: targetBlock.auditDocument.id,
  });

  return { checkin, updatedBlock: targetBlock, vidaUtil };
}

// ============================================================================
// GRUPO B.2 — GET /api/v1/audits/returns & GET /api/v1/audits/returns/{id}
// ============================================================================

export type SeveridadeFiltroAuditoria =
  | 'ALL'
  | 'DIVERGENTE'
  | 'SEM_LASTRO'
  | 'OK'
  | SeveridadeFalha;

export interface FiltroDevolucoes {
  severidade?: SeveridadeFiltroAuditoria;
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

export interface PaginatedReturnsMatrixResult {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  resumo: ResumoAuditoriaIntegridade;
  items: Devolucao[];
}

export interface ReturnAuditInspectionResult {
  id: string;
  numeroNfe: string;
  chaveDevolucaoCompleta: string;
  refNFeCompleta: string;
  xmlSanitizado: string;
  score: number;
  status: StatusIntegridadeDevolucao;
  falhas: Falha[];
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

function computeMockAuditSummary(list: Devolucao[]): ResumoAuditoriaIntegridade {
  const totalAuditadas = list.length;
  const semLastroList = list.filter((d) => isDevolucaoSemLastro(d.falhas));
  const valorDevolvidoSemLastroBrl = semLastroList.reduce(
    (acc, d) => acc + d.valor,
    0
  );
  const comSuspeitaCount = list.filter((d) => d.status !== 'OK').length;
  const somaScores = list.reduce((acc, d) => acc + d.score, 0);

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

export async function listarMatrizDevolucoes(
  filtros?: FiltroDevolucoes
): Promise<PaginatedReturnsMatrixResult> {
  const page = Math.max(1, filtros?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filtros?.pageSize ?? 20));

  if (apiSourceMode === 'API') {
    const params = new URLSearchParams();
    if (filtros?.severidade && filtros.severidade !== 'ALL') {
      params.set('severidade', filtros.severidade);
    }
    if (filtros?.clienteCod && filtros.clienteCod !== 'ALL') {
      params.set('clienteCod', filtros.clienteCod);
    }
    if (filtros?.regra && filtros.regra !== 'ALL') {
      params.set('regra', filtros.regra);
    }
    if (filtros?.valorMin !== undefined && !Number.isNaN(filtros.valorMin)) {
      params.set('valorMin', String(filtros.valorMin));
    }
    if (filtros?.valorMax !== undefined && !Number.isNaN(filtros.valorMax)) {
      params.set('valorMax', String(filtros.valorMax));
    }
    if (filtros?.busca && filtros.busca.trim()) {
      params.set('busca', filtros.busca.trim());
    }
    params.set('page', String(page));
    params.set('pageSize', String(pageSize));

    const raw = await fetchApiJson<Record<string, unknown>>(
      `/audits/returns?${params.toString()}`
    );
    const rawItems = pick<unknown[]>(raw, 'items', 'Items');
    const items = Array.isArray(rawItems)
      ? rawItems.map(normalizeDevolucaoStrict)
      : [];
    const rawResumo = pick<Record<string, unknown>>(raw, 'resumo', 'Resumo') ?? {};

    return {
      page: Number(pick(raw, 'page', 'Page') ?? page),
      pageSize: Number(pick(raw, 'pageSize', 'PageSize') ?? pageSize),
      totalCount: Number(pick(raw, 'totalCount', 'TotalCount') ?? items.length),
      totalPages: Math.max(1, Number(pick(raw, 'totalPages', 'TotalPages') ?? 1)),
      resumo: {
        totalAuditadas: Number(pick(rawResumo, 'totalAuditadas', 'TotalAuditadas') ?? 0),
        valorDevolvidoSemLastroBrl: Number(
          pick(rawResumo, 'valorDevolvidoSemLastroBrl', 'ValorDevolvidoSemLastroBrl') ?? 0
        ),
        devolucoesSemLastroCount: Number(
          pick(rawResumo, 'devolucoesSemLastroCount', 'DevolucoesSemLastroCount') ?? 0
        ),
        percentualComSuspeita: Number(
          pick(rawResumo, 'percentualComSuspeita', 'PercentualComSuspeita') ?? 0
        ),
        scoreMedio: Number(pick(rawResumo, 'scoreMedio', 'ScoreMedio') ?? 100),
      },
      items,
    };
  }

  await simulateNetworkDelay(130);
  recalcularScoresComParametrosAtuais();

  const globalResumo = computeMockAuditSummary(devolucoesState);
  let sortByPriority = false;

  const filtered = devolucoesState.filter((d) => {
    if (filtros?.severidade && filtros.severidade !== 'ALL') {
      if (filtros.severidade === 'DIVERGENTE') {
        if (d.falhas.length === 0 && d.status === 'OK') return false;
        sortByPriority = true;
      } else if (filtros.severidade === 'SEM_LASTRO') {
        if (
          !d.falhas.some(
            (f) => f.severidade === 'CRITICA' || f.severidade === 'ALTA'
          )
        ) {
          return false;
        }
        sortByPriority = true;
      } else if (filtros.severidade === 'OK') {
        if (d.falhas.length > 0 || d.status !== 'OK') return false;
      } else {
        if (!d.falhas.some((f) => f.severidade === filtros.severidade)) {
          return false;
        }
        sortByPriority = true;
      }
    }
    if (filtros?.clienteCod && filtros.clienteCod !== 'ALL') {
      if (d.clienteCod !== filtros.clienteCod) return false;
    }
    if (filtros?.regra && filtros.regra !== 'ALL') {
      if (!d.falhas.some((f) => f.regra.startsWith(filtros.regra!))) return false;
    }
    if (filtros?.valorMin !== undefined && !Number.isNaN(filtros.valorMin) && d.valor < filtros.valorMin) {
      return false;
    }
    if (filtros?.valorMax !== undefined && !Number.isNaN(filtros.valorMax) && d.valor > filtros.valorMax) {
      return false;
    }
    if (filtros?.busca && filtros.busca.trim() !== '') {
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

  const ordered = sortByPriority
    ? [...filtered].sort((a, b) => a.score - b.score || b.valor - a.valor)
    : filtered;

  const totalCount = ordered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    page: safePage,
    pageSize,
    totalCount,
    totalPages,
    resumo: globalResumo,
    items: ordered.slice(start, start + pageSize),
  };
}

export async function listarDevolucoes(
  filtros?: FiltroDevolucoes
): Promise<Devolucao[]> {
  const matrix = await listarMatrizDevolucoes({
    ...filtros,
    page: filtros?.page ?? 1,
    pageSize: filtros?.pageSize ?? 60,
  });
  return matrix.items;
}

export async function obterResumoAuditoria(): Promise<ResumoAuditoriaIntegridade> {
  if (apiSourceMode === 'API') {
    const matrix = await listarMatrizDevolucoes({ page: 1, pageSize: 1 });
    return matrix.resumo;
  }
  await simulateNetworkDelay(100);
  recalcularScoresComParametrosAtuais();
  return computeMockAuditSummary(devolucoesState);
}

export async function inspecionarDevolucaoPorId(
  returnNfeId: string
): Promise<ReturnAuditInspectionResult | null> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      `/audits/returns/${encodeURIComponent(returnNfeId)}`
    );
    const rawFalhas = pick<unknown[]>(raw, 'falhas', 'Falhas');
    const falhas = Array.isArray(rawFalhas)
      ? rawFalhas.map(normalizeFalhaStrict)
      : [];
    const score = Number(pick(raw, 'score', 'Score') ?? 100);
    const rawStatus = String(pick(raw, 'status', 'Status') ?? '').toUpperCase();
    const status: StatusIntegridadeDevolucao =
      rawStatus === 'OK' || rawStatus === 'SUSPEITA' || rawStatus === 'CRITICA'
        ? rawStatus
        : classificarStatusDevolucao(score, falhas);

    return {
      id: String(pick(raw, 'id', 'Id') ?? returnNfeId),
      numeroNfe: String(pick(raw, 'numeroNfe', 'NumeroNfe') ?? ''),
      chaveDevolucaoCompleta: String(
        pick(raw, 'chaveDevolucaoCompleta', 'ChaveDevolucaoCompleta') ?? ''
      ),
      refNFeCompleta: String(pick(raw, 'refNFeCompleta', 'RefNFeCompleta') ?? ''),
      xmlSanitizado: String(pick(raw, 'xmlSanitizado', 'XmlSanitizado') ?? ''),
      score,
      status,
      falhas,
    };
  }

  await simulateNetworkDelay(100);
  const found = devolucoesState.find((d) => d.id === returnNfeId);
  if (!found) return null;
  return {
    id: found.id,
    numeroNfe: found.numeroNfe,
    chaveDevolucaoCompleta: found.chaveDevolucao,
    refNFeCompleta: found.refNFe,
    xmlSanitizado: found.xml,
    score: found.score,
    status: found.status,
    falhas: found.falhas,
  };
}

export async function injetarDevolucaoSuspeita(): Promise<Devolucao> {
  await simulateNetworkDelay(180);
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
  if (apiSourceMode === 'API') {
    const blocks = await listarLineageBlocks();
    return blocks
      .filter((b) => b.parentSaleNfe.accessKey.replace(/\D/g, '').length === 44)
      .map((b) => {
        const p = b.parentSaleNfe;
        return {
          chave: p.accessKey,
          numero: String(p.nNF).padStart(9, '0').replace(/(\d{3})(\d{3})(\d{3})/, '$1.$2.$3'),
          serie: p.accessKey.slice(22, 25) || '001',
          dhEmi: p.dhEmi,
          clienteCod: p.dest.cnpjCpf ? `CLI-${p.dest.cnpjCpf.slice(0, 5)}` : 'CLI-API',
          clienteNome: p.dest.xNome || 'Cliente Destinatário',
          clienteCnpj: p.dest.cnpjCpf || '',
          cidadeUf: `${p.dest.xMun || b.auditDocument.destinationMunName} - ${p.dest.uf || 'SP'}`,
          docaLat: b.routeCache.destinationLat,
          docaLng: b.routeCache.destinationLon,
          distanciaRotaKm: b.routeCache.distanceKm || b.auditDocument.routeDistanceKm,
          itens: p.itens.map((it) => ({
            cProd: it.cProd,
            xProd: it.xProd,
            ncm: it.ncm,
            qtdEnviadaKg: it.qCom,
            valorUnitBrl: it.qCom > 0 ? Number((it.vProd / it.qCom).toFixed(2)) : 0,
            tempIdealC: 4,
          })),
        };
      });
  }

  await simulateNetworkDelay(100);
  return [...NOTAS_SAIDA_MOCK];
}

export async function buscarNotaSaidaPorChave(
  chave44: string
): Promise<NotaFiscalSaidaMock | null> {
  const limpo = chave44.replace(/\D/g, '');

  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      `/nfe-saida/by-key/${encodeURIComponent(limpo)}`
    );
    const rawItens = pick<unknown[]>(raw, 'itens', 'Itens');
    const itens = Array.isArray(rawItens)
      ? rawItens.map((it) => {
          const io = (it as Record<string, unknown>) ?? {};
          const qCom = Number(pick(io, 'qtdEnviadaKg', 'QtdEnviadaKg') ?? pick(io, 'qCom', 'QCom') ?? 0);
          const vProd = Number(pick(io, 'vProd', 'VProd') ?? 0);
          return {
            cProd: String(pick(io, 'cProd', 'CProd') ?? ''),
            xProd: String(pick(io, 'xProd', 'XProd') ?? 'Item NF-e'),
            ncm: String(pick(io, 'ncm', 'Ncm') ?? io.NCM ?? ''),
            qtdEnviadaKg: qCom,
            valorUnitBrl: Number(
              pick(io, 'valorUnitBrl', 'ValorUnitBrl') ??
                (qCom > 0 ? Number((vProd / qCom).toFixed(2)) : 0)
            ),
            tempIdealC: Number(pick(io, 'tempIdealC', 'TempIdealC') ?? 4),
          };
        })
      : [];

    return {
      chave: String(pick(raw, 'chave', 'Chave') ?? limpo),
      numero: String(pick(raw, 'numero', 'Numero') ?? ''),
      serie: String(pick(raw, 'serie', 'Serie') ?? '001'),
      dhEmi: String(pick(raw, 'dhEmi', 'DhEmi') ?? new Date().toISOString()),
      clienteCod: String(pick(raw, 'clienteCod', 'ClienteCod') ?? ''),
      clienteNome: String(pick(raw, 'clienteNome', 'ClienteNome') ?? 'Cliente'),
      clienteCnpj: String(pick(raw, 'clienteCnpj', 'ClienteCnpj') ?? ''),
      cidadeUf: String(pick(raw, 'cidadeUf', 'CidadeUf') ?? ''),
      docaLat: Number(pick(raw, 'docaLat', 'DocaLat') ?? pick(raw, 'destinationLat', 'DestinationLat') ?? -22.9099),
      docaLng: Number(pick(raw, 'docaLng', 'DocaLng') ?? pick(raw, 'destinationLon', 'DestinationLon') ?? -47.0626),
      distanciaRotaKm: Number(pick(raw, 'distanciaRotaKm', 'DistanciaRotaKm') ?? pick(raw, 'distanceKm', 'DistanceKm') ?? 0),
      itens,
    };
  }

  await simulateNetworkDelay(140);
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
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>('/dock-refusals', {
      method: 'POST',
      body: JSON.stringify({
        nfSaidaChave: input.nfSaidaChave.replace(/\D/g, ''),
        itens: input.itens.map((i) => ({ cProd: i.cProd, qtdKg: i.qtdKg })),
        motivo: input.motivo,
        tempC: input.tempC,
        observacao: input.observacao || null,
        horasDecorridas: input.horasDecorridas ?? null,
      }),
    });

    const novaRecusa: Recusa = {
      ...input,
      id: String(pick(raw, 'auditId', 'AuditId') ?? `recusa-${Date.now()}`),
      criadoEm: new Date().toISOString(),
    };
    const detail = normalizeDockRefusalEventPayload(raw, novaRecusa);
    if (!detail) {
      throw new ApiError({
        status: 500,
        title: 'Resposta inesperada da API',
        detail: 'POST /api/v1/dock-refusals não retornou o incidente e o receptor recomendado.',
      });
    }

    carbonEventBus.emit('DEMO_RECUSA_DOCA', detail);
    carbonEventBus.emit('DATA_MUTATED', { source: 'POST_DOCK_REFUSAL' });
    return detail;
  }

  await simulateNetworkDelay(180);
  const novaRecusa: Recusa = {
    ...input,
    id: `recusa-${Date.now()}`,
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

  const pesoTotalRecusadoKg = novaRecusa.itens.reduce((acc, it) => acc + it.qtdKg, 0);
  const ncmParam =
    parametrosState.fatoresNcm.find((f) => f.ncm === itemPrincipal.ncm) ??
    parametrosState.fatoresNcm[0];

  const valorTotalBrl = novaRecusa.itens.reduce(
    (acc, it) => acc + it.qtdKg * (it.valorUnitBrl ?? ncmParam.precoReferenciaBrlKg),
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
    (pesoTotalRecusadoKg * parametrosState.fatorMetanoAterroKgCo2ePorKg.valor).toFixed(1)
  );

  const aiClass = normalizeAiClassification(novaRecusa.motivo);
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
      novaRecusa.clienteNome ?? 'Supermercados Bandeirantes Campinas (CLI-00104)',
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

export interface IsochroneMapResult {
  vidaUtil: CalculoVidaUtilOutput & {
    vidaUtilBaseHoras: number;
    tempReferenciaC: number;
  };
  isocrona: IsocronaResult;
  receptores: ReceptorAlcancavel[];
  todosReceptores: Receptor[];
}

export async function obterIsocronaEReceptores(
  lat: number,
  lng: number,
  minutosJanela: number,
  ncm = '0810',
  tempAtualC = 11.5,
  horasDecorridas = 3.5
): Promise<IsochroneMapResult> {
  if (apiSourceMode === 'API') {
    const qs = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      ncm: ncm.replace(/\D/g, ''),
      tempAtualC: String(tempAtualC),
      horasDecorridas: String(horasDecorridas),
    });

    const raw = await fetchApiJson<Record<string, unknown>>(
      `/map/isochrone?${qs.toString()}`
    );

    const rawVida = pick<Record<string, unknown>>(raw, 'vidaUtil', 'VidaUtil') ?? {};
    const rawIso = pick<Record<string, unknown>>(raw, 'isocrona', 'Isocrona') ?? {};
    const rawReceptores = pick<unknown[]>(raw, 'receptoresAlcancaveis', 'ReceptoresAlcancaveis');
    const rawTodos = pick<unknown[]>(raw, 'todosReceptores', 'TodosReceptores');

    const rawCentro = pick<unknown[]>(rawIso, 'centro', 'Centro');
    const rawPoligono = pick<unknown[]>(rawIso, 'poligono', 'Poligono');

    return {
      vidaUtil: {
        vidaUtilBaseHoras: Number(pick(rawVida, 'vidaUtilBaseHoras', 'VidaUtilBaseHoras') ?? 24),
        tempReferenciaC: Number(pick(rawVida, 'tempReferenciaC', 'TempReferenciaC') ?? 4),
        vidaUtilAjustadaHoras: Number(pick(rawVida, 'vidaUtilAjustadaHoras', 'VidaUtilAjustadaHoras') ?? 0),
        horasRestantes: Number(pick(rawVida, 'horasRestantes', 'HorasRestantes') ?? 0),
        minutosRestantesTotal: Number(pick(rawVida, 'minutosRestantesTotal', 'MinutosRestantesTotal') ?? 0),
        percentualRestante: Number(pick(rawVida, 'percentualRestante', 'PercentualRestante') ?? 0),
        fatorAceleracaoQ10: Number(pick(rawVida, 'fatorQ10', 'FatorQ10') ?? 1),
        formatado: String(pick(rawVida, 'formatado', 'Formatado') ?? '0h00 restantes'),
        critico: Boolean(pick(rawVida, 'critico', 'Critico') ?? false),
        alerta: Boolean(pick(rawVida, 'alerta', 'Alerta') ?? false),
        expirado: Boolean(pick(rawVida, 'expirado', 'Expirado') ?? false),
      },
      isocrona: {
        centro:
          Array.isArray(rawCentro) && rawCentro.length >= 2
            ? [Number(rawCentro[0]), Number(rawCentro[1])]
            : [lat, lng],
        minutos: Number(pick(rawIso, 'minutos', 'Minutos') ?? minutosJanela),
        velocidadeMediaKmh: Number(pick(rawIso, 'velocidadeMediaKmh', 'VelocidadeMediaKmh') ?? 38),
        raioMedioKm: Number(pick(rawIso, 'raioMedioKm', 'RaioMedioKm') ?? 10),
        poligono: Array.isArray(rawPoligono)
          ? rawPoligono.map((pt) => {
              const pair = pt as number[];
              return [Number(pair[0]), Number(pair[1])] as [number, number];
            })
          : [],
        rotulo: String(pick(rawIso, 'rotulo', 'Rotulo') ?? 'Isócrona Q10=2'),
      },
      receptores: Array.isArray(rawReceptores)
        ? rawReceptores.map(normalizeReachableReceiver)
        : [],
      todosReceptores: Array.isArray(rawTodos)
        ? rawTodos.map((r) => {
            const ro = (r as Record<string, unknown>) ?? {};
            return {
              id: String(pick(ro, 'id', 'Id') ?? ''),
              nome: String(pick(ro, 'nome', 'Nome') ?? ''),
              tipo: normalizeTipoReceptor(pick(ro, 'tipo', 'Tipo')),
              lat: Number(pick(ro, 'lat', 'Lat') ?? 0),
              lng: Number(pick(ro, 'lng', 'Lng') ?? 0),
              regiaoDoca: (String(pick(ro, 'regiaoDoca', 'RegiaoDoca') ?? 'Campinas') as Receptor['regiaoDoca']),
              endereco: String(pick(ro, 'endereco', 'Endereco') ?? ''),
              capacidadeRecebimentoKg: Number(pick(ro, 'capacidadeRecebimentoKg', 'CapacidadeRecebimentoKg') ?? 0),
            };
          })
        : [],
    };
  }

  const prefix = ncm.replace(/\D/g, '').slice(0, 4);
  const fatorNcm =
    parametrosState.fatoresNcm.find((f) =>
      f.ncm.replace(/\D/g, '').startsWith(prefix)
    ) ?? parametrosState.fatoresNcm[0];

  const vidaUtilCalc = calcularVidaUtilRestante({
    vidaUtilBaseHoras: fatorNcm.vidaUtilBaseHoras,
    tempReferenciaC: fatorNcm.tempReferenciaC,
    tempAtualC,
    horasDecorridas,
  });

  const vel = parametrosState.velocidadeMediaUrbanaKmh.valor;
  const janelaEfetiva = Math.max(15, Math.min(180, vidaUtilCalc.minutosRestantesTotal || minutosJanela));
  const isocrona = getIsocrona(lat, lng, janelaEfetiva, vel);
  const receptores = filtrarReceptoresPorIsocrona(
    lat,
    lng,
    RECEPTORES_MOCK,
    janelaEfetiva,
    vel
  );

  return {
    vidaUtil: {
      ...vidaUtilCalc,
      vidaUtilBaseHoras: fatorNcm.vidaUtilBaseHoras,
      tempReferenciaC: fatorNcm.tempReferenciaC,
    },
    isocrona,
    receptores,
    todosReceptores: RECEPTORES_MOCK,
  };
}

// ============================================================================
// GRUPO E — GET /api/v1/parameters & PUT /api/v1/parameters/emission-factors/{id}
// ============================================================================

let transportFactorsDbState: TransportEmissionFactorEntityDto[] = JSON.parse(
  JSON.stringify(TRANSPORT_EMISSION_FACTORS_SEED)
) as TransportEmissionFactorEntityDto[];

let stopWordsDbState: AuditStopWordEntityDto[] = AUDIT_STOP_WORDS_SEED.map(
  (w, i) => ({
    id: `sw-mock-${i}`,
    word: w,
    active: true,
  })
);

export interface ParametrosBackendPayload {
  emissionFactors: EmissionFactorEntityDto[];
  transportEmissionFactors: TransportEmissionFactorEntityDto[];
  auditStopWords: string[];
  auditStopWordEntities: AuditStopWordEntityDto[];
}

export interface ReprocessHistoryResult {
  totalBlocosReprocessados: number;
  totalItensRecalculados: number;
  executadoEmUtc: string;
  mensagem: string;
}

export async function obterParametrosBackend(): Promise<ParametrosBackendPayload> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>('/parameters');
    const rawFactors = pick<unknown[]>(raw, 'emissionFactors', 'EmissionFactors');
    const rawTransport = pick<unknown[]>(
      raw,
      'transportEmissionFactors',
      'TransportEmissionFactors'
    );
    const rawStopWords = pick<unknown[]>(raw, 'auditStopWords', 'AuditStopWords');

    const emissionFactors: EmissionFactorEntityDto[] = Array.isArray(rawFactors)
      ? rawFactors.map((f, i) => {
          const fo = (f as Record<string, unknown>) ?? {};
          return {
            id: String(pick(fo, 'id', 'Id') ?? `ef-${i}`),
            ncmPrefix: String(pick(fo, 'ncmPrefix', 'NcmPrefix') ?? ''),
            categoryName: String(pick(fo, 'categoryName', 'CategoryName') ?? ''),
            productionCo2ePerKg: Number(pick(fo, 'productionCo2ePerKg', 'ProductionCo2ePerKg') ?? 0),
            requiresRefrigeration: Boolean(pick(fo, 'requiresRefrigeration', 'RequiresRefrigeration') ?? false),
            landfillCo2ePerKg: Number(pick(fo, 'landfillCo2ePerKg', 'LandfillCo2ePerKg') ?? 0),
            compostingCo2ePerKg: Number(pick(fo, 'compostingCo2ePerKg', 'CompostingCo2ePerKg') ?? 0),
            averageWeightPerBoxKg:
              pick(fo, 'averageWeightPerBoxKg', 'AverageWeightPerBoxKg') != null
                ? Number(pick(fo, 'averageWeightPerBoxKg', 'AverageWeightPerBoxKg'))
                : undefined,
            sourceReference: String(pick(fo, 'sourceReference', 'SourceReference') ?? ''),
          };
        })
      : [];

    const transportEmissionFactors: TransportEmissionFactorEntityDto[] = Array.isArray(
      rawTransport
    )
      ? rawTransport.map((t, i) => {
          const to = (t as Record<string, unknown>) ?? {};
          return {
            id: String(pick(to, 'id', 'Id') ?? `tf-${i}`),
            code: String(pick(to, 'code', 'Code') ?? 'DRY_TRUCK'),
            description: String(pick(to, 'description', 'Description') ?? ''),
            co2ePerTonKm: Number(pick(to, 'co2ePerTonKm', 'Co2ePerTonKm') ?? 0),
            sourceReference: String(pick(to, 'sourceReference', 'SourceReference') ?? ''),
            active: Boolean(pick(to, 'active', 'Active') ?? true),
          };
        })
      : [];

    const auditStopWordEntities: AuditStopWordEntityDto[] = Array.isArray(rawStopWords)
      ? rawStopWords
          .map((item, i) => {
            if (typeof item === 'string') {
              return { id: `sw-${i}`, word: item, active: true };
            }
            const so = (item as Record<string, unknown>) ?? {};
            return {
              id: String(pick(so, 'id', 'Id') ?? `sw-${i}`),
              word: String(pick(so, 'word', 'Word') ?? ''),
              active: Boolean(pick(so, 'active', 'Active') ?? true),
            };
          })
          .filter((x) => Boolean(x.word))
      : [];

    return {
      emissionFactors,
      transportEmissionFactors,
      auditStopWords: auditStopWordEntities.map((s) => s.word),
      auditStopWordEntities,
    };
  }

  await simulateNetworkDelay(110);
  return {
    emissionFactors: [...emissionFactorsDbState],
    transportEmissionFactors: [...transportFactorsDbState],
    auditStopWords: stopWordsDbState.map((s) => s.word),
    auditStopWordEntities: [...stopWordsDbState],
  };
}

export async function criarEmissionFactorBackend(
  dto: Omit<EmissionFactorEntityDto, 'id'>
): Promise<EmissionFactorEntityDto> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      '/parameters/emission-factors',
      {
        method: 'POST',
        body: JSON.stringify({
          ncmPrefix: dto.ncmPrefix,
          categoryName: dto.categoryName,
          productionCo2ePerKg: dto.productionCo2ePerKg,
          requiresRefrigeration: dto.requiresRefrigeration,
          landfillCo2ePerKg: dto.landfillCo2ePerKg,
          compostingCo2ePerKg: dto.compostingCo2ePerKg,
          averageWeightPerBoxKg:
            dto.averageWeightPerBoxKg && dto.averageWeightPerBoxKg > 0
              ? dto.averageWeightPerBoxKg
              : null,
          sourceReference: dto.sourceReference,
        }),
      }
    );
    const created: EmissionFactorEntityDto = {
      id: String(pick(raw, 'id', 'Id') ?? `ef-${Date.now()}`),
      ncmPrefix: String(pick(raw, 'ncmPrefix', 'NcmPrefix') ?? dto.ncmPrefix),
      categoryName: String(pick(raw, 'categoryName', 'CategoryName') ?? dto.categoryName),
      productionCo2ePerKg: Number(pick(raw, 'productionCo2ePerKg', 'ProductionCo2ePerKg') ?? dto.productionCo2ePerKg),
      requiresRefrigeration: Boolean(pick(raw, 'requiresRefrigeration', 'RequiresRefrigeration') ?? dto.requiresRefrigeration),
      landfillCo2ePerKg: Number(pick(raw, 'landfillCo2ePerKg', 'LandfillCo2ePerKg') ?? dto.landfillCo2ePerKg),
      compostingCo2ePerKg: Number(pick(raw, 'compostingCo2ePerKg', 'CompostingCo2ePerKg') ?? dto.compostingCo2ePerKg),
      averageWeightPerBoxKg:
        pick(raw, 'averageWeightPerBoxKg', 'AverageWeightPerBoxKg') != null
          ? Number(pick(raw, 'averageWeightPerBoxKg', 'AverageWeightPerBoxKg'))
          : undefined,
      sourceReference: String(pick(raw, 'sourceReference', 'SourceReference') ?? dto.sourceReference),
    };
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'POST_EMISSION_FACTOR', id: created.id });
    return created;
  }

  await simulateNetworkDelay(90);
  const created: EmissionFactorEntityDto = {
    ...dto,
    id: `ef-mock-${Date.now()}`,
  };
  emissionFactorsDbState = [...emissionFactorsDbState, created];
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return created;
}

export async function atualizarEmissionFactorBackend(
  id: string,
  dto: EmissionFactorEntityDto
): Promise<EmissionFactorEntityDto> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      `/parameters/emission-factors/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          ncmPrefix: dto.ncmPrefix,
          productionCo2ePerKg: dto.productionCo2ePerKg,
          landfillCo2ePerKg: dto.landfillCo2ePerKg,
          compostingCo2ePerKg: dto.compostingCo2ePerKg,
          averageWeightPerBoxKg:
            dto.averageWeightPerBoxKg && dto.averageWeightPerBoxKg > 0
              ? dto.averageWeightPerBoxKg
              : null,
          sourceReference: dto.sourceReference,
          categoryName: dto.categoryName,
          requiresRefrigeration: dto.requiresRefrigeration,
        }),
      }
    );

    const updated: EmissionFactorEntityDto = {
      id: String(pick(raw, 'id', 'Id') ?? id),
      ncmPrefix: String(pick(raw, 'ncmPrefix', 'NcmPrefix') ?? dto.ncmPrefix),
      categoryName: String(pick(raw, 'categoryName', 'CategoryName') ?? dto.categoryName),
      productionCo2ePerKg: Number(pick(raw, 'productionCo2ePerKg', 'ProductionCo2ePerKg') ?? dto.productionCo2ePerKg),
      requiresRefrigeration: Boolean(pick(raw, 'requiresRefrigeration', 'RequiresRefrigeration') ?? dto.requiresRefrigeration),
      landfillCo2ePerKg: Number(pick(raw, 'landfillCo2ePerKg', 'LandfillCo2ePerKg') ?? dto.landfillCo2ePerKg),
      compostingCo2ePerKg: Number(pick(raw, 'compostingCo2ePerKg', 'CompostingCo2ePerKg') ?? dto.compostingCo2ePerKg),
      averageWeightPerBoxKg:
        pick(raw, 'averageWeightPerBoxKg', 'AverageWeightPerBoxKg') != null
          ? Number(pick(raw, 'averageWeightPerBoxKg', 'AverageWeightPerBoxKg'))
          : undefined,
      sourceReference: String(pick(raw, 'sourceReference', 'SourceReference') ?? dto.sourceReference),
    };
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'PUT_EMISSION_FACTOR', id });
    return updated;
  }

  await simulateNetworkDelay(100);
  emissionFactorsDbState = emissionFactorsDbState.map((f) =>
    f.id === id ? dto : f
  );
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return dto;
}

export async function removerEmissionFactorBackend(id: string): Promise<void> {
  if (apiSourceMode === 'API') {
    await fetchApiJson<void>(
      `/parameters/emission-factors/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'DELETE_EMISSION_FACTOR', id });
    return;
  }

  await simulateNetworkDelay(80);
  emissionFactorsDbState = emissionFactorsDbState.filter((f) => f.id !== id);
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
}

export async function criarTransportFactorBackend(
  dto: Omit<TransportEmissionFactorEntityDto, 'id'>
): Promise<TransportEmissionFactorEntityDto> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      '/parameters/transport-factors',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      }
    );
    const created: TransportEmissionFactorEntityDto = {
      id: String(pick(raw, 'id', 'Id') ?? `tf-${Date.now()}`),
      code: String(pick(raw, 'code', 'Code') ?? dto.code),
      description: String(pick(raw, 'description', 'Description') ?? dto.description),
      co2ePerTonKm: Number(pick(raw, 'co2ePerTonKm', 'Co2ePerTonKm') ?? dto.co2ePerTonKm),
      sourceReference: String(pick(raw, 'sourceReference', 'SourceReference') ?? dto.sourceReference),
      active: Boolean(pick(raw, 'active', 'Active') ?? dto.active),
    };
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'POST_TRANSPORT_FACTOR', id: created.id });
    return created;
  }

  await simulateNetworkDelay(80);
  const created: TransportEmissionFactorEntityDto = {
    ...dto,
    id: `tf-mock-${Date.now()}`,
  };
  transportFactorsDbState = [...transportFactorsDbState, created];
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return created;
}

export async function atualizarTransportFactorBackend(
  id: string,
  dto: TransportEmissionFactorEntityDto
): Promise<TransportEmissionFactorEntityDto> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      `/parameters/transport-factors/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          code: dto.code,
          description: dto.description,
          co2ePerTonKm: dto.co2ePerTonKm,
          sourceReference: dto.sourceReference,
          active: dto.active,
        }),
      }
    );
    const updated: TransportEmissionFactorEntityDto = {
      id: String(pick(raw, 'id', 'Id') ?? id),
      code: String(pick(raw, 'code', 'Code') ?? dto.code),
      description: String(pick(raw, 'description', 'Description') ?? dto.description),
      co2ePerTonKm: Number(pick(raw, 'co2ePerTonKm', 'Co2ePerTonKm') ?? dto.co2ePerTonKm),
      sourceReference: String(pick(raw, 'sourceReference', 'SourceReference') ?? dto.sourceReference),
      active: Boolean(pick(raw, 'active', 'Active') ?? dto.active),
    };
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'PUT_TRANSPORT_FACTOR', id });
    return updated;
  }

  await simulateNetworkDelay(80);
  transportFactorsDbState = transportFactorsDbState.map((t) =>
    t.id === id ? dto : t
  );
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return dto;
}

export async function removerTransportFactorBackend(id: string): Promise<void> {
  if (apiSourceMode === 'API') {
    await fetchApiJson<void>(
      `/parameters/transport-factors/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'DELETE_TRANSPORT_FACTOR', id });
    return;
  }

  await simulateNetworkDelay(80);
  transportFactorsDbState = transportFactorsDbState.filter((t) => t.id !== id);
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
}

export async function criarStopWordBackend(
  word: string
): Promise<AuditStopWordEntityDto> {
  const normalized = word.trim().toUpperCase();
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      '/parameters/stop-words',
      {
        method: 'POST',
        body: JSON.stringify({ word: normalized, active: true }),
      }
    );
    const created: AuditStopWordEntityDto = {
      id: String(pick(raw, 'id', 'Id') ?? `sw-${Date.now()}`),
      word: String(pick(raw, 'word', 'Word') ?? normalized),
      active: Boolean(pick(raw, 'active', 'Active') ?? true),
    };
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'POST_STOP_WORD', id: created.id });
    return created;
  }

  await simulateNetworkDelay(60);
  const existing = stopWordsDbState.find((s) => s.word === normalized);
  if (existing) return existing;
  const created: AuditStopWordEntityDto = {
    id: `sw-mock-${Date.now()}`,
    word: normalized,
    active: true,
  };
  stopWordsDbState = [...stopWordsDbState, created];
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return created;
}

export async function removerStopWordBackend(id: string): Promise<void> {
  if (apiSourceMode === 'API') {
    await fetchApiJson<void>(
      `/parameters/stop-words/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'DELETE_STOP_WORD', id });
    return;
  }

  await simulateNetworkDelay(60);
  stopWordsDbState = stopWordsDbState.filter((s) => s.id !== id);
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
}

export async function reprocessarHistoricoAuditoria(): Promise<ReprocessHistoryResult> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      '/parameters/reprocess-history',
      { method: 'POST' },
      120000
    );
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'REPROCESS_HISTORY' });
    return {
      totalBlocosReprocessados: Number(
        pick(raw, 'totalBlocosReprocessados', 'TotalBlocosReprocessados') ?? 0
      ),
      totalItensRecalculados: Number(
        pick(raw, 'totalItensRecalculados', 'TotalItensRecalculados') ?? 0
      ),
      executadoEmUtc: String(
        pick(raw, 'executadoEmUtc', 'ExecutadoEmUtc') ?? new Date().toISOString()
      ),
      mensagem: String(
        pick(raw, 'mensagem', 'Mensagem') ??
          'Histórico reprocessado com sucesso.'
      ),
    };
  }

  await simulateNetworkDelay(450);
  recalcularScoresComParametrosAtuais();
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  carbonEventBus.emit('DATA_MUTATED', { source: 'REPROCESS_HISTORY_MOCK' });
  return {
    totalBlocosReprocessados: lineageBlocksState.length,
    totalItensRecalculados: lineageBlocksState.reduce(
      (acc, b) => acc + b.auditDocument.items.length,
      0
    ),
    executadoEmUtc: new Date().toISOString(),
    mensagem: `${lineageBlocksState.length} bloco(s) recalculados no modo Mock com os parâmetros atuais.`,
  };
}

export async function obterParametrosSistema(): Promise<ParametrosSistema> {
  await simulateNetworkDelay(80);
  return JSON.parse(JSON.stringify(parametrosState)) as ParametrosSistema;
}

export function obterParametrosSincrono(): ParametrosSistema {
  return parametrosState;
}

export async function salvarParametrosSistema(
  novos: ParametrosSistema
): Promise<ParametrosSistema> {
  parametrosState = JSON.parse(JSON.stringify(novos)) as ParametrosSistema;

  if (apiSourceMode === 'API') {
    await fetchApiJson<Record<string, unknown>>('/parameters/settings', {
      method: 'PUT',
      body: JSON.stringify({
        urbanSpeedKmh: novos.velocidadeMediaUrbanaKmh.valor,
        gwpVersion: novos.gwpVersion,
        gwpFonte: novos.gwpFonte,
        scoreCritica: novos.pesosScore.CRITICA,
        scoreAlta: novos.pesosScore.ALTA,
        scoreMedia: novos.pesosScore.MEDIA,
        scoreBaixa: novos.pesosScore.BAIXA,
        discountRecoveryPct: novos.recuperacaoDestinoPct.REDIRECT_DISCOUNT.valorPct,
        compostingCh4AbatementPct:
          novos.recuperacaoDestinoPct.COMPOSTING.abateMetanoPct,
      }),
    });
    carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
    carbonEventBus.emit('DATA_MUTATED', { source: 'PUT_SYSTEM_SETTINGS' });
    return parametrosState;
  }

  await simulateNetworkDelay(100);
  recalcularScoresComParametrosAtuais();
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return parametrosState;
}

export interface ReceptorSecundarioDto {
  id: string;
  nome: string;
  tipo: 'ATACAREJO' | 'COZINHA' | 'BANCO_ALIMENTOS' | 'COMPOSTAGEM';
  lat: number;
  lng: number;
  regiaoDoca: string;
  endereco: string;
  capacidadeRecebimentoKg: number;
}

let receiversMockState: ReceptorSecundarioDto[] = RECEPTORES_MOCK.map((r) => ({
  id: r.id,
  nome: r.nome,
  tipo: r.tipo,
  lat: r.lat,
  lng: r.lng,
  regiaoDoca: r.regiaoDoca,
  endereco: r.endereco,
  capacidadeRecebimentoKg: r.capacidadeRecebimentoKg,
}));

export async function listarReceptoresSecundarios(): Promise<ReceptorSecundarioDto[]> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<unknown[]>('/receivers');
    if (!Array.isArray(raw)) return [];
    return raw.map((item, i) => {
      const ro = (item as Record<string, unknown>) ?? {};
      const tipoRaw = String(pick(ro, 'tipo', 'Tipo') ?? 'ATACAREJO').toUpperCase();
      const tipo = (
        ['ATACAREJO', 'COZINHA', 'BANCO_ALIMENTOS', 'COMPOSTAGEM'].includes(tipoRaw)
          ? tipoRaw
          : 'ATACAREJO'
      ) as ReceptorSecundarioDto['tipo'];
      return {
        id: String(pick(ro, 'id', 'Id') ?? `rec-${i}`),
        nome: String(pick(ro, 'nome', 'Nome') ?? 'Receptor'),
        tipo,
        lat: Number(pick(ro, 'lat', 'Lat') ?? -23.5505),
        lng: Number(pick(ro, 'lng', 'Lng') ?? -46.6333),
        regiaoDoca: String(pick(ro, 'regiaoDoca', 'RegiaoDoca') ?? ''),
        endereco: String(pick(ro, 'endereco', 'Endereco') ?? ''),
        capacidadeRecebimentoKg: Number(
          pick(ro, 'capacidadeRecebimentoKg', 'CapacidadeRecebimentoKg') ?? 1000
        ),
      };
    });
  }

  await simulateNetworkDelay(70);
  return [...receiversMockState];
}

export async function criarReceptorSecundario(
  dto: Omit<ReceptorSecundarioDto, 'id'>
): Promise<ReceptorSecundarioDto> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>('/receivers', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
    carbonEventBus.emit('DATA_MUTATED', { source: 'POST_RECEIVER' });
    return {
      id: String(pick(raw, 'id', 'Id') ?? `rec-${Date.now()}`),
      nome: String(pick(raw, 'nome', 'Nome') ?? dto.nome),
      tipo: (String(pick(raw, 'tipo', 'Tipo') ?? dto.tipo) as ReceptorSecundarioDto['tipo']),
      lat: Number(pick(raw, 'lat', 'Lat') ?? dto.lat),
      lng: Number(pick(raw, 'lng', 'Lng') ?? dto.lng),
      regiaoDoca: String(pick(raw, 'regiaoDoca', 'RegiaoDoca') ?? dto.regiaoDoca),
      endereco: String(pick(raw, 'endereco', 'Endereco') ?? dto.endereco),
      capacidadeRecebimentoKg: Number(
        pick(raw, 'capacidadeRecebimentoKg', 'CapacidadeRecebimentoKg') ??
          dto.capacidadeRecebimentoKg
      ),
    };
  }

  await simulateNetworkDelay(70);
  const created: ReceptorSecundarioDto = { ...dto, id: `rec-mock-${Date.now()}` };
  receiversMockState = [...receiversMockState, created];
  return created;
}

export async function atualizarReceptorSecundario(
  id: string,
  dto: ReceptorSecundarioDto
): Promise<ReceptorSecundarioDto> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      `/receivers/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(dto),
      }
    );
    carbonEventBus.emit('DATA_MUTATED', { source: 'PUT_RECEIVER', id });
    return {
      ...dto,
      id: String(pick(raw, 'id', 'Id') ?? id),
    };
  }

  await simulateNetworkDelay(70);
  receiversMockState = receiversMockState.map((r) => (r.id === id ? dto : r));
  return dto;
}

export async function removerReceptorSecundario(id: string): Promise<void> {
  if (apiSourceMode === 'API') {
    await fetchApiJson<void>(`/receivers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    carbonEventBus.emit('DATA_MUTATED', { source: 'DELETE_RECEIVER', id });
    return;
  }

  await simulateNetworkDelay(70);
  receiversMockState = receiversMockState.filter((r) => r.id !== id);
}

export async function restaurarParametrosPadrao(): Promise<ParametrosSistema> {
  await simulateNetworkDelay(100);
  parametrosState = clonarParametrosPadrao();
  emissionFactorsDbState = JSON.parse(
    JSON.stringify(EMISSION_FACTORS_SEED)
  ) as EmissionFactorEntityDto[];
  recalcularScoresComParametrosAtuais();
  carbonEventBus.emit('PARAMETROS_ATUALIZADOS', parametrosState);
  return parametrosState;
}

// ============================================================================
// INGESTÃO REAL — POST /api/v1/ingestao/upload-zip
// ============================================================================

export interface UploadZipResponse {
  loteId: string;
  totalEnfileirados: number;
  ignorados: number;
  mensagem: string;
}

export type UploadProgressStage = 'uploading' | 'processing';

export interface IngestionQueueStatus {
  xmlsNaFila: number;
  auditoriasNaFila: number;
  auditoriasPendentesBanco: number;
  totalPendentes: number;
  concluido: boolean;
}

export async function obterStatusFilaIngestao(): Promise<IngestionQueueStatus> {
  if (apiSourceMode !== 'API') {
    return {
      xmlsNaFila: 0,
      auditoriasNaFila: 0,
      auditoriasPendentesBanco: 0,
      totalPendentes: 0,
      concluido: true,
    };
  }

  const raw = await fetchApiJson<Record<string, unknown>>('/ingestao/status');
  const totalPendentes = Number(
    pick(raw, 'totalPendentes', 'TotalPendentes') ?? 0
  );
  return {
    xmlsNaFila: Number(pick(raw, 'xmlsNaFila', 'XmlsNaFila') ?? 0),
    auditoriasNaFila: Number(
      pick(raw, 'auditoriasNaFila', 'AuditoriasNaFila') ?? 0
    ),
    auditoriasPendentesBanco: Number(
      pick(raw, 'auditoriasPendentesBanco', 'AuditoriasPendentesBanco') ?? 0
    ),
    totalPendentes,
    concluido: Boolean(
      pick(raw, 'concluido', 'Concluido') ?? totalPendentes === 0
    ),
  };
}

/**
 * Polling curto e inteligente pós-upload: consulta /api/v1/ingestao/status a cada 1.2s
 * apenas enquanto houver itens na fila/banco, encerrando automaticamente ao concluir.
 */
async function aguardarProcessamentoFila(
  initialTotal: number,
  onProgress?: (percent: number, stage: UploadProgressStage) => void,
  maxWaitMs = 45000
): Promise<void> {
  const startedAt = Date.now();
  const baseline = Math.max(1, initialTotal);

  // Pequena pausa inicial para dar tempo ao FiscalIngestionWorker iniciar o consumo do lote
  await new Promise((r) => setTimeout(r, 600));

  while (Date.now() - startedAt < maxWaitMs) {
    try {
      const status = await obterStatusFilaIngestao();
      if (status.concluido) {
        onProgress?.(100, 'processing');
        return;
      }
      const doneRatio = Math.max(
        0,
        Math.min(1, 1 - status.totalPendentes / baseline)
      );
      const pct = Math.min(99, 88 + Math.round(doneRatio * 11));
      onProgress?.(pct, 'processing');
    } catch {
      // Se o endpoint de status oscilar, não aborta o fluxo do upload já aceito
      return;
    }

    await new Promise((r) => setTimeout(r, 1200));
  }
}

export async function uploadZipIngestao(
  file: File,
  loteId?: string,
  onProgress?: (percent: number, stage: UploadProgressStage) => void
): Promise<UploadZipResponse> {
  const formData = new FormData();
  formData.append('file', file);
  if (loteId) {
    formData.append('loteId', loteId);
  }

  const url = `${apiBaseUrl}/ingestao/upload-zip`;
  const hmacHeaders = await buildHmacHeaders('POST', url);

  const raw = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.timeout = 120000;
    for (const [headerName, headerValue] of Object.entries(hmacHeaders)) {
      xhr.setRequestHeader(headerName, headerValue);
    }

    onProgress?.(5, 'uploading');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const uploadRatio = evt.loaded / evt.total;
        const scaled = Math.min(85, Math.max(5, Math.round(uploadRatio * 85)));
        onProgress?.(scaled, 'uploading');
      }
    };

    xhr.upload.onload = () => {
      onProgress?.(90, 'processing');
    };

    xhr.onload = () => {
      lastCheckedAt = new Date().toISOString();
      const text = xhr.responseText || '';

      if (xhr.status >= 200 && xhr.status < 300) {
        connectionState = 'online';
        lastApiError = null;
        onProgress?.(88, 'processing');
        try {
          resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
        } catch {
          resolve({});
        }
        return;
      }

      if (xhr.status >= 400 && xhr.status < 500) {
        connectionState = 'online';
        lastApiError = null;
      } else {
        connectionState = 'error';
      }

      let title = `Erro HTTP ${xhr.status}`;
      let detail = xhr.statusText || 'Falha ao enviar o lote .ZIP.';
      let validationErrors: Record<string, string[]> | undefined;

      try {
        if (text) {
          const parsed = JSON.parse(text) as Record<string, unknown>;
          if (typeof parsed.title === 'string') title = parsed.title;
          if (typeof parsed.detail === 'string') detail = parsed.detail;
          else if (typeof parsed.error === 'string') detail = parsed.error;
          else if (typeof parsed.message === 'string') detail = parsed.message;
          if (parsed.errors && typeof parsed.errors === 'object') {
            validationErrors = parsed.errors as Record<string, string[]>;
          }
        }
      } catch {
        // Mantém fallback padrão
      }

      if (xhr.status >= 500) {
        lastApiError = detail || title;
      }

      reject(new ApiError({ status: xhr.status, title, detail, validationErrors }));
    };

    xhr.onerror = () => {
      connectionState = 'error';
      lastCheckedAt = new Date().toISOString();
      const message = `Não foi possível conectar à API em ${apiBaseUrl}. Verifique se o back-end .NET está rodando e com CORS habilitado.`;
      lastApiError = message;
      reject(new ApiError({ status: 0, title: 'API indisponível', detail: message }));
    };

    xhr.ontimeout = () => {
      connectionState = 'error';
      lastCheckedAt = new Date().toISOString();
      const message = `Tempo limite excedido ao enviar o arquivo .ZIP para ${apiBaseUrl}.`;
      lastApiError = message;
      reject(new ApiError({ status: 0, title: 'Tempo limite excedido', detail: message }));
    };

    xhr.send(formData);
  });

  const totalEnfileirados = Number(
    pick(raw, 'totalEnfileirados', 'TotalEnfileirados') ?? 0
  );

  if (totalEnfileirados > 0) {
    await aguardarProcessamentoFila(totalEnfileirados, onProgress);
  } else {
    onProgress?.(100, 'processing');
  }

  carbonEventBus.emit('DATA_MUTATED', { source: 'UPLOAD_ZIP' });

  return {
    loteId: String(pick(raw, 'loteId', 'LoteId') ?? loteId ?? ''),
    totalEnfileirados,
    ignorados: Number(pick(raw, 'ignorados', 'Ignorados') ?? 0),
    mensagem: String(pick(raw, 'mensagem', 'Mensagem') ?? 'Lote processado com sucesso.'),
  };
}

// ============================================================================
// GRUPO F — Documentos Fiscais Importados (Listagem Paginada & Detalhe XML)
// ============================================================================

export type TipoDocumentoImportado = 'NFE_SAIDA' | 'NFE_DEVOLUCAO' | 'CTE_57';

export interface ImportedDocumentRow {
  id: string;
  accessKey: string;
  documentModel: number;
  tipoDocumento: TipoDocumentoImportado;
  numero: string;
  natOp: string;
  emitenteNome: string;
  emitenteCnpj: string;
  destinatarioNome: string;
  destinatarioCnpj: string;
  municipioUf: string;
  dhEmi: string;
  createdAt: string;
  valorTotalBrl: number;
  pesoTotalKg: number;
  quantidadeItens: number;
  processingStatus: string;
  idGuidBlockAudit: string | null;
  chavesReferenciadas: string[];
  infCpl: string;
}

export interface PaginatedImportedDocumentsResult {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  totalSaidas: number;
  totalDevolucoes: number;
  totalCtes: number;
  items: ImportedDocumentRow[];
}

export interface ImportedDocumentDetail {
  summary: ImportedDocumentRow;
  itens: NfeItemEntityDto[];
  xmlPreview: string;
}

export interface ImportedDocumentsFilter {
  busca?: string;
  tipo?: 'ALL' | TipoDocumentoImportado;
  blocoId?: string | null;
  dataInicio?: string;
  dataFim?: string;
  page?: number;
  pageSize?: number;
}

function normalizeImportedDocRow(raw: unknown, idx: number): ImportedDocumentRow {
  const o = (raw as Record<string, unknown>) ?? {};
  const tipoRaw = String(pick(o, 'tipoDocumento', 'TipoDocumento') ?? 'NFE_SAIDA').toUpperCase();
  const tipoDocumento: TipoDocumentoImportado =
    tipoRaw === 'NFE_DEVOLUCAO' || tipoRaw === 'CTE_57' ? tipoRaw : 'NFE_SAIDA';
  const rawRefs = pick<unknown[]>(o, 'chavesReferenciadas', 'ChavesReferenciadas');
  const rawBlock = pick<string>(o, 'idGuidBlockAudit', 'IdGuidBlockAudit');

  return {
    id: String(pick(o, 'id', 'Id') ?? `doc-${idx}`),
    accessKey: String(pick(o, 'accessKey', 'AccessKey') ?? ''),
    documentModel: Number(pick(o, 'documentModel', 'DocumentModel') ?? 55),
    tipoDocumento,
    numero: String(pick(o, 'numero', 'Numero') ?? '0'),
    natOp: String(pick(o, 'natOp', 'NatOp') ?? ''),
    emitenteNome: String(pick(o, 'emitenteNome', 'EmitenteNome') ?? 'Não informado'),
    emitenteCnpj: String(pick(o, 'emitenteCnpj', 'EmitenteCnpj') ?? ''),
    destinatarioNome: String(pick(o, 'destinatarioNome', 'DestinatarioNome') ?? 'Não informado'),
    destinatarioCnpj: String(pick(o, 'destinatarioCnpj', 'DestinatarioCnpj') ?? ''),
    municipioUf: String(pick(o, 'municipioUf', 'MunicipioUf') ?? '—'),
    dhEmi: String(pick(o, 'dhEmi', 'DhEmi') ?? new Date().toISOString()),
    createdAt: String(pick(o, 'createdAt', 'CreatedAt') ?? new Date().toISOString()),
    valorTotalBrl: Number(pick(o, 'valorTotalBrl', 'ValorTotalBrl') ?? 0),
    pesoTotalKg: Number(pick(o, 'pesoTotalKg', 'PesoTotalKg') ?? 0),
    quantidadeItens: Number(pick(o, 'quantidadeItens', 'QuantidadeItens') ?? 0),
    processingStatus: String(pick(o, 'processingStatus', 'ProcessingStatus') ?? 'Completed'),
    idGuidBlockAudit: rawBlock ? String(rawBlock) : null,
    chavesReferenciadas: Array.isArray(rawRefs) ? rawRefs.map(String) : [],
    infCpl: String(pick(o, 'infCpl', 'InfCpl') ?? ''),
  };
}

function buildMockImportedDocuments(): {
  rows: ImportedDocumentRow[];
  detailsById: Map<string, ImportedDocumentDetail>;
} {
  const rows: ImportedDocumentRow[] = [];
  const detailsById = new Map<string, ImportedDocumentDetail>();

  for (const blk of lineageBlocksState) {
    const p = blk.parentSaleNfe;
    const pRow: ImportedDocumentRow = {
      id: p.id,
      accessKey: p.accessKey,
      documentModel: 55,
      tipoDocumento: 'NFE_SAIDA',
      numero: String(p.nNF),
      natOp: p.natOp,
      emitenteNome: p.emit.xNome,
      emitenteCnpj: p.emit.cnpjCpf,
      destinatarioNome: p.dest.xNome,
      destinatarioCnpj: p.dest.cnpjCpf,
      municipioUf: `${p.dest.xMun}/${p.dest.uf}`,
      dhEmi: p.dhEmi,
      createdAt: p.createdAt,
      valorTotalBrl: p.itens.reduce((s, it) => s + it.vProd, 0),
      pesoTotalKg:
        p.volumes.reduce((s, v) => s + (v.pesoL ?? 0), 0) ||
        p.itens.reduce((s, it) => s + it.qCom, 0),
      quantidadeItens: p.itens.length,
      processingStatus: p.processingStatus,
      idGuidBlockAudit: blk.idGuidBlockAudit,
      chavesReferenciadas: p.chavesNFeReferenciadas,
      infCpl: p.infCpl,
    };
    rows.push(pRow);
    detailsById.set(p.id, {
      summary: pRow,
      itens: p.itens,
      xmlPreview: p.xmlRaw,
    });

    for (const r of blk.returnNfes) {
      const rRow: ImportedDocumentRow = {
        id: r.id,
        accessKey: r.accessKey,
        documentModel: 55,
        tipoDocumento: 'NFE_DEVOLUCAO',
        numero: String(r.nNF),
        natOp: r.natOp,
        emitenteNome: r.emit.xNome,
        emitenteCnpj: r.emit.cnpjCpf,
        destinatarioNome: r.dest.xNome,
        destinatarioCnpj: r.dest.cnpjCpf,
        municipioUf: `${r.emit.xMun}/${r.emit.uf}`,
        dhEmi: r.dhEmi,
        createdAt: r.createdAt,
        valorTotalBrl: r.itens.reduce((s, it) => s + it.vProd, 0),
        pesoTotalKg:
          r.volumes.reduce((s, v) => s + (v.pesoL ?? 0), 0) ||
          r.itens.reduce((s, it) => s + it.qCom, 0),
        quantidadeItens: r.itens.length,
        processingStatus: r.processingStatus,
        idGuidBlockAudit: blk.idGuidBlockAudit,
        chavesReferenciadas: r.chavesNFeReferenciadas,
        infCpl: r.infCpl,
      };
      rows.push(rRow);
      detailsById.set(r.id, {
        summary: rRow,
        itens: r.itens,
        xmlPreview: r.xmlRaw,
      });
    }

    for (const c of blk.freightCtes) {
      const cRow: ImportedDocumentRow = {
        id: c.id,
        accessKey: c.accessKey,
        documentModel: 57,
        tipoDocumento: 'CTE_57',
        numero: String(c.nCT),
        natOp: c.proPred || 'TRANSPORTE RODOVIÁRIO (CT-e 57)',
        emitenteNome: c.emitNome,
        emitenteCnpj: c.emitDoc,
        destinatarioNome: c.destDoc || '—',
        destinatarioCnpj: c.destDoc,
        municipioUf: `${c.xMunIni}/${c.ufIni} → ${c.xMunFim}/${c.ufFim}`,
        dhEmi: c.dhEmi,
        createdAt: c.createdAt,
        valorTotalBrl: c.vTPrest || c.vCarga,
        pesoTotalKg: c.qCargaKg,
        quantidadeItens: c.chavesNFe.length,
        processingStatus: c.processingStatus,
        idGuidBlockAudit: blk.idGuidBlockAudit,
        chavesReferenciadas: c.chavesNFe,
        infCpl: c.proPred,
      };
      rows.push(cRow);
      detailsById.set(c.id, {
        summary: cRow,
        itens: [],
        xmlPreview: `<cteProc versao="4.00"><CTe><infCte Id="CTe${c.accessKey}"><ide><mod>57</mod><nCT>${c.nCT}</nCT></ide><vPrest><vTPrest>${c.vTPrest.toFixed(2)}</vTPrest></vPrest></infCte></CTe></cteProc>`,
      });
    }
  }

  return { rows, detailsById };
}

export async function listarDocumentosImportados(
  filter: ImportedDocumentsFilter = {}
): Promise<PaginatedImportedDocumentsResult> {
  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, filter.pageSize ?? 15));

  if (apiSourceMode === 'API') {
    const qs = new URLSearchParams();
    qs.set('page', String(page));
    qs.set('pageSize', String(pageSize));
    if (filter.busca?.trim()) qs.set('busca', filter.busca.trim());
    if (filter.tipo && filter.tipo !== 'ALL') qs.set('tipo', filter.tipo);
    if (filter.blocoId) qs.set('blocoId', filter.blocoId);
    if (filter.dataInicio) qs.set('dataInicio', filter.dataInicio);
    if (filter.dataFim) qs.set('dataFim', filter.dataFim);

    const raw = await fetchApiJson<Record<string, unknown>>(
      `/ingestao/documents?${qs.toString()}`
    );
    const rawItems = pick<unknown[]>(raw, 'items', 'Items');

    return {
      page: Number(pick(raw, 'page', 'Page') ?? page),
      pageSize: Number(pick(raw, 'pageSize', 'PageSize') ?? pageSize),
      totalCount: Number(pick(raw, 'totalCount', 'TotalCount') ?? 0),
      totalPages: Number(pick(raw, 'totalPages', 'TotalPages') ?? 1),
      totalSaidas: Number(pick(raw, 'totalSaidas', 'TotalSaidas') ?? 0),
      totalDevolucoes: Number(pick(raw, 'totalDevolucoes', 'TotalDevolucoes') ?? 0),
      totalCtes: Number(pick(raw, 'totalCtes', 'TotalCtes') ?? 0),
      items: Array.isArray(rawItems)
        ? rawItems.map((it, idx) => normalizeImportedDocRow(it, idx))
        : [],
    };
  }

  await simulateNetworkDelay(90);
  const { rows } = buildMockImportedDocuments();
  const totalSaidas = rows.filter((r) => r.tipoDocumento === 'NFE_SAIDA').length;
  const totalDevolucoes = rows.filter((r) => r.tipoDocumento === 'NFE_DEVOLUCAO').length;
  const totalCtes = rows.filter((r) => r.tipoDocumento === 'CTE_57').length;

  let filtered = [...rows];
  if (filter.tipo && filter.tipo !== 'ALL') {
    filtered = filtered.filter((r) => r.tipoDocumento === filter.tipo);
  }
  if (filter.blocoId) {
    filtered = filtered.filter((r) => r.idGuidBlockAudit === filter.blocoId);
  }
  if (filter.busca?.trim()) {
    const q = filter.busca.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    filtered = filtered.filter(
      (r) =>
        r.accessKey.toLowerCase().includes(q) ||
        (digits.length > 0 && r.accessKey.includes(digits)) ||
        r.numero.toLowerCase().includes(q) ||
        r.emitenteNome.toLowerCase().includes(q) ||
        r.destinatarioNome.toLowerCase().includes(q) ||
        (r.idGuidBlockAudit ?? '').toLowerCase().includes(q)
    );
  }

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return {
    page,
    pageSize,
    totalCount,
    totalPages,
    totalSaidas,
    totalDevolucoes,
    totalCtes,
    items: paged,
  };
}

export async function obterDetalheDocumentoImportado(
  documentId: string
): Promise<ImportedDocumentDetail | null> {
  if (apiSourceMode === 'API') {
    const raw = await fetchApiJson<Record<string, unknown>>(
      `/ingestao/documents/${encodeURIComponent(documentId)}`
    );
    const summary = normalizeImportedDocRow(
      pick(raw, 'summary', 'Summary'),
      0
    );
    const rawItens = pick<unknown[]>(raw, 'itens', 'Itens');
    const itens = Array.isArray(rawItens)
      ? rawItens.map((it, idx) => normalizeNfeItemStrict(it, summary.id, idx))
      : [];
    const xmlPreview = String(pick(raw, 'xmlPreview', 'XmlPreview') ?? '');

    return { summary, itens, xmlPreview };
  }

  await simulateNetworkDelay(70);
  const { detailsById } = buildMockImportedDocuments();
  return detailsById.get(documentId) ?? null;
}

export { PARAMETROS_PADRAO, NOTAS_SAIDA_MOCK };
