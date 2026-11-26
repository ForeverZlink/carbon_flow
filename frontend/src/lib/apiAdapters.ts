import {
  AiIncidentClassification,
  Devolucao,
  FiscalAuditRecord,
  KpiSummaryData,
  MonthlyTrendPoint,
  RefusedLoadIncident,
  SupplierNode,
} from '@/types/carbon';
import { FiscalLineageBlock } from '@/types/efEntities';
import { DashboardKpisApiResponse } from '@/api/carbonApi';

function toAiClassification(raw?: string): AiIncidentClassification {
  const v = (raw ?? 'DOCK_DELAY').toUpperCase();
  if (
    v === 'DOCK_DELAY' ||
    v === 'COLD_CHAIN_BREAK' ||
    v === 'PHYSICAL_DAMAGE' ||
    v === 'COMMERCIAL_ERROR'
  ) {
    return v;
  }
  return 'DOCK_DELAY';
}

function classifyCategory(ncm: string): SupplierNode['categoriaInsumo'] {
  const clean = ncm.replace(/\D/g, '');
  if (clean.startsWith('08')) return 'Frutas Sensíveis (NCM 08)';
  if (clean.startsWith('0705')) return 'Folhosas & Ervas (NCM 07)';
  if (clean.startsWith('0701')) return 'Raízes & Tubérculos (NCM 07)';
  return 'Legumes & Frutos (NCM 07)';
}

function destinationLabel(dest: string): string {
  switch (dest) {
    case 'Composting':
      return 'Compostagem Industrial';
    case 'FoodBankDonation':
      return 'Banco de Alimentos';
    case 'DiscountRedirection':
      return 'Redirecionamento com Desconto';
    default:
      return 'Aterro Sanitário';
  }
}

/**
 * Converte a resposta real de GET /api/v1/dashboard/kpis + blocos de linhagem
 * no formato KpiSummaryData sem misturar constantes de mock.
 */
export function buildKpisFromApi(
  apiKpis: DashboardKpisApiResponse,
  blocks: FiscalLineageBlock[]
): KpiSummaryData {
  const totalCo2Ton = Number(
    (
      apiKpis.emissaoIncorridaEvitavelTon +
      apiKpis.emissaoEmbutidaDesperdicadaTon
    ).toFixed(1)
  );
  const totalDeadFreightTon =
    blocks.reduce((acc, b) => acc + b.auditDocument.totalDeadFreightCo2eKg, 0) /
    1000;
  const totalAlimentoAterroTon = Math.max(0, totalCo2Ton - totalDeadFreightTon);
  const denom = totalCo2Ton > 0 ? totalCo2Ton : 1;
  const totalTkm = Math.round(
    blocks.reduce(
      (acc, b) =>
        acc +
        (b.auditDocument.totalReturnedWeightKg / 1000) *
          b.auditDocument.routeDistanceKm,
      0
    )
  );
  const sanitizedCount = blocks.reduce(
    (acc, b) =>
      acc +
      b.auditDocument.items.filter(
        (i) =>
          i.matchStrategy !== 'ExactCodeAndEan' &&
          i.matchStrategy !== 'DfeReferenciado'
      ).length,
    0
  );

  return {
    emissoesTotaisTon: totalCo2Ton,
    comparacaoSetorialPct: 0,
    intensidadeComprasTon: Number(totalAlimentoAterroTon.toFixed(1)),
    percentualCompras: (totalAlimentoAterroTon / denom) * 100,
    pegadaLogisticaTon: Number(totalDeadFreightTon.toFixed(1)),
    percentualLogistica: (totalDeadFreightTon / denom) * 100,
    totalTkm,
    totalNfeCount: apiKpis.totalNfeCount,
    totalCteCount: apiKpis.totalCteCount,
    coberturaAuditavelPct: apiKpis.totalNfeCount > 0 ? 100 : 0,
    itensSanitizadosIaCount: sanitizedCount,
    economiaProjetadaTon: apiKpis.economiaProjetadaTon,
    economiaFreteBRL: apiKpis.economiaFreteBRL,
    prejuizoTotalBRL: apiKpis.prejuizoTotalBRL,
    taxaDevolucaoMediaPct: apiKpis.taxaDevolucaoMediaPct,
    toneladasAlimentoPerdido: apiKpis.toneladasAlimentoPerdido,
    emissaoIncorridaEvitavelTon: apiKpis.emissaoIncorridaEvitavelTon,
    emissaoIncorridaRangeTon: apiKpis.emissaoIncorridaRangeTon,
    emissaoEmbutidaDesperdicadaTon: apiKpis.emissaoEmbutidaDesperdicadaTon,
    emissaoEmbutidaRangeTon: apiKpis.emissaoEmbutidaRangeTon,
    valorDevolvidoSemLastroBrl: apiKpis.valorDevolvidoSemLastroBrl,
    devolucoesSemLastroCount: apiKpis.devolucoesSemLastroCount,
  };
}

