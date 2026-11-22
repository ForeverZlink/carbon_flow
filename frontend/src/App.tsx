import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  PlusCircle,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { SidebarNav, NavigationTab } from '@/components/SidebarNav';
import { UploadDropzone } from '@/components/UploadDropzone';
import { KpiSummary } from '@/components/KpiSummary';
import { CarbonMap } from '@/components/CarbonMap';
import { SupplierSimulator } from '@/components/SupplierSimulator';
import { AnalyticsCharts } from '@/components/AnalyticsCharts';
import { AuditTable } from '@/components/AuditTable';
import { ReportsView } from '@/components/ReportsView';
import { CriticalIncidentsQueue } from '@/components/CriticalIncidentsQueue';
import { TriageModal } from '@/components/TriageModal';
import { ManualIncidentModal } from '@/components/ManualIncidentModal';
import { FiscalLineageView } from '@/components/FiscalLineageView';
import { DemoControlBar } from '@/components/DemoControlBar';
import { ParametersView } from '@/components/ParametersView';
import {
  obterParametrosSincrono,
  obterDashboardKpis,
  getApiStatus,
  setApiSourceMode,
  ApiSourceMode,
  carbonEventBus,
} from '@/api/carbonApi';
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
  KpiSummaryData,
  RefusedLoadIncident,
  SupplierNode,
  TriageResolution,
} from '@/types/carbon';
import { formatCurrency } from '@/lib/utils';

const TAB_META: Record<
  NavigationTab,
  { title: string; subtitle: string }
> = {
  overview: {
    title: 'Visão Geral — Custo Climático e Financeiro da Quebra (FLV)',
    subtitle:
      'Soma do carbono do alimento desperdiçado (produção + metano em aterro), frete morto (ida e volta) e prejuízo financeiro nas docas.',
  },
  audit: {
    title: 'Auditoria & Cadeia Fiscal de Devoluções (NFref)',
    subtitle:
      'Quadro interativo de documentos vinculados (NFe 55 Saída ← NFe 55 Devoluções + CTe 57 → Auditoria) e matriz completa de integridade fiscal.',
  },
  ingestion: {
    title: 'Importar XMLs (Cruzamento Venda ↔ Devolução)',
    subtitle:
      'Une automaticamente a NF-e de Saída (finNFe=1) com a NF-e de Devolução (finNFe=4 via <refNFe>) e usa IA para ler o motivo da quebra em <infCpl>.',
  },
  map: {
    title: 'Mapa de Devoluções (% Dev) e Raio de Escoamento (15 km)',
    subtitle:
      'Visualize os clientes com maior índice de recusa na doca e os compradores secundários num raio de 15 km para evitar o retorno ao CD.',
  },
  simulator: {
    title: 'Motor em Dois Tempos: Prevenção + Escoamento em Rota',
    subtitle:
      'Tempo 1: bloqueie padrões crônicos antes da saída do caminhão. Tempo 2: redirecione cargas recusadas na doca para destinos a até 15 km.',
  },
  reports: {
    title: 'Laudos com Trilha de Auditoria (<EvidenceNumber>) & Documentos Pré-Preenchidos',
    subtitle:
      'Gere o Laudo Oficial em PDF com QR Code + Hash SHA-256 (crypto.subtle), Termo de Doação, MTR/CDF de Compostagem e Planilha XLSX.',
  },
  parameters: {
    title: 'Parâmetros Científicos, Fatores de Emissão NCM e Pesos de Score',
    subtitle:
      'Edite fatores de produção, diesel refrigerado, metano, GWP, vida útil base (Q10=2) e pesos das regras R01–R12 com recálculo instantâneo.',
  },
};

