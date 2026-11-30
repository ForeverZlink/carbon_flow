import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getApiSourceMode,
  setApiSourceMode,
  obterDashboardKpis,
  listarLineageBlocks,
  listarMatrizDevolucoes,
  normalizeDiscrepancyFlags,
  computeHmacSignature,
  ApiError,
} from '@/api/carbonApi';
import {
  buildKpisFromApi,
  buildSuppliersFromLineageBlocks,
  buildIncidentsFromLineageBlocks,
} from '@/lib/apiAdapters';

describe('carbonApi — Alternância estrita entre API Real e Mock', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setApiSourceMode('MOCK');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setApiSourceMode('API');
  });

  it('retorna dados mockados completos quando o modo é MOCK', async () => {
    setApiSourceMode('MOCK');
    expect(getApiSourceMode()).toBe('MOCK');

    const kpis = await obterDashboardKpis();
    expect(kpis).toBeNull();

    const blocks = await listarLineageBlocks();
    expect(blocks.length).toBeGreaterThan(0);

    const matrix = await listarMatrizDevolucoes({ page: 1, pageSize: 10 });
    expect(matrix.items.length).toBe(10);
    expect(matrix.totalCount).toBeGreaterThan(10);
  });

  it('consome diretamente a API no modo API sem fallback silencioso quando o banco está vazio', async () => {
    setApiSourceMode('API');
    expect(getApiSourceMode()).toBe('API');

    globalThis.fetch = vi.fn(async (url) => {
      const u = String(url);
      if (u.includes('/dashboard/kpis')) {
        return new Response(
          JSON.stringify({
            prejuizoTotalBRL: 0,
            valorDevolvidoSemLastroBrl: 0,
            devolucoesSemLastroCount: 0,
            toneladasAlimentoPerdido: 0,
            taxaDevolucaoMediaPct: 0,
            emissaoIncorridaEvitavelTon: 0,
            emissaoIncorridaRangeTon: [0, 0],
            emissaoEmbutidaDesperdicadaTon: 0,
            emissaoEmbutidaRangeTon: [0, 0],
            economiaProjetadaTon: 0,
            economiaFreteBRL: 0,
            totalNfeCount: 0,
            totalCteCount: 0,
          }),
          { status: 200 }
        );
      }
      if (u.includes('/audits/lineage-blocks')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.includes('/audits/returns')) {
        return new Response(
          JSON.stringify({
            page: 1,
            pageSize: 20,
            totalCount: 0,
            totalPages: 1,
            resumo: {
              totalAuditadas: 0,
              valorDevolvidoSemLastroBrl: 0,
              devolucoesSemLastroCount: 0,
              percentualComSuspeita: 0,
              scoreMedio: 100,
            },
            items: [],
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    const kpis = await obterDashboardKpis();
    expect(kpis).not.toBeNull();
    expect(kpis!.prejuizoTotalBRL).toBe(0);
    expect(kpis!.totalNfeCount).toBe(0);

    const blocks = await listarLineageBlocks();
    expect(blocks).toEqual([]);

    const matrix = await listarMatrizDevolucoes({ page: 1, pageSize: 20 });
    expect(matrix.items).toEqual([]);
    expect(matrix.resumo.totalAuditadas).toBe(0);

    const kpiSummary = buildKpisFromApi(kpis!, blocks);
    expect(kpiSummary.prejuizoTotalBRL).toBe(0);
    expect(buildSuppliersFromLineageBlocks(blocks)).toEqual([]);
    expect(buildIncidentsFromLineageBlocks(blocks)).toEqual([]);
  });

  it('lança ApiError estruturado quando a API retorna ProblemDetails no modo API', async () => {
    setApiSourceMode('API');
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          title: 'NF-e de saída não encontrada.',
          detail: 'Nenhuma NF-e de saída localizada para a chave informada.',
          status: 404,
        }),
        { status: 404 }
      )
    ) as typeof fetch;

    await expect(obterDashboardKpis()).rejects.toBeInstanceOf(ApiError);
  });

  it('normaliza flags de discrepância vindas do C# incluindo OrphanItem e BranchDifferent', () => {
    expect(
      normalizeDiscrepancyFlags(['QuantityExceeded', 'OrphanItem', 'BranchDifferent'])
    ).toEqual(['QuantityExceeded', 'OrphanItem', 'BranchDifferent']);
    expect(normalizeDiscrepancyFlags(0)).toEqual(['None']);
    expect(normalizeDiscrepancyFlags(3)).toEqual([
      'QuantityExceeded',
      'UnitPriceDivergence',
    ]);
  });

  it('mapeia corretamente nnf, nct, vtPrest e cean no padrão camelCase do ASP.NET Core', async () => {
    setApiSourceMode('API');
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify([
          {
            idGuidBlockAudit: 'blk-1',
            tituloBloco: 'NF Saída #3157',
            routeCache: { distanceKm: 584.2, destinationLat: -19.8858, destinationLon: -44.0419 },
            parentSaleNfe: {
              id: 'p-1',
              nnf: 3157,
              accessKey: '35261148921094000172550010000031571000031578',
              finNFe: 1,
              emit: { xNome: 'DISTRIBUIDORA MATRIZ DEMO', xMun: 'CAMPINAS', uf: 'SP' },
              dest: { xNome: 'REDE ATACADISTA CENTRO DEMO', xMun: 'CONTAGEM', uf: 'MG' },
              itens: [{ id: 'it-1', nItem: 1, cProd: 'P1', ncm: '07039090', xProd: 'LOTE PADRAO', cfop: 6101, uCom: 'CX', qCom: 626, vProd: 172150, cean: '789000' }],
              volumes: [],
            },
            returnNfes: [
              {
                id: 'r-1',
                nnf: 19290,
                accessKey: '31261151928374000166550010000192901000192905',
                finNFe: 4,
                emit: { xNome: 'REDE ATACADISTA CENTRO DEMO', xMun: 'CONTAGEM', uf: 'MG' },
                dest: { xNome: 'DISTRIBUIDORA SUL DEMO', xMun: 'CURITIBA', uf: 'PR' },
                itens: [],
                volumes: [],
              },
            ],
            freightCtes: [
              { id: 'c-1', nct: 551, vtPrest: 420.5, qCargaKg: 100, cMunIni: '3118601', xMunIni: 'CONTAGEM', ufIni: 'MG', cMunFim: '3509502', xMunFim: 'CAMPINAS', ufFim: 'SP' },
            ],
            auditDocument: { id: 'a-1', totalFinancialLossBrl: 3.5, totalReturnedWeightKg: 1, items: [] },
          },
        ]),
        { status: 200 }
      )
    ) as typeof fetch;

    const blocks = await listarLineageBlocks();
    expect(blocks[0].parentSaleNfe.nNF).toBe(3157);
    expect(blocks[0].parentSaleNfe.itens[0].cEAN).toBe('789000');
    expect(blocks[0].returnNfes[0].nNF).toBe(19290);
    expect(blocks[0].freightCtes[0].nCT).toBe(551);
    expect(blocks[0].freightCtes[0].vTPrest).toBe(420.5);
  });

  it('assina automaticamente as requisições com cabeçalhos HMAC-SHA256 (X-Timestamp, X-Nonce e X-Signature)', async () => {
    setApiSourceMode('API');

    let capturedHeaders: Record<string, string> = {};
    globalThis.fetch = vi.fn(async (_url, init) => {
      capturedHeaders = (init?.headers as Record<string, string>) ?? {};
      return new Response(JSON.stringify([]), { status: 200 });
    }) as typeof fetch;

    await listarLineageBlocks();

    expect(capturedHeaders['X-Timestamp']).toMatch(/^\d+$/);
    expect(capturedHeaders['X-Nonce']).toBeTruthy();
    expect(capturedHeaders['X-Signature']).toMatch(/^[0-9a-f]{64}$/);

    const expected = await computeHmacSignature(
      'GET',
      '/api/v1/audits/lineage-blocks',
      capturedHeaders['X-Timestamp'],
      { nonce: capturedHeaders['X-Nonce'] }
    );
    expect(capturedHeaders['X-Signature']).toBe(expected.signature);
  });
});