/**
 * Deriva nós de clientes/rotas (SupplierNode[]) diretamente dos blocos reais da API.
 */
export function buildSuppliersFromLineageBlocks(
  blocks: FiscalLineageBlock[]
): SupplierNode[] {
  const grouped = new Map<string, FiscalLineageBlock[]>();

  for (const blk of blocks) {
    const dest = blk.parentSaleNfe.dest;
    const key =
      dest.cnpjCpf ||
      blk.auditDocument.destinationMunCode ||
      blk.idGuidBlockAudit;
    const list = grouped.get(key) ?? [];
    list.push(blk);
    grouped.set(key, list);
  }

  const suppliers: SupplierNode[] = [];
  let idx = 0;

  for (const [key, grp] of grouped.entries()) {
    idx += 1;
    const first = grp[0];
    const dest = first.parentSaleNfe.dest;
    const firstItem =
      first.auditDocument.items[0] ?? null;

    const totalWeightKg = grp.reduce(
      (acc, b) => acc + b.auditDocument.totalReturnedWeightKg,
      0
    );
    const totalSoldKg = grp.reduce(
      (acc, b) =>
        acc +
        b.auditDocument.items.reduce((s, it) => s + it.soldWeightKg, 0),
      0
    );
    const taxaDev =
      totalSoldKg > 0
        ? Number(((totalWeightKg / totalSoldKg) * 100).toFixed(1))
        : Number(
            (
              first.auditDocument.items[0]?.physicalLossPercent ?? 0
            ).toFixed(1)
          );

    const emissaoAlimentoAterroTon = Number(
      (
        grp.reduce(
          (acc, b) =>
            acc +
            b.auditDocument.totalEmbeddedFoodCo2eKg +
            b.auditDocument.totalDisposalCo2eKg,
          0
        ) / 1000
      ).toFixed(2)
    );
    const emissaoFreteTon = Number(
      (
        grp.reduce(
          (acc, b) => acc + b.auditDocument.totalDeadFreightCo2eKg,
          0
        ) / 1000
      ).toFixed(2)
    );
    const emissaoTotalTon = Number(
      (emissaoAlimentoAterroTon + emissaoFreteTon).toFixed(2)
    );
    const prejuizoTotalBrl = grp.reduce(
      (acc, b) => acc + b.auditDocument.totalFinancialLossBrl,
      0
    );
    const freteMortoBrl = grp.reduce(
      (acc, b) =>
        acc + b.freightCtes.reduce((s, c) => s + c.vTPrest, 0),
      0
    );
    const distanceKm = Number(
      (
        grp.reduce((acc, b) => acc + b.auditDocument.routeDistanceKm, 0) /
        grp.length
      ).toFixed(1)
    );

    const efficiency: SupplierNode['efficiency'] =
      taxaDev >= 15
        ? 'critical'
        : taxaDev >= 7
        ? 'moderate'
        : 'efficient';

    const cidade = dest.xMun || first.auditDocument.destinationMunName || 'Destino';
    const uf = dest.uf || 'SP';
    const ncm = firstItem?.ncm || first.parentSaleNfe.itens[0]?.ncm || '07020000';
    const codCliente = dest.cnpjCpf
      ? `CLI-${dest.cnpjCpf.replace(/\D/g, '').slice(0, 5)}`
      : `CLI-${String(idx).padStart(5, '0')}`;

    suppliers.push({
      id: `api-sup-${key}`,
      codigoCliente: codCliente,
      razaoSocial: dest.xNome || `Cliente ${cidade}`,
      nomeFantasia: `${dest.xNome || cidade} (${taxaDev}% Dev)`,
      cnpj: dest.cnpjCpf || '—',
      cidade,
      uf,
      ibge: first.auditDocument.destinationMunCode || dest.cMun || '',
      coordinates: [
        first.routeCache.destinationLat,
        first.routeCache.destinationLon,
      ],
      insumo:
        firstItem?.productDescription ||
        first.parentSaleNfe.itens[0]?.xProd ||
        'Itens auditados',
      itemCode: first.parentSaleNfe.itens[0]?.cProd || firstItem?.ncm || 'N/A',
      categoriaInsumo: classifyCategory(ncm),
      ncm,
      distanciaKm: distanceKm,
      taxaDevolucaoPct: taxaDev,
      motivoPrincipalQuebra: first.auditDocument.lossReasonCategory,
      padraoCronicoDetectado:
        first.auditDocument.lossReasonSummary || 'Sem observação registrada.',
      modalTransporte: firstItem?.requiresRefrigeration
        ? 'Caminhão Refrigerado'
        : 'Caminhão Baú Seco',
      combustivelFrota: 'Diesel (GHG Protocol BR)',
      pesoTotalTon: Number((totalWeightKg / 1000).toFixed(2)),
      emissaoComprasTon: emissaoAlimentoAterroTon,
      emissaoFreteTon,
      emissaoTotalTon,
      tkmTotal: Math.round((totalWeightKg / 1000) * distanceKm),
      efficiency,
      fatorEmissaoFonte: 'PostgreSQL emission_factors / GHG Protocol BR',
      custoFreteTrimestralBRL: Number(prejuizoTotalBrl.toFixed(2)),
      prejuizoMercadoriaBRL: Number(
        Math.max(0, prejuizoTotalBrl - freteMortoBrl).toFixed(2)
      ),
      prejuizoFreteMortoBRL: Number(freteMortoBrl.toFixed(2)),
      hubEscoamento15km: {
        id: `hub-${key}`,
        nome: `Receptores na Isócrona (${cidade})`,
        tipo: 'Cozinha Industrial (Desconto 30%)',
        distanciaDaLojaKm: 6.5,
        coordinates: [
          first.routeCache.destinationLat,
          first.routeCache.destinationLon,
        ],
        recuperacaoFinanceiraPct: 70,
      },
    });
  }

  return suppliers;
}

