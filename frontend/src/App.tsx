import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  FileText,
  CheckCircle2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button, Card } from '@/components/ui/primitives';
import { SidebarNav, NavigationTab } from '@/components/SidebarNav';
import { UploadDropzone } from '@/components/UploadDropzone';
import { KpiSummary } from '@/components/KpiSummary';
import { CarbonMap } from '@/components/CarbonMap';
import { SupplierSimulator } from '@/components/SupplierSimulator';
import { AnalyticsCharts } from '@/components/AnalyticsCharts';
import { AuditTable } from '@/components/AuditTable';
import { ReportsView } from '@/components/ReportsView';
import {
  HEADQUARTERS_PLANT,
  INITIAL_SUPPLIERS,
  WHAT_IF_SCENARIOS,
  INITIAL_AUDIT_RECORDS,
  UPLOADED_BATCH_RECORDS,
  MONTHLY_TREND_DATA,
} from '@/data/mockCarbonData';
import {
  exportAuditWorkbookXLSX,
  exportOfficialReportPDF,
} from '@/lib/exportReports';
import { KpiSummaryData, SupplierNode } from '@/types/carbon';
import { formatCurrency, formatNumber } from '@/lib/utils';

const TAB_META: Record<
  NavigationTab,
  { title: string; subtitle: string }
> = {
  overview: {
    title: 'Visão Geral — Custo Climático e Financeiro da Quebra (FLV)',
    subtitle:
      'Soma do carbono do alimento desperdiçado (produção + metano em aterro), frete morto (ida e volta) e prejuízo financeiro nas docas.',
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
  audit: {
    title: 'Raio-X Fiscal de Devoluções (NFref)',
    subtitle:
      'Auditoria linha a linha com Código Cliente, Código do Item, NCM (Cap. 07/08), % Dev, motivo extraído pela IA e memória de cálculo.',
  },
  reports: {
    title: 'Exportar Relatórios',
    subtitle:
      'Gere a planilha completa de quebras e % Dev (.XLSX) ou o Laudo Oficial em PDF (padrão FAO / IPCC / IFRS S2).',
  },
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavigationTab>('overview');
  const [hasUploadedExtraBatch, setHasUploadedExtraBatch] = useState(false);
  const [activeScenarioIds, setActiveScenarioIds] = useState<string[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [supplierTableFilterId, setSupplierTableFilterId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const kpiSummary: KpiSummaryData = useMemo(() => {
    const baseAlimentoAterro = 138.5 + (hasUploadedExtraBatch ? 3.7 : 0);
    const baseFreteMorto = 10.1 + (hasUploadedExtraBatch ? 0.05 : 0);

    const deltaAlimento = activeScenarios.reduce(
      (acc, s) => acc + s.impactoComprasDeltaTon,
      0
    );
    const deltaFrete = activeScenarios.reduce(
      (acc, s) => acc + s.impactoFreteDeltaTon,
      0
    );

    const alimentoLiquido = Math.max(0, baseAlimentoAterro + deltaAlimento);
    const freteLiquido = Math.max(0, baseFreteMorto + deltaFrete);
    const totalLiquido = alimentoLiquido + freteLiquido;

    const totalTkm = currentSuppliers.reduce((acc, s) => acc + s.tkmTotal, 0);
    const prejTotalBRL = currentSuppliers.reduce(
      (acc, s) => acc + s.custoFreteTrimestralBRL,
      0
    );
    const tonPerdidas = currentSuppliers.reduce(
      (acc, s) => acc + s.pesoTotalTon,
      0
    );
    const mediaDevPct =
      currentSuppliers.reduce((acc, s) => acc + s.taxaDevolucaoPct, 0) /
      currentSuppliers.length;

    const economiaProjetadaTon = activeScenarios.reduce(
      (acc, s) => acc + s.reducaoCo2eTon,
      0
    );
    const economiaFreteBRL = activeScenarios.reduce(
      (acc, s) => acc + s.economiaFreteBRL,
      0
    );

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
      totalCteCount: 194 + (hasUploadedExtraBatch ? 26 : 0),
      coberturaAuditavelPct: 100,
      itensSanitizadosIaCount: 47 + (hasUploadedExtraBatch ? 8 : 0),
      economiaProjetadaTon: Number(economiaProjetadaTon.toFixed(1)),
      economiaFreteBRL,
      prejuizoTotalBRL: prejTotalBRL,
      taxaDevolucaoMediaPct: Number(mediaDevPct.toFixed(1)),
      toneladasAlimentoPerdido: Number(tonPerdidas.toFixed(1)),
    };
  }, [hasUploadedExtraBatch, activeScenarios, currentSuppliers]);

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

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50/70 text-slate-900">
      {/* Left Sidebar Navigation */}
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        totalEmissionsTon={kpiSummary.emissoesTotaisTon}
        activeSimulationsCount={activeScenarios.length}
        savedEmissionsTon={kpiSummary.economiaProjetadaTon}
        savedMoneyBRL={kpiSummary.economiaFreteBRL}
        hasUploadedExtraBatch={hasUploadedExtraBatch}
        totalDocsCount={currentAuditRecords.length}
      />

      {/* Right Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Minimalist Top Header */}
        <header className="sticky top-0 z-[500] h-16 border-b border-slate-200/70 bg-white px-6 sm:px-10 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500 truncate">
            <span className="font-medium text-slate-800">
              {HEADQUARTERS_PLANT.razaoSocial}
            </span>
            <span className="mx-2 text-slate-300">•</span>
            <span>{HEADQUARTERS_PLANT.nome}</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportXLSX}
              className="hidden sm:inline-flex"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              Exportar Planilha (.XLSX)
            </Button>

            <Button variant="primary" size="sm" onClick={handleExportPDF}>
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
                    activeSimulationsCount={activeScenarios.length}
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
                          Clientes Varejistas (% Dev)
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 mb-4">
                          Clique em uma loja para abrir o raio de 15 km com o destino de escoamento rápido
                        </p>

                        <div className="space-y-2">
                          {currentSuppliers.map((sup) => {
                            const isSelected = selectedSupplierId === sup.id;
                            return (
                              <div
                                key={sup.id}
                                onClick={() => setSelectedSupplierId(sup.id)}
                                className={`cursor-pointer rounded-lg border p-3 transition-colors ${
                                  isSelected
                                    ? 'border-emerald-600 bg-emerald-50/50'
                                    : 'border-slate-200/70 bg-white hover:bg-slate-50'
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
                                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                  Cód. Cliente: {sup.cardCode} • {sup.insumo}
                                </div>
                                <div className="text-[11px] text-emerald-700 font-medium mt-1 truncate">
                                  ↳ Raio 15km: {sup.hubEscoamento15km.nome} ({sup.hubEscoamento15km.distanciaDaLojaKm} km)
                                </div>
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
              )}

              {/* 5. RAIO-X DE DEVOLUÇÕES (NFref) */}
              {activeTab === 'audit' && (
                <AuditTable
                  records={currentAuditRecords}
                  supplierFilterId={supplierTableFilterId}
                  onClearSupplierFilter={() => setSupplierTableFilterId(null)}
                />
              )}

              {/* 6. EXPORTAR RELATÓRIOS */}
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
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export default App;