const AI_SHORT_LABEL: Record<RefusedLoadIncident['aiClassification'], string> = {
  DOCK_DELAY: 'Atraso na doca',
  COLD_CHAIN_BREAK: 'Quebra térmica',
  PHYSICAL_DAMAGE: 'Avaria física',
  COMMERCIAL_ERROR: 'Divergência pedido',
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavigationTab>('overview');
  const [hasUploadedExtraBatch, setHasUploadedExtraBatch] = useState(false);
  const [activeScenarioIds, setActiveScenarioIds] = useState<string[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [supplierTableFilterId, setSupplierTableFilterId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Incremental Pivot State: Refused Load Incidents & Modals
  const [incidents, setIncidents] = useState<RefusedLoadIncident[]>(
    INITIAL_REFUSED_LOAD_INCIDENTS
  );
  const [triageModalIncident, setTriageModalIncident] =
    useState<RefusedLoadIncident | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [paramRevision, setParamRevision] = useState(0);
  const [backendKpis, setBackendKpis] =
    useState<Partial<KpiSummaryData> | null>(null);
  const [apiMode, setApiMode] = useState<ApiSourceMode>('AUTO_DOTNET');
  const [dotNetConnected, setDotNetConnected] = useState(false);

  React.useEffect(() => {
    carbonEventBus.connectSseStream();
    void obterDashboardKpis().then((res) => {
      setBackendKpis(res);
      setDotNetConnected(getApiStatus().connectedToDotNet);
    });
  }, [paramRevision, hasUploadedExtraBatch]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const activeScenarios = useMemo(
    () => WHAT_IF_SCENARIOS.filter((s) => activeScenarioIds.includes(s.id)),
    [activeScenarioIds]
  );

  const currentSuppliers: SupplierNode[] = useMemo(() => {
    return INITIAL_SUPPLIERS.map((sup) => {
      const replacementScenario = activeScenarios.find(
        (sc) => sc.fornecedorAtualId === sup.id
      );
      if (replacementScenario) {
        return replacementScenario.fornecedorNovo;
      }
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
  }, [activeScenarios, hasUploadedExtraBatch]);

  const currentAuditRecords = useMemo(() => {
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
  }, [hasUploadedExtraBatch, activeScenarios]);

  const sanitizedRecordsOnly = useMemo(
    () => currentAuditRecords.filter((r) => r.statusPeso === 'IA (<infCpl>)'),
    [currentAuditRecords]
  );

  // Dynamic Triple-Impact KPI calculation (includes Manual Incidents + Triage Resolutions + Scenarios + Editable Parameters)
  const kpiSummary: KpiSummaryData = useMemo(() => {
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

    const manualIncidents = incidents.filter((i) => i.source === 'MANUAL_DOCK');
    const mitigatedIncidents = incidents.filter(
      (i) => i.status === 'MITIGATED' && i.resolution
    );

    const extraManualFoodAterroTon = manualIncidents.reduce(
      (acc, i) =>
        acc +
        (i.emissions.productionCo2eKg + i.emissions.landfillMethaneCo2eKg) / 1000,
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
      (94.0 * fatorProdRatio + 44.5 * fatorMethaneRatio) +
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
      currentSuppliers.reduce((acc, s) => acc + s.taxaDevolucaoPct, 0) /
      currentSuppliers.length;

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
      emissaoIncorridaEvitavelTon:
        backendKpis?.emissaoIncorridaEvitavelTon ??
        Number((freteLiquido + alimentoLiquido * 0.32).toFixed(1)),
      emissaoEmbutidaDesperdicadaTon:
        backendKpis?.emissaoEmbutidaDesperdicadaTon ??
        Number((alimentoLiquido * 0.68).toFixed(1)),
      valorDevolvidoSemLastroBrl:
        backendKpis?.valorDevolvidoSemLastroBrl ?? 341280.5,
      devolucoesSemLastroCount: backendKpis?.devolucoesSemLastroCount ?? 26,
    };
  }, [hasUploadedExtraBatch, activeScenarios, currentSuppliers, incidents, paramRevision, backendKpis]);

  const handleResolveIncident = (resolution: TriageResolution) => {
    setIncidents((prev) =>
      prev.map((inc) =>
        inc.id === resolution.incidentId
          ? { ...inc, status: 'MITIGATED', resolution }
          : inc
      )
    );
    showToast(
      `Destino confirmado: +${formatCurrency(resolution.savedBrl)} recuperados e ${(resolution.savedCo2eKg / 1000).toFixed(2)} tCO2e evitadas.`
    );
  };

  const handleAddManualIncident = (newIncident: RefusedLoadIncident) => {
    setIncidents((prev) => [newIncident, ...prev]);
    showToast(
      `Recusa registrada (${newIncident.productName} • ${newIncident.refusedWeightKg} kg). Pronta para triagem!`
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
    setHasUploadedExtraBatch(true);
    showToast(`Lote ${fileName} cruzado via <refNFe> com sucesso.`);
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
    showToast(`Planilha baixada: ${fileName}`);
  };

  const handleExportPDF = () => {
    const fileName = exportOfficialReportPDF(
      currentAuditRecords,
      currentSuppliers,
      kpiSummary,
      activeScenarios
    );
    showToast(`Laudo PDF baixado: ${fileName}`);
  };

  const currentMeta = TAB_META[activeTab];
  const mitigatedCount = incidents.filter((i) => i.status === 'MITIGATED').length;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50/70 text-slate-900">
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
      />

      {/* Right Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Minimalist Top Header */}
        <header className="sticky top-0 z-[500] h-16 border-b border-slate-200/70 bg-white px-6 sm:px-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-xs text-slate-500 truncate">
            <span className="font-medium text-slate-800">
              {HEADQUARTERS_PLANT.razaoSocial}
            </span>
            <span className="hidden sm:inline text-slate-300">•</span>
            <span className="hidden sm:inline">{HEADQUARTERS_PLANT.nome}</span>
            <button
              type="button"
              onClick={() => {
                const nextMode: ApiSourceMode =
                  apiMode === 'AUTO_DOTNET' ? 'FORCE_MOCK' : 'AUTO_DOTNET';
                setApiMode(nextMode);
                setApiSourceMode(nextMode);
                setParamRevision((r) => r + 1);
                showToast(
                  nextMode === 'AUTO_DOTNET'
                    ? 'Modo API .NET ativado (http://localhost:5250/api/v1)'
                    : 'Modo Dados Sintéticos (Mock Local) ativado'
                );
              }}
              title="Clique para alternar entre a API C# (localhost:5250) e os Dados Sintéticos locais"
              className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  dotNetConnected && apiMode === 'AUTO_DOTNET'
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              {dotNetConnected && apiMode === 'AUTO_DOTNET'
                ? 'API .NET Online (5250)'
                : apiMode === 'FORCE_MOCK'
                ? 'Dados sintéticos (Forçado)'
                : 'Dados sintéticos (API 5250 offline)'}
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setManualModalOpen(true)}
            >
              <PlusCircle className="h-3.5 w-3.5 text-emerald-700" />
              + Simular / Registrar Recusa
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportXLSX}
              className="hidden md:inline-flex"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              Exportar Planilha (.XLSX)
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleExportPDF}
              className="hidden sm:inline-flex"
            >
              <FileText className="h-3.5 w-3.5" />
              Exportar Laudo (.PDF)
            </Button>
          </div>
        </header>

        {/* Subtle Toast Notification */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="fixed top-20 right-6 z-[900] rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-md flex items-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Workspace */}
        <main className="flex-1 p-6 sm:p-10 max-w-[1380px] w-full mx-auto space-y-6">
          {/* Simple Page Header */}
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              {currentMeta.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {currentMeta.subtitle}
            </p>
          </div>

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
                  <KpiSummary
                    kpis={kpiSummary}
                    activeSimulationsCount={activeScenarios.length + mitigatedCount}
                    onOpenIntegrityAudit={() => setActiveTab('audit')}
                  />
                  <CriticalIncidentsQueue
                    incidents={incidents}
                    onOpenTriage={(inc) => setTriageModalIncident(inc)}
                    onOpenManualModal={() => setManualModalOpen(true)}
                  />
                  <AnalyticsCharts
                    suppliers={currentSuppliers}
                    monthlyData={MONTHLY_TREND_DATA}
                    economiaProjetadaTon={kpiSummary.economiaProjetadaTon}
                  />
                </>
              )}

              {/* 2. IMPORTAR XML (NF-e Venda <-> Devolução) */}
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

              {/* 3. MAPA DE QUEBRAS & RAIO 15 KM */}
              {activeTab === 'map' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                  <div className="xl:col-span-8 min-h-[520px] flex flex-col">
                    <CarbonMap
                      suppliers={currentSuppliers}
                      selectedSupplierId={selectedSupplierId}
                      onSelectSupplier={(sup) =>
                        setSelectedSupplierId(sup ? sup.id : null)
                      }
                      onFilterAuditBySupplier={handleFilterAuditBySupplier}
                      onOpenSimulator={() => setActiveTab('simulator')}
                    />
                  </div>

                  <div className="xl:col-span-4 flex flex-col">
                    <Card className="p-5 border-slate-200/70 shadow-none bg-white flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Fila de Rotas / Cargas Críticas (% Dev)
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 mb-4">
                          Clique em uma loja para ver o raio de 15 km ou acione a triagem imediata da carga recusada
                        </p>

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
                                    ? 'border-emerald-600 bg-emerald-50/40'
                                    : 'border-slate-200/70 bg-white hover:bg-slate-50/80'
                                }`}
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-semibold text-slate-900">
                                    {sup.cidade} ({sup.taxaDevolucaoPct}% Dev)
                                  </span>
                                  <span className="font-mono font-semibold text-crimson-600">
                                    {formatCurrency(sup.custoFreteTrimestralBRL)}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  Cód. Cliente: {sup.codigoCliente} • {sup.insumo}
                                </div>

                                {matchingIncident && (
                                  <div className="rounded-md bg-slate-50 border border-slate-200/70 p-2 space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <Badge
                                        variant={
                                          matchingIncident.status === 'MITIGATED'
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
                                        • {matchingIncident.suggestedUsabilityPercent}%
                                        aproveitável
                                      </Badge>
                                      <span className="font-mono text-[10px] text-slate-400">
                                        &lt;infCpl&gt;
                                      </span>
                                    </div>
                                    <p className="font-mono text-[10px] text-slate-600 line-clamp-2 leading-relaxed">
                                      "{matchingIncident.infCplRaw}"
                                    </p>
                                    <div className="pt-1 flex items-center justify-between">
                                      <span className="text-[10px] text-emerald-700 font-medium truncate">
                                        ↳ Raio 15km: {sup.hubEscoamento15km.nome}
                                      </span>
                                      <Button
                                        variant={
                                          matchingIncident.status === 'MITIGATED'
                                            ? 'outline'
                                            : 'primary'
                                        }
                                        size="sm"
                                        className="h-7 px-2.5 text-[11px]"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setTriageModalIncident(matchingIncident);
                                        }}
                                      >
                                        {matchingIncident.status === 'MITIGATED'
                                          ? 'Ver Triagem'
                                          : 'Resolver Destino'}
                                        <ArrowRight className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </Card>
                  </div>
                </div>
              )}

              {/* 4. MOTOR EM DOIS TEMPOS (PREVENÇÃO & ROTA 15 KM) */}
              {activeTab === 'simulator' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                    <div className="xl:col-span-6">
                      <SupplierSimulator
                        scenarios={WHAT_IF_SCENARIOS}
                        activeScenarioIds={activeScenarioIds}
                        onToggleScenario={handleToggleScenario}
                        onResetScenarios={() => {
                          setActiveScenarioIds([]);
                          setSelectedSupplierId(null);
                        }}
                      />
                    </div>

                    <div className="xl:col-span-6 flex flex-col">
                      <CarbonMap
                        suppliers={currentSuppliers}
                        selectedSupplierId={selectedSupplierId}
                        onSelectSupplier={(sup) =>
                          setSelectedSupplierId(sup ? sup.id : null)
                        }
                        onFilterAuditBySupplier={handleFilterAuditBySupplier}
                        onOpenSimulator={() => {
                          if (!activeScenarioIds.includes('scen-steel-campinas')) {
                            handleToggleScenario('scen-steel-campinas');
                          }
                        }}
                      />
                    </div>
                  </div>

                  <CriticalIncidentsQueue
                    incidents={incidents}
                    onOpenTriage={(inc) => setTriageModalIncident(inc)}
                    onOpenManualModal={() => setManualModalOpen(true)}
                  />
                </div>
              )}

              {/* 5. AUDITORIA & CADEIA FISCAL CENTRALIZADA */}
              {activeTab === 'audit' && (
                <FiscalLineageView
                  supplierFilterId={supplierTableFilterId}
                  onClearSupplierFilter={() => setSupplierTableFilterId(null)}
                />
              )}

              {/* 6. EXPORTAR RELATÓRIOS & TRILHA DE AUDITORIA */}
              {activeTab === 'reports' && (
                <ReportsView
                  kpis={kpiSummary}
                  suppliers={currentSuppliers}
                  records={currentAuditRecords}
                  activeScenarios={activeScenarios}
                  onExportXLSX={handleExportXLSX}
                  onExportPDF={handleExportPDF}
                />
              )}

              {/* 7. PARÂMETROS E FATORES CIENTÍFICOS */}
              {activeTab === 'parameters' && (
                <ParametersView
                  onParametersChanged={() => {
                    setParamRevision((r) => r + 1);
                    showToast('Parâmetros atualizados! KPIs e scores recalculados.');
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Modal 1: Triagem e Destino da Devolução */}
      <TriageModal
        incident={triageModalIncident}
        open={Boolean(triageModalIncident)}
        onOpenChange={(open) => !open && setTriageModalIncident(null)}
        onConfirmResolution={handleResolveIncident}
      />

      {/* Modal 2: Registro Rápido / Simulador de Recusa na Doca */}
      <ManualIncidentModal
        open={manualModalOpen}
        onOpenChange={setManualModalOpen}
        clients={currentSuppliers}
        onAddIncident={handleAddManualIncident}
      />

      {/* Modo Demo Flutuante (Simular Recusa + Celular do Motorista + Injetar Devolução Suspeita) */}
      <DemoControlBar
        onSimulatedRecusa={(detail, incident) => {
          setIncidents((prev) => [incident, ...prev]);
          setSelectedSupplierId('cli-campinas-01');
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
      />
    </div>
  );
}

export default App;