/**
 * Deriva a fila de incidentes de recusa/devolução diretamente dos blocos reais da API.
 */
export function buildIncidentsFromLineageBlocks(
  blocks: FiscalLineageBlock[]
): RefusedLoadIncident[] {
  const incidents: RefusedLoadIncident[] = [];

  for (const blk of blocks) {
    const firstItem = blk.auditDocument.items[0];
    const isMitigated =
      firstItem != null && firstItem.disposalDestination !== 'Landfill';
    const freteMortoBrl = blk.freightCtes.reduce((acc, c) => acc + c.vTPrest, 0);
    const loadValueBrl = Math.max(
      0,
      blk.auditDocument.totalFinancialLossBrl - freteMortoBrl
    );

    incidents.push({
      id: `api-inc-${blk.auditDocument.id}`,
      auditId: blk.auditDocument.id,
      auditItemId: firstItem?.id,
      blockId: blk.idGuidBlockAudit,
      source: blk.returnNfes.length > 0 ? 'XML_NFE' : 'MANUAL_DOCK',
      nfeNumber: String(blk.parentSaleNfe.nNF).padStart(9, '0'),
      accessKey: blk.parentSaleNfe.accessKey,
      clientName:
        blk.parentSaleNfe.dest.xNome || blk.auditDocument.destinationMunName,
      clientId: blk.parentSaleNfe.dest.cnpjCpf
        ? `CLI-${blk.parentSaleNfe.dest.cnpjCpf.slice(0, 5)}`
        : undefined,
      routeDistanceKm: blk.auditDocument.routeDistanceKm,
      ncm: firstItem?.ncm || blk.parentSaleNfe.itens[0]?.ncm || '08101000',
      productName:
        firstItem?.productDescription ||
        blk.parentSaleNfe.itens[0]?.xProd ||
        blk.tituloBloco,
      refusedWeightKg: blk.auditDocument.totalReturnedWeightKg,
      loadValueBrl: Number(loadValueBrl.toFixed(2)),
      deadFreightBrl: Number(freteMortoBrl.toFixed(2)),
      infCplRaw:
        blk.auditDocument.lossReasonSummary ||
        blk.returnNfes[0]?.infCpl ||
        'Sem observação complementar (<infCpl>).',
      aiClassification: toAiClassification(blk.auditDocument.lossReasonCategory),
      suggestedUsabilityPercent:
        blk.auditDocument.lossReasonCategory === 'COLD_CHAIN_BREAK' ? 65 : 85,
      tempC:
        blk.auditDocument.lossReasonCategory === 'COLD_CHAIN_BREAK' ? 11.5 : 7.5,
      elapsedHours: 2.5,
      docaLat: blk.routeCache.destinationLat,
      docaLng: blk.routeCache.destinationLon,
      emissions: {
        transportCo2eKg: blk.auditDocument.totalDeadFreightCo2eKg,
        productionCo2eKg: blk.auditDocument.totalEmbeddedFoodCo2eKg,
        landfillMethaneCo2eKg: blk.auditDocument.totalDisposalCo2eKg,
      },
      status: isMitigated ? 'MITIGATED' : 'PENDING',
      resolution: isMitigated && firstItem
        ? {
            incidentId: `api-inc-${blk.auditDocument.id}`,
            destination:
              firstItem.disposalDestination === 'Composting'
                ? 'COMPOSTING'
                : firstItem.disposalDestination === 'FoodBankDonation'
                ? 'FOOD_BANK_DONATION'
                : 'REDIRECT_DISCOUNT',
            usabilityPercent: 85,
            targetLocationId: firstItem.disposalDestination,
            targetLocationName: destinationLabel(firstItem.disposalDestination),
            savedBrl:
              firstItem.disposalDestination === 'DiscountRedirection'
                ? Math.round(loadValueBrl * 0.65)
                : 0,
            savedCo2eKg: Number(
              Math.max(
                0,
                firstItem.returnedWeightKg * 0.68 - firstItem.disposalCo2eKg
              ).toFixed(1)
            ),
          }
        : undefined,
    });
  }

  return incidents;
}

