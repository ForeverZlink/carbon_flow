import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  FileSpreadsheet,
  FileText,
  PlusCircle,
  Sparkles,
  ArrowRight,
  Download,
  Sun,
  Moon,
  RefreshCw,
  ChevronDown,
  BookOpen,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Toaster, toast as sonnerToast } from 'sonner';
import { Badge, Button, Card, StatePanel } from '@/components/ui/primitives';
import {
  BotanicalCornerLeaves,
  CartoonIllustrationFrame,
} from '@/components/ui/NatureArtwork';
import { SidebarNav, NavigationTab } from '@/components/SidebarNav';
import { HowItWorksView } from '@/components/HowItWorksView';
import { UploadDropzone } from '@/components/UploadDropzone';
import { KpiSummary } from '@/components/KpiSummary';
import { CarbonMap } from '@/components/CarbonMap';
import { AnalyticsCharts } from '@/components/AnalyticsCharts';
import { CriticalIncidentsQueue } from '@/components/CriticalIncidentsQueue';
import { ClientProfitabilityCard } from '@/components/ClientProfitabilityCard';
import { ExecutiveRoiCalculator } from '@/components/ExecutiveRoiCalculator';
import { TriageModal } from '@/components/TriageModal';
import { ManualIncidentModal } from '@/components/ManualIncidentModal';
import { FiscalLineageView } from '@/components/FiscalLineageView';
import { DemoControlBar } from '@/components/DemoControlBar';
import { ParametersView } from '@/components/ParametersView';
import { DataSourceSwitcher } from '@/components/DataSourceSwitcher';
import {
  obterParametrosSincrono,
  obterDashboardKpis,
  listarLineageBlocks,
  listarMatrizDevolucoes,
  getApiStatus,
  setApiSourceMode,
  ApiSourceMode,
  ApiStatusSnapshot,
  DashboardKpisApiResponse,
  carbonEventBus,
  formatApiErrorMessage,
} from '@/api/carbonApi';
import {
  buildAuditRecordsFromApi,
  buildCausesBreakdownFromBlocks,
  buildHeadquartersFromLineageBlocks,
  buildIncidentsFromLineageBlocks,
  buildKpisFromApi,
  buildMonthlyTrendFromBlocks,
  buildSuppliersFromLineageBlocks,
} from '@/lib/apiAdapters';
import {
  HEADQUARTERS_PLANT,
  INITIAL_SUPPLIERS,
  WHAT_IF_SCENARIOS,
  INITIAL_AUDIT_RECORDS,
  UPLOADED_BATCH_RECORDS,
  MONTHLY_TREND_DATA,
  INITIAL_REFUSED_LOAD_INCIDENTS,
} from '@/data/mockCarbonData';
import {
  exportAuditWorkbookXLSX,
  exportOfficialReportPDF,
} from '@/lib/exportReports';
import {
  Devolucao,
  KpiSummaryData,
  RefusedLoadIncident,
  SupplierNode,
  TriageResolution,
} from '@/types/carbon';
import { FiscalLineageBlock } from '@/types/efEntities';
import { FISCAL_LINEAGE_BLOCKS } from '@/mocks/efChainDataset';
import { formatCurrency } from '@/lib/utils';

const TAB_META: Record<NavigationTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Visão Geral',
    subtitle:
      'Quanto dinheiro e quantos alimentos estão em risco nas devoluções — e o impacto climático evitável.',
  },
  ingestion: {
    title: 'Importar Notas Fiscais (XML)',
    subtitle:
      'Envie o arquivo .ZIP com suas notas fiscais e consulte qualquer documento pela chave de 44 dígitos.',
  },
  audit: {
    title: 'Conferência de Devoluções',
    subtitle:
      'Compara automaticamente a Nota de Venda com a Nota de Devolução para detectar cobranças indevidas.',
  },
  map: {
    title: 'Mapa de Resgate de Cargas',
    subtitle:
      'Veja quanto tempo falta para a carga estragar e quais locais próximos podem comprar ou receber o alimento.',
  },
  'how-it-works': {
    title: 'Como Funciona',
    subtitle:
      'Entenda em poucos segundos o fluxo completo, os diferenciais operacionais e a arquitetura da plataforma.',
  },
  parameters: {
    title: 'Configurações & Fatores',
    subtitle:
      'Conexão com a API, fatores de carbono, locais de destino e reprocessamento do histórico.',
  },
};

const AI_SHORT_LABEL: Record<RefusedLoadIncident['aiClassification'], string> = {
  DOCK_DELAY: 'Atraso na doca',
  COLD_CHAIN_BREAK: 'Quebra térmica',
  PHYSICAL_DAMAGE: 'Avaria física',
  COMMERCIAL_ERROR: 'Divergência pedido',
};