/**
 * Deriva registros de auditoria (para Laudos/Exportação/Upload) a partir de devoluções + blocos da API.
 */
export function buildAuditRecordsFromApi(
  returns: Devolucao[],
  blocks: FiscalLineageBlock[]
): FiscalAuditRecord[] {
  if (returns.length > 0) {
    return returns.map((d) => {
      const matchingBlock = blocks.find((b) =>
        b.returnNfes.some((rn) => String(rn.nNF).padStart(9, '0') === d.numeroNfe)
      );
      const co2Alimento = matchingBlock
        ? matchingBlock.auditDocument.totalEmbeddedFoodCo2eKg +
          matchingBlock.auditDocument.totalDisposalCo2eKg
        : Number((d.qtdDevolvidaKg * 1.95).toFixed(1));
      const co2Frete = matchingBlock
        ? matchingBlock.auditDocument.totalDeadFreightCo2eKg
        : 0;

      return {
        id: d.id,
        chaveAcesso: d.chaveDevolucao,
        chaveNfeOriginalRef: d.refNFe,
        numeroDoc: d.numeroNfe,
        numeroNfeVendaOriginal:
          matchingBlock
            ? String(matchingBlock.parentSaleNfe.nNF).padStart(9, '0')
            : d.refNFe.slice(-9) || '—',
        cfop: d.cfop,
        dataEmissao: d.dhEmi.slice(0, 10),
        tipo: 'NF-e Devolução (finNFe=4)',
        codigoCliente: d.clienteCod,
        emitenteRazaoSocial: d.clienteNome,
        emitenteCnpj: d.clienteCnpj,
        supplierId: `api-sup-${d.clienteCnpj || d.clienteCod}`,
        itemCode: d.itemCod,
        ncmCodigo: d.ncm,
        insumoDescricao: d.itemNome,
        categoriaInsumo: classifyCategory(d.ncm),
        pesoKg: d.qtdDevolvidaKg,
        taxaDevNotaPct:
          d.qtdVendidaOriginalKg > 0
            ? Number(((d.qtdDevolvidaKg / d.qtdVendidaOriginalKg) * 100).toFixed(1))
            : 100,
        origemCidadeUf: d.cidadeUf,
        origemIbge: matchingBlock?.auditDocument.destinationMunCode || '',
        destinoCidadeUf: matchingBlock?.auditDocument.originMunName || 'Matriz',
        destinoIbge: matchingBlock?.auditDocument.originMunCode || '',
        distanciaKm: matchingBlock?.auditDocument.routeDistanceKm || 0,
        fatorUsadoValor: 'API',
        fatorUsadoUnidade: 'kg CO2e / kg',
        fatorFonteCientifica: 'FAO / Poore & Nemecek',
        statusPeso: d.infCpl ? 'IA (<infCpl>)' : 'Direto XML',
        motivoQuebraExtraidoIa:
          matchingBlock?.auditDocument.lossReasonCategory ||
          (d.falhas[0]?.regra ?? 'Conciliado'),
        textoInfCplOriginal: d.infCpl || '—',
        co2eAlimentoAterroKg: Number(co2Alimento.toFixed(1)),
        co2eFreteMortoKg: Number(co2Frete.toFixed(1)),
        co2eEmitidoKg: Number((co2Alimento + co2Frete).toFixed(1)),
        valorNotaBRL: d.valor,
        loteOrigem: 'API .NET',
      };
    });
  }

  return blocks.map((b) => {
    const firstItem = b.auditDocument.items[0];
    return {
      id: b.auditDocument.id,
      chaveAcesso: b.auditDocument.accessKey,
      chaveNfeOriginalRef: b.parentSaleNfe.accessKey,
      numeroDoc: String(b.parentSaleNfe.nNF).padStart(9, '0'),
      numeroNfeVendaOriginal: String(b.parentSaleNfe.nNF).padStart(9, '0'),
      cfop: firstItem?.cfop || '5202',
      dataEmissao: b.parentSaleNfe.dhEmi.slice(0, 10),
      tipo: 'NF-e Devolução (finNFe=4)',
      codigoCliente: b.parentSaleNfe.dest.cnpjCpf
        ? `CLI-${b.parentSaleNfe.dest.cnpjCpf.slice(0, 5)}`
        : 'CLI-API',
      emitenteRazaoSocial: b.parentSaleNfe.dest.xNome,
      emitenteCnpj: b.parentSaleNfe.dest.cnpjCpf,
      supplierId: `api-sup-${b.parentSaleNfe.dest.cnpjCpf || b.idGuidBlockAudit}`,
      itemCode: b.parentSaleNfe.itens[0]?.cProd || 'N/A',
      ncmCodigo: firstItem?.ncm || '07020000',
      insumoDescricao: firstItem?.productDescription || b.tituloBloco,
      categoriaInsumo: classifyCategory(firstItem?.ncm || '0702'),
      pesoKg: b.auditDocument.totalReturnedWeightKg,
      taxaDevNotaPct: firstItem?.physicalLossPercent ?? 100,
      origemCidadeUf: b.auditDocument.destinationMunName,
      origemIbge: b.auditDocument.destinationMunCode,
      destinoCidadeUf: b.auditDocument.originMunName,
      destinoIbge: b.auditDocument.originMunCode,
      distanciaKm: b.auditDocument.routeDistanceKm,
      fatorUsadoValor: 'API',
      fatorUsadoUnidade: 'kg CO2e / kg',
      fatorFonteCientifica: 'FAO / Poore & Nemecek',
      statusPeso: 'IA (<infCpl>)',
      motivoQuebraExtraidoIa: b.auditDocument.lossReasonCategory,
      textoInfCplOriginal: b.auditDocument.lossReasonSummary || '—',
      co2eAlimentoAterroKg: Number(
        (
          b.auditDocument.totalEmbeddedFoodCo2eKg +
          b.auditDocument.totalDisposalCo2eKg
        ).toFixed(1)
      ),
      co2eFreteMortoKg: Number(b.auditDocument.totalDeadFreightCo2eKg.toFixed(1)),
      co2eEmitidoKg: Number(b.auditDocument.totalCo2eKg.toFixed(1)),
      valorNotaBRL: b.auditDocument.totalFinancialLossBrl,
      loteOrigem: 'API .NET',
    };
  });
}