const EMPTY_KPI_SUMMARY: KpiSummaryData = {
  emissoesTotaisTon: 0,
  comparacaoSetorialPct: 0,
  intensidadeComprasTon: 0,
  percentualCompras: 0,
  pegadaLogisticaTon: 0,
  percentualLogistica: 0,
  totalTkm: 0,
  totalNfeCount: 0,
  totalCteCount: 0,
  coberturaAuditavelPct: 0,
  itensSanitizadosIaCount: 0,
  economiaProjetadaTon: 0,
  economiaFreteBRL: 0,
  prejuizoTotalBRL: 0,
  taxaDevolucaoMediaPct: 0,
  toneladasAlimentoPerdido: 0,
  emissaoIncorridaEvitavelTon: 0,
  emissaoIncorridaRangeTon: [0, 0],
  emissaoEmbutidaDesperdicadaTon: 0,
  emissaoEmbutidaRangeTon: [0, 0],
  valorDevolvidoSemLastroBrl: 0,
  devolucoesSemLastroCount: 0,
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavigationTab>('overview');
  const [hasUploadedExtraBatch, setHasUploadedExtraBatch] = useState(false);
  const [activeScenarioIds, setActiveScenarioIds] = useState<string[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(
    null
  );
  const [supplierTableFilterId, setSupplierTableFilterId] = useState<
    string | null
  >(null);
  const [auditFocusDivergences, setAuditFocusDivergences] = useState(false);

  // Dark mode state (persisted)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('carbonEngine.theme') === 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    window.localStorage.setItem(
      'carbonEngine.theme',
      darkMode ? 'dark' : 'light'
    );
  }, [darkMode]);

  // Export dropdown menu state (secondary actions grouped in <= 2 clicks)
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [exportMenuOpen]);

  // Mock incidents state
  const [mockIncidents, setMockIncidents] = useState<RefusedLoadIncident[]>(
    INITIAL_REFUSED_LOAD_INCIDENTS
  );

  // Real API state (strictly separated from mock data)
  const [apiStatus, setApiStatus] = useState<ApiStatusSnapshot>(() =>
    getApiStatus()
  );
  const [apiLoading, setApiLoading] = useState<boolean>(
    () => getApiStatus().mode === 'API'
  );
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiKpis, setApiKpis] = useState<DashboardKpisApiResponse | null>(null);
  const [apiBlocks, setApiBlocks] = useState<FiscalLineageBlock[]>([]);
  const [apiReturns, setApiReturns] = useState<Devolucao[]>([]);
  const [apiLiveIncidents, setApiLiveIncidents] = useState<
    RefusedLoadIncident[]
  >([]);

  const [triageModalIncident, setTriageModalIncident] =
    useState<RefusedLoadIncident | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [paramRevision, setParamRevision] = useState(0);
  const [dockTempOverrideC, setDockTempOverrideC] = useState<number | null>(
    null
  );

  const isApiMode = apiStatus.mode === 'API';

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' = 'success') => {
      if (type === 'error') {
        sonnerToast.error(message);
      } else {
        sonnerToast.success(message);
      }
    },
    []
  );

  const loadApiDashboardData = useCallback(async () => {
    if (getApiStatus().mode !== 'API') {
      setApiLoading(false);
      setApiError(null);
      setApiStatus(getApiStatus());
      return;
    }

    setApiLoading(true);
    setApiError(null);
    try {
      const [kpisRes, blocksRes, returnsRes] = await Promise.all([
        obterDashboardKpis(),
        listarLineageBlocks(),
        listarMatrizDevolucoes({ page: 1, pageSize: 100 }),
      ]);
      setApiKpis(kpisRes);
      setApiBlocks(blocksRes);
      setApiReturns(returnsRes.items);
      setApiStatus(getApiStatus());
    } catch (err) {
      setApiError(formatApiErrorMessage(err));
      setApiKpis(null);
      setApiBlocks([]);
      setApiReturns([]);
      setApiStatus(getApiStatus());
    } finally {
      setApiLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isApiMode) {
      carbonEventBus.connectSseStream();
    } else {
      carbonEventBus.disconnectSseStream();
    }
    void loadApiDashboardData();
  }, [isApiMode, paramRevision, loadApiDashboardData]);

  useEffect(() => {
    const onSourceChanged = () => {
      setApiStatus(getApiStatus());
      setSelectedSupplierId(null);
      setParamRevision((r) => r + 1);
    };
    const onDataMutated = () => {
      if (getApiStatus().mode === 'API') {
        void loadApiDashboardData();
      }
    };
    carbonEventBus.addEventListener('DATA_SOURCE_CHANGED', onSourceChanged);
    carbonEventBus.addEventListener('DATA_MUTATED', onDataMutated);
    return () => {
      carbonEventBus.removeEventListener(
        'DATA_SOURCE_CHANGED',
        onSourceChanged
      );
      carbonEventBus.removeEventListener('DATA_MUTATED', onDataMutated);
    };
  }, [loadApiDashboardData]);

  // ============================================================================
  // DERIVADOS: MODO API REAL vs MODO MOCK LOCAL
  // ============================================================================

  const activeScenarios = useMemo(
    () => WHAT_IF_SCENARIOS.filter((s) => activeScenarioIds.includes(s.id)),
    [activeScenarioIds]
  );

  const incidents: RefusedLoadIncident[] = useMemo(() => {
    if (!isApiMode) return mockIncidents;
    const fromBlocks = buildIncidentsFromLineageBlocks(apiBlocks);
    const seen = new Set(fromBlocks.map((i) => i.id));
    const extras = apiLiveIncidents.filter((i) => !seen.has(i.id));
    return [...extras, ...fromBlocks];
  }, [isApiMode, mockIncidents, apiBlocks, apiLiveIncidents]);

  const currentHeadquarters = useMemo(
    () => (isApiMode ? buildHeadquartersFromLineageBlocks(apiBlocks) : null),
    [isApiMode, apiBlocks]
  );

  const currentSuppliers: SupplierNode[] = useMemo(() => {
    if (isApiMode) {
      return buildSuppliersFromLineageBlocks(apiBlocks);
    }

    return INITIAL_SUPPLIERS.map((sup) => {
      const replacementScenario = activeScenarios.find(
        (sc) => sc.fornecedorAtualId === sup.id
      );
      if (replacementScenario) return replacementScenario.fornecedorNovo;
      if (hasUploadedExtraBatch && sup.id === 'cli-campinas-01') {
        return {
          ...sup,
          pesoTotalTon: sup.pesoTotalTon + 1.9,
          emissaoComprasTon: sup.emissaoComprasTon + 3.7,
          emissaoTotalTon: sup.emissaoTotalTon + 3.75,
          custoFreteTrimestralBRL: sup.custoFreteTrimestralBRL + 12350,
        };
      }
      return sup;
    });
  }, [isApiMode, apiBlocks, activeScenarios, hasUploadedExtraBatch]);

  const currentAuditRecords = useMemo(() => {
    if (isApiMode) {
      return buildAuditRecordsFromApi(apiReturns, apiBlocks);
    }

    const base = hasUploadedExtraBatch
      ? [...UPLOADED_BATCH_RECORDS, ...INITIAL_AUDIT_RECORDS]
      : INITIAL_AUDIT_RECORDS;

    return base.map((rec) => {
      const replacementScenario = activeScenarios.find(
        (sc) => sc.fornecedorAtualId === rec.supplierId
      );
      if (!replacementScenario) return rec;

      const newSup = replacementScenario.fornecedorNovo;
      const reductionFactor =
        newSup.emissaoTotalTon /
        (newSup.emissaoTotalTon + replacementScenario.reducaoCo2eTon);

      return {
        ...rec,
        supplierId: newSup.id,
        emitenteRazaoSocial: `${newSup.nomeFantasia}`,
        distanciaKm: newSup.distanciaKm,
        taxaDevNotaPct: newSup.taxaDevolucaoPct,
        co2eEmitidoKg: rec.co2eEmitidoKg * reductionFactor,
        valorNotaBRL: rec.valorNotaBRL * reductionFactor,
      };
    });
  }, [isApiMode, apiReturns, apiBlocks, hasUploadedExtraBatch, activeScenarios]);

  const sanitizedRecordsOnly = useMemo(
    () => currentAuditRecords.filter((r) => r.statusPeso === 'IA (<infCpl>)'),
    [currentAuditRecords]
  );

  const monthlyTrendData = useMemo(
    () =>
      isApiMode ? buildMonthlyTrendFromBlocks(apiBlocks) : MONTHLY_TREND_DATA,
    [isApiMode, apiBlocks]
  );

  const causesBreakdown = useMemo(
    () => (isApiMode ? buildCausesBreakdownFromBlocks(apiBlocks) : undefined),
    [isApiMode, apiBlocks]
  );

  const kpiSummary: KpiSummaryData = useMemo(() => {
    if (isApiMode) {
      if (!apiKpis) return EMPTY_KPI_SUMMARY;
      return buildKpisFromApi(apiKpis, apiBlocks);
    }

    const sysParams = obterParametrosSincrono();
    const fatorMethaneRatio =
      sysParams.fatorMetanoAterroKgCo2ePorKg.valor / 0.68;
    const fatorDieselRatio =
      sysParams.dieselRefrigeradoKgCo2ePorTkm.valor / 0.096;
    const mediaNcmProd =
      sysParams.fatoresNcm.reduce(
        (acc, f) => acc + f.fatorProducaoKgCo2ePorKg,
        0
      ) / Math.max(1, sysParams.fatoresNcm.length);
    const fatorProdRatio = mediaNcmProd / 6.926;

    const manualIncidents = mockIncidents.filter(
      (i) => i.source === 'MANUAL_DOCK'
    );
    const mitigatedIncidents = mockIncidents.filter(
      (i) => i.status === 'MITIGATED' && i.resolution
    );

    const extraManualFoodAterroTon = manualIncidents.reduce(
      (acc, i) =>
        acc +
        (i.emissions.productionCo2eKg + i.emissions.landfillMethaneCo2eKg) /
          1000,
      0
    );
    const extraManualTransportTon = manualIncidents.reduce(
      (acc, i) => acc + i.emissions.transportCo2eKg / 1000,
      0
    );
    const extraManualLossBrl = manualIncidents.reduce(
      (acc, i) => acc + i.loadValueBrl + i.deadFreightBrl,
      0
    );
    const extraManualWeightTon = manualIncidents.reduce(
      (acc, i) => acc + i.refusedWeightKg / 1000,
      0
    );

    const triageSavedBrl = mitigatedIncidents.reduce(
      (acc, i) => acc + (i.resolution?.savedBrl || 0),
      0
    );
    const triageSavedCo2Ton = mitigatedIncidents.reduce(
      (acc, i) => acc + (i.resolution?.savedCo2eKg || 0) / 1000,
      0
    );

    const baseAlimentoAterro =
      94.0 * fatorProdRatio +
      44.5 * fatorMethaneRatio +
      (hasUploadedExtraBatch ? 3.7 : 0) +
      extraManualFoodAterroTon;
    const baseFreteMorto =
      10.1 * fatorDieselRatio +
      (hasUploadedExtraBatch ? 0.05 : 0) +
      extraManualTransportTon;

    const deltaAlimento = activeScenarios.reduce(
      (acc, s) => acc + s.impactoComprasDeltaTon,
      0
    );
    const deltaFrete = activeScenarios.reduce(
      (acc, s) => acc + s.impactoFreteDeltaTon,
      0
    );

    const alimentoLiquido = Math.max(
      0,
      baseAlimentoAterro + deltaAlimento - triageSavedCo2Ton
    );
    const freteLiquido = Math.max(0, baseFreteMorto + deltaFrete);
    const totalLiquido = Math.max(0.1, alimentoLiquido + freteLiquido);

    const totalTkm = currentSuppliers.reduce((acc, s) => acc + s.tkmTotal, 0);
    const prejTotalBRL =
      currentSuppliers.reduce((acc, s) => acc + s.custoFreteTrimestralBRL, 0) +
      extraManualLossBrl;
    const tonPerdidas =
      currentSuppliers.reduce((acc, s) => acc + s.pesoTotalTon, 0) +
      extraManualWeightTon;
    const mediaDevPct =
      currentSuppliers.length > 0
        ? currentSuppliers.reduce((acc, s) => acc + s.taxaDevolucaoPct, 0) /
          currentSuppliers.length
        : 0;

    const economiaProjetadaTon =
      activeScenarios.reduce((acc, s) => acc + s.reducaoCo2eTon, 0) +
      triageSavedCo2Ton;
    const economiaFreteBRL =
      activeScenarios.reduce((acc, s) => acc + s.economiaFreteBRL, 0) +
      triageSavedBrl;

    const comparacaoSetorialPct =
      -14.2 - (economiaProjetadaTon / 148.6) * 100;

    return {
      emissoesTotaisTon: Number(totalLiquido.toFixed(1)),
      comparacaoSetorialPct: Number(comparacaoSetorialPct.toFixed(1)),
      intensidadeComprasTon: Number(alimentoLiquido.toFixed(1)),
      percentualCompras: (alimentoLiquido / totalLiquido) * 100,
      pegadaLogisticaTon: Number(freteLiquido.toFixed(1)),
      percentualLogistica: (freteLiquido / totalLiquido) * 100,
      totalTkm,
      totalNfeCount: 1420 + (hasUploadedExtraBatch ? 180 : 0),
      totalCteCount:
        194 + (hasUploadedExtraBatch ? 26 : 0) + manualIncidents.length,
      coberturaAuditavelPct: 100,
      itensSanitizadosIaCount:
        47 + (hasUploadedExtraBatch ? 8 : 0) + manualIncidents.length,
      economiaProjetadaTon: Number(economiaProjetadaTon.toFixed(2)),
      economiaFreteBRL,
      prejuizoTotalBRL: prejTotalBRL,
      taxaDevolucaoMediaPct: Number(mediaDevPct.toFixed(1)),
      toneladasAlimentoPerdido: Number(tonPerdidas.toFixed(1)),
      emissaoIncorridaEvitavelTon: Number(
        (freteLiquido + alimentoLiquido * 0.32).toFixed(1)
      ),
      emissaoEmbutidaDesperdicadaTon: Number((alimentoLiquido * 0.68).toFixed(1)),
      valorDevolvidoSemLastroBrl: 341280.5,
      devolucoesSemLastroCount: 26,
    };
  }, [
    isApiMode,
    apiKpis,
    apiBlocks,
    hasUploadedExtraBatch,
    activeScenarios,
    currentSuppliers,
    mockIncidents,
    paramRevision,
  ]);

  // ============================================================================
  // HANDLERS
  // ============================================================================

  const handleResolveIncident = (resolution: TriageResolution) => {
    if (isApiMode) {
      setApiLiveIncidents((prev) =>
        prev.map((inc) =>
          inc.id === resolution.incidentId
            ? { ...inc, status: 'MITIGATED', resolution }
            : inc
        )
      );
      void loadApiDashboardData();
    } else {
      setMockIncidents((prev) =>
        prev.map((inc) =>
          inc.id === resolution.incidentId
            ? { ...inc, status: 'MITIGATED', resolution }
            : inc
        )
      );
    }
    showToast(
      `Destino confirmado: +${formatCurrency(resolution.savedBrl)} recuperados e ${(resolution.savedCo2eKg / 1000).toFixed(2)} tCO2e evitadas.`
    );
  };

  const handleAddManualIncident = (newIncident: RefusedLoadIncident) => {
    if (isApiMode) {
      setApiLiveIncidents((prev) => [newIncident, ...prev]);
      void loadApiDashboardData();
    } else {
      setMockIncidents((prev) => [newIncident, ...prev]);
    }
    showToast(
      `Recusa registrada (${newIncident.productName} • ${newIncident.refusedWeightKg} kg).`
    );
  };

  const handleToggleScenario = (scenarioId: string) => {
    setActiveScenarioIds((prev) => {
      const exists = prev.includes(scenarioId);
      const next = exists
        ? prev.filter((id) => id !== scenarioId)
        : [...prev, scenarioId];

      const scen = WHAT_IF_SCENARIOS.find((s) => s.id === scenarioId);
      if (scen) {
        if (!exists) {
          setSelectedSupplierId(scen.fornecedorNovo.id);
          showToast(
            `Ação ativada: -${scen.reducaoCo2eTon} t CO2e e +${formatCurrency(scen.economiaFreteBRL)} recuperados`
          );
        } else {
          setSelectedSupplierId(scen.fornecedorAtualId);
        }
      }
      return next;
    });
  };

  const handleBatchComplete = (fileName: string) => {
    if (isApiMode) {
      void loadApiDashboardData();
      showToast(`Arquivo ${fileName} enviado para a fila de ingestão da API.`);
    } else {
      setHasUploadedExtraBatch(true);
      showToast(`Lote ${fileName} cruzado via <refNFe> com sucesso.`);
    }
  };

  const handleFilterAuditBySupplier = (supplierId: string) => {
    setSupplierTableFilterId(supplierId);
    setActiveTab('audit');
  };

  const handleExportXLSX = () => {
    const fileName = exportAuditWorkbookXLSX(
      currentAuditRecords,
      currentSuppliers,
      kpiSummary,
      activeScenarios
    );
    setExportMenuOpen(false);
    showToast(`Planilha baixada: ${fileName}`);
  };

  const handleExportPDF = () => {
    const fileName = exportOfficialReportPDF(
      currentAuditRecords,
      currentSuppliers,
      kpiSummary,
      activeScenarios
    );
    setExportMenuOpen(false);
    showToast(`Laudo PDF baixado: ${fileName}`);
  };

  const handleDataSourceModeChanged = (mode: ApiSourceMode) => {
    setApiStatus(getApiStatus());
    showToast(
      mode === 'API'
        ? `Fonte alterada para API Real (${getApiStatus().baseUrl})`
        : 'Fonte alterada para Dados Mockados (Local)'
    );
  };

  const currentMeta = TAB_META[activeTab];
  const mitigatedCount = incidents.filter((i) => i.status === 'MITIGATED').length;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row app-ambient-bg text-slate-900 dark:text-slate-100 transition-colors">
      {/* Left Sidebar Navigation */}
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        totalEmissionsTon={kpiSummary.emissoesTotaisTon}
        activeSimulationsCount={activeScenarios.length + mitigatedCount}
        savedEmissionsTon={kpiSummary.economiaProjetadaTon}
        savedMoneyBRL={kpiSummary.economiaFreteBRL}
        hasUploadedExtraBatch={hasUploadedExtraBatch}
        totalDocsCount={currentAuditRecords.length}
        dataSourceMode={apiStatus.mode}
      />

      {/* Right Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Botanical Top Header */}
        <header className="sticky top-0 z-[500] h-16 border-b border-[#D6E4D1] dark:border-[#1B3F31] bg-white/85 dark:bg-[#0B2018]/90 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {HEADQUARTERS_PLANT.razaoSocial}
            </span>
            <ChevronRight className="hidden md:inline h-3.5 w-3.5 text-slate-300 dark:text-slate-700 shrink-0" />
            <span className="hidden md:inline font-medium text-slate-600 dark:text-slate-300 truncate">
              {currentMeta.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Pílula discreta de status da fonte de dados */}
            <button
              type="button"
              onClick={() => setActiveTab('parameters')}
              title="Alterar fonte de dados ou conexão com a API"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  !isApiMode
                    ? 'bg-amber-500'
                    : apiError
                    ? 'bg-crimson-500'
                    : 'bg-emerald-500'
                }`}
              />
              <span>
                {!isApiMode
                  ? 'Modo Demo'
                  : apiError
                  ? 'API Offline'
                  : 'API .NET'}
              </span>
            </button>

            {activeTab !== 'how-it-works' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setActiveTab('how-it-works')}
                className="hidden lg:inline-flex"
              >
                <BookOpen className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Como Funciona</span>
              </Button>
            )}

            {/* Alternar Modo Claro / Escuro */}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={
                darkMode ? 'Ativar modo claro' : 'Ativar modo escuro'
              }
              title={darkMode ? 'Modo Claro' : 'Modo Escuro'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-all active:scale-95 cursor-pointer"
            >
              {darkMode ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            {/* Menu compacto de Exportação (ações secundárias em 2 cliques) */}
            <div ref={exportMenuRef} className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setExportMenuOpen((v) => !v)}
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Exportar</span>
                <ChevronDown className="h-3 w-3 text-slate-400" />
              </Button>

              <AnimatePresence>
                {exportMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    role="menu"
                    className="absolute right-0 top-full mt-2 z-[950] w-52 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-elevated space-y-0.5"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleExportPDF}
                      className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      Exportar Laudo (.PDF)
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleExportXLSX}
                      className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      Exportar Planilha (.XLSX)
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Ação principal única do cabeçalho */}
            <Button
              variant="primary"
              size="sm"
              onClick={() => setManualModalOpen(true)}
            >
              <PlusCircle className="h-3.5 w-3.5 text-emerald-400 dark:text-white" />
              <span className="hidden md:inline">Registrar Recusa</span>
              <span className="md:hidden">Recusa</span>
            </Button>
          </div>
        </header>

        {/* Notificações empilháveis estilo Vercel / Linear */}
        <Toaster
          position="top-right"
          richColors
          closeButton
          theme={darkMode ? 'dark' : 'light'}
          toastOptions={{
            className: 'font-sans text-xs rounded-2xl shadow-elevated',
          }}
        />

        {/* Main Workspace */}
        <main className="flex-1 p-4 sm:p-7 lg:p-10 max-w-[1380px] w-full mx-auto space-y-7">
          {/* Clean Page Header */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-950 dark:text-slate-100">
                {currentMeta.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                {currentMeta.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {activeTab === 'overview' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportPDF}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Exportar Laudo ESG (PDF)
                </Button>
              )}
              {isApiMode && activeTab !== 'how-it-works' && (
                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={apiLoading}
                  onClick={() => void loadApiDashboardData()}
                >
                  {!apiLoading && <RefreshCw className="h-3.5 w-3.5" />}
                  Atualizar da API
                </Button>
              )}
            </div>
          </div>

          {/* Banner de erro global quando em modo API Real e a API está indisponível */}
          {isApiMode &&
            apiError &&
            activeTab !== 'audit' &&
            activeTab !== 'parameters' &&
            activeTab !== 'how-it-works' && (
            <StatePanel
              variant="error"
              compact
              title="Não foi possível carregar dados da API .NET"
              description={apiError}
              action={
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void loadApiDashboardData()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Tentar novamente
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setApiSourceMode('MOCK');
                      handleDataSourceModeChanged('MOCK');
                    }}
                  >
                    Alternar para Mock
                  </Button>
                </>
              }
            />
          )}

          {/* Tab Content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-6"
            >
              {/* 1. VISÃO GERAL */}
              {activeTab === 'overview' && (
                <>
                  {/* Banner Ilustrado Natureza & Missão */}
                  <Card className="relative overflow-hidden rounded-3xl p-5 sm:p-6 subtle-dot-grid">
                    <BotanicalCornerLeaves className="absolute -top-2 -right-2 w-28 h-28" />
                    <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-5">
                      <div className="lg:col-span-8 space-y-2.5">
                        <Badge variant="sage">
                          Logística Limpa &amp; Combate ao Desperdício
                        </Badge>
                        <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#11241A] dark:text-white tracking-tight">
                          Cada devolução auditada e cada carga resgatada mantêm
                          mais alimento no destino certo e mais árvores em pé.
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                          Acompanhe abaixo as divergências fiscais, as cargas
                          críticas na doca e a redução real de emissões a partir
                          dos seus XMLs.
                        </p>
                        <div className="pt-1 flex flex-wrap items-center gap-2.5">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => setActiveTab('ingestion')}
                          >
                            Importar Notas (.ZIP)
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setActiveTab('how-it-works')}
                          >
                            <BookOpen className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                            Ver Como Funciona
                          </Button>
                        </div>
                      </div>
                      <div className="lg:col-span-4">
                        <CartoonIllustrationFrame
                          src="/illustrations/forest-impact-banner.jpg"
                          alt="Ilustração cartoon de floresta verde viva e rio limpo sob o sol"
                          aspectClass="aspect-[16/9]"
                          badgeText="Impacto ambiental auditável"
                        />
                      </div>
                    </div>
                  </Card>

                  <KpiSummary
                    kpis={kpiSummary}
                    activeSimulationsCount={
                      activeScenarios.length + mitigatedCount
                    }
                    loading={isApiMode && apiLoading}
                    onOpenIntegrityAudit={() => {
                      setAuditFocusDivergences(true);
                      setActiveTab('audit');
                    }}
                  />
                  <CriticalIncidentsQueue
                    incidents={incidents}
                    loading={isApiMode && apiLoading}
                    onOpenTriage={(inc) => setTriageModalIncident(inc)}
                    onOpenManualModal={() => setManualModalOpen(true)}
                  />
                  <ClientProfitabilityCard
                    blocks={isApiMode ? apiBlocks : FISCAL_LINEAGE_BLOCKS}
                    loading={isApiMode && apiLoading}
                    onInspectClientAudit={() => {
                      setAuditFocusDivergences(true);
                      setActiveTab('audit');
                    }}
                  />
                  <ExecutiveRoiCalculator kpis={kpiSummary} />
                  <AnalyticsCharts
                    suppliers={currentSuppliers}
                    monthlyData={monthlyTrendData}
                    causesData={causesBreakdown}
                    economiaProjetadaTon={kpiSummary.economiaProjetadaTon}
                    loading={isApiMode && apiLoading}
                  />
                </>
              )}

              {/* 2. IMPORTAR XML */}
              {activeTab === 'ingestion' && (
                <UploadDropzone
                  onBatchComplete={handleBatchComplete}
                  hasUploadedExtraBatch={hasUploadedExtraBatch}
                  onResetBatch={() => {
                    setHasUploadedExtraBatch(false);
                    showToast('Lote inicial restaurado.');
                  }}
                  sanitizedCount={kpiSummary.itensSanitizadosIaCount}
                  sanitizedRecords={sanitizedRecordsOnly}
                />
              )}

              {/* 3. MAPA & VIDA ÚTIL */}
              {activeTab === 'map' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                  <div className="xl:col-span-8 min-h-[520px] flex flex-col">
                    <CarbonMap
                      suppliers={currentSuppliers}
                      headquarters={currentHeadquarters}
                      selectedSupplierId={selectedSupplierId}
                      externalTempC={dockTempOverrideC}
                      onSelectSupplier={(sup) =>
                        setSelectedSupplierId(sup ? sup.id : null)
                      }
                      onFilterAuditBySupplier={handleFilterAuditBySupplier}
                      onOpenSimulator={() => {
                        const sup = currentSuppliers.find(
                          (s) => s.id === selectedSupplierId
                        );
                        const matching = sup
                          ? incidents.find((inc) =>
                              inc.clientName
                                .toLowerCase()
                                .includes(sup.cidade.toLowerCase())
                            )
                          : incidents[0];
                        if (matching) {
                          setTriageModalIncident(matching);
                        } else {
                          setManualModalOpen(true);
                        }
                      }}
                    />
                  </div>

                  <div className="xl:col-span-4 flex flex-col">
                    <Card className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Rotas / Cargas Críticas
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
                          Clique em uma doca para abrir a isócrona e a triagem.
                        </p>

                        {isApiMode && apiLoading ? (
                          <StatePanel
                            variant="loading"
                            title="Carregando rotas..."
                          />
                        ) : currentSuppliers.length === 0 ? (
                          <StatePanel
                            variant="empty"
                            title="Nenhuma rota auditada"
                            description="Importe XMLs ou registre uma recusa para plotar docas no mapa."
                          />
                        ) : (
                          <div className="space-y-3">
                            {currentSuppliers.map((sup) => {
                              const isSelected = selectedSupplierId === sup.id;
                              const matchingIncident = incidents.find((inc) =>
                                inc.clientName
                                  .toLowerCase()
                                  .includes(sup.cidade.toLowerCase())
                              );

                              return (
                                <div
                                  key={sup.id}
                                  onClick={() => setSelectedSupplierId(sup.id)}
                                  className={`cursor-pointer rounded-lg border p-3.5 transition-colors space-y-2 ${
                                    isSelected
                                      ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/30'
                                      : 'border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                                      {sup.cidade} ({sup.taxaDevolucaoPct}% Dev)
                                    </span>
                                    <span className="font-mono font-semibold text-crimson-600 dark:text-red-400">
                                      {formatCurrency(
                                        sup.custoFreteTrimestralBRL
                                      )}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {sup.codigoCliente} • {sup.insumo}
                                  </div>

                                  {matchingIncident && (
                                    <div className="rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 p-2 space-y-1.5">
                                      <div className="flex flex-wrap items-center justify-between gap-1">
                                        <Badge
                                          variant={
                                            matchingIncident.status ===
                                            'MITIGATED'
                                              ? 'emerald'
                                              : 'amber'
                                          }
                                          className="text-[10px]"
                                        >
                                          <Sparkles className="h-2.5 w-2.5" />
                                          {
                                            AI_SHORT_LABEL[
                                              matchingIncident.aiClassification
                                            ]
                                          }{' '}
                                          •{' '}
                                          {
                                            matchingIncident.suggestedUsabilityPercent
                                          }
                                          %
                                        </Badge>
                                        <span className="font-mono text-[10px] text-slate-400">
                                          &lt;infCpl&gt;
                                        </span>
                                      </div>
                                      <p className="font-mono text-[10px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                                        &quot;{matchingIncident.infCplRaw}&quot;
                                      </p>
                                      <div className="pt-1 flex items-center justify-between gap-2">
                                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium truncate">
                                          ↳ {sup.hubEscoamento15km.nome}
                                        </span>
                                        <Button
                                          variant={
                                            matchingIncident.status ===
                                            'MITIGATED'
                                              ? 'outline'
                                              : 'primary'
                                          }
                                          size="sm"
                                          className="h-7 px-2.5 text-[11px] shrink-0"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setTriageModalIncident(
                                              matchingIncident
                                            );
                                          }}
                                        >
                                          {matchingIncident.status ===
                                          'MITIGATED'
                                            ? 'Ver Triagem'
                                            : 'Resolver'}
                                          <ArrowRight className="h-3 w-3" />
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </Card>
                  </div>
                </div>
              )}

              {/* 4. AUDITORIA FISCAL */}
              {activeTab === 'audit' && (
                <FiscalLineageView
                  supplierFilterId={supplierTableFilterId}
                  onClearSupplierFilter={() => setSupplierTableFilterId(null)}
                  initialOnlyDivergent={auditFocusDivergences}
                  onConsumeInitialOnlyDivergent={() =>
                    setAuditFocusDivergences(false)
                  }
                  onOpenRescueMapForBlock={(blk, tempC) => {
                    setDockTempOverrideC(tempC);
                    const cleanDestCnpj = (
                      blk.parentSaleNfe.dest.cnpjCpf ||
                      blk.returnNfes[0]?.emit.cnpjCpf ||
                      ''
                    ).replace(/\D/g, '');
                    const destCity = (
                      blk.parentSaleNfe.dest.xMun ||
                      blk.auditDocument.destinationMunName ||
                      ''
                    ).toLowerCase();
                    const matchSup =
                      currentSuppliers.find(
                        (s) =>
                          cleanDestCnpj.length > 0 &&
                          s.cnpj.replace(/\D/g, '') === cleanDestCnpj
                      ) ??
                      currentSuppliers.find((s) =>
                        destCity.includes(s.cidade.toLowerCase())
                      ) ??
                      currentSuppliers[0];
                    if (matchSup) {
                      setSelectedSupplierId(matchSup.id);
                    }
                    setActiveTab('map');
                    showToast(
                      `Mapa aberto na doca de ${matchSup?.razaoSocial ?? 'destino'} (${tempC.toFixed(1)}°C).`
                    );
                  }}
                />
              )}

              {/* 5. COMO FUNCIONA */}
              {activeTab === 'how-it-works' && (
                <HowItWorksView onNavigateTab={(tab) => setActiveTab(tab)} />
              )}

              {/* 6. CONFIGURAÇÕES & PARÂMETROS */}
              {activeTab === 'parameters' && (
                <div className="space-y-6">
                  <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Fonte de Dados & Conexão com Back-end
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Alterne entre a API .NET real e os dados mockados locais para testes.
                      </p>
                    </div>
                    <DataSourceSwitcher
                      status={apiStatus}
                      onModeChanged={handleDataSourceModeChanged}
                      onRefreshData={() => void loadApiDashboardData()}
                    />
                  </Card>

                  <ParametersView
                    onParametersChanged={() => {
                      setParamRevision((r) => r + 1);
                      showToast('Parâmetros atualizados! KPIs recalculados.');
                    }}
                  />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Modal 1: Triagem de Destino */}
      <TriageModal
        incident={triageModalIncident}
        open={Boolean(triageModalIncident)}
        onOpenChange={(open) => !open && setTriageModalIncident(null)}
        onConfirmResolution={handleResolveIncident}
      />

      {/* Modal 2: Registro de Recusa na Doca */}
      <ManualIncidentModal
        open={manualModalOpen}
        onOpenChange={setManualModalOpen}
        clients={currentSuppliers}
        onAddIncident={handleAddManualIncident}
      />

      {/* Barra de Simulação Demo: visível apenas em Configurações ou modo Mock para manter o pitch limpo */}
      {(activeTab === 'parameters' || !isApiMode) && (
        <DemoControlBar
          onSimulatedRecusa={(detail, incident) => {
            handleAddManualIncident(incident);
            if (currentSuppliers[0]) {
              setSelectedSupplierId(currentSuppliers[0].id);
            }
            setActiveTab('map');
            showToast(
              `Recusa na doca detectada! Isócrona calculada (${detail.receptorRecomendado.tempoEstimadoMinutos} min até ${detail.receptorRecomendado.nome}).`
            );
          }}
          onInjectedSuspiciousDevolucao={(dev) => {
            setActiveTab('audit');
            showToast(
              `Devolução suspeita Nº ${dev.numeroNfe} injetada (Score ${dev.score}/100 • ${dev.falhas.length} falhas).`
            );
          }}
          onOpenTriageForIncident={(inc) => setTriageModalIncident(inc)}
          onNotifyError={(msg) => showToast(msg, 'error')}
        />
      )}
    </div>
  );
}

export default App;