/**
 * Calcula a distribuição de causas de devolução a partir dos blocos reais da API.
 */
export function buildCausesBreakdownFromBlocks(
  blocks: FiscalLineageBlock[]
): { name: string; value: number }[] {
  if (blocks.length === 0) return [];
  const labels: Record<string, string> = {
    DOCK_DELAY: 'Atraso na Janela de Doca',
    COLD_CHAIN_BREAK: 'Quebra de Cadeia Fria',
    PHYSICAL_DAMAGE: 'Avaria Física / Embalagem',
    COMMERCIAL_ERROR: 'Divergência Comercial / Pedido',
  };
  const counts = new Map<string, number>();
  for (const b of blocks) {
    const key = b.auditDocument.lossReasonCategory || 'DOCK_DELAY';
    const label = labels[key] ?? key;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const total = blocks.length;
  return Array.from(counts.entries())
    .map(([name, count]) => ({
      name,
      value: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.value - a.value);
}

/**
 * Agrupa emissões por mês a partir dos blocos reais da API para o gráfico de evolução.
 */
export function buildMonthlyTrendFromBlocks(
  blocks: FiscalLineageBlock[]
): MonthlyTrendPoint[] {
  if (blocks.length === 0) return [];
  const byMonth = new Map<string, { compras: number; frete: number }>();

  for (const b of blocks) {
    const dt = new Date(b.parentSaleNfe.dhEmi);
    const label = Number.isNaN(dt.getTime())
      ? 'Atual'
      : dt.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
    const prev = byMonth.get(label) ?? { compras: 0, frete: 0 };
    prev.compras +=
      (b.auditDocument.totalEmbeddedFoodCo2eKg +
        b.auditDocument.totalDisposalCo2eKg) /
      1000;
    prev.frete += b.auditDocument.totalDeadFreightCo2eKg / 1000;
    byMonth.set(label, prev);
  }

  return Array.from(byMonth.entries()).map(([mes, val]) => ({
    mes,
    comprasNfeTon: Number(val.compras.toFixed(2)),
    freteCteTon: Number(val.frete.toFixed(2)),
    metaSetorialTon: Number(((val.compras + val.frete) * 0.7).toFixed(2)),
  }));
}

