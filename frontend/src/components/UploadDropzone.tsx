import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud,
  FileArchive,
  RefreshCw,
  Loader2,
  AlertTriangle,
  X,
  Search,
  Copy,
  Check,
  Eye,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  Calendar,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  StatePanel,
} from '@/components/ui/primitives';
import {
  BotanicalCornerLeaves,
  CartoonIllustrationFrame,
} from '@/components/ui/NatureArtwork';
import { TELEMETRY_SAMPLE_FILES } from '@/data/mockCarbonData';
import { FiscalAuditRecord } from '@/types/carbon';
import {
  carbonEventBus,
  formatApiErrorMessage,
  getApiSourceMode,
  ImportedDocumentDetail,
  ImportedDocumentRow,
  listarDocumentosImportados,
  obterDetalheDocumentoImportado,
  TipoDocumentoImportado,
  uploadZipIngestao,
  UploadProgressStage,
  UploadZipResponse,
} from '@/api/carbonApi';
import { mascararChaveNfe } from '@/lib/chaveNfe';
import { formatCurrency, formatNumber } from '@/lib/utils';

interface UploadDropzoneProps {
  onBatchComplete: (fileName: string) => void;
  hasUploadedExtraBatch: boolean;
  onResetBatch: () => void;
  sanitizedCount: number;
  sanitizedRecords?: FiscalAuditRecord[];
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const TIPO_META: Record<
  TipoDocumentoImportado,
  { label: string; variant: 'emerald' | 'amber' | 'slate' }
> = {
  NFE_SAIDA: { label: 'NF-e Saída', variant: 'emerald' },
  NFE_DEVOLUCAO: { label: 'NF-e Devolução', variant: 'amber' },
  CTE_57: { label: 'CT-e 57', variant: 'slate' },
};

export const UploadDropzone: React.FC<UploadDropzoneProps> = ({
  onBatchComplete,
  hasUploadedExtraBatch,
  onResetBatch,
}) => {
  // ===== Upload State =====
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalNotes] = useState(500);
  const [currentXmlFile, setCurrentXmlFile] = useState(
    TELEMETRY_SAMPLE_FILES[0]
  );
  const [liveKgCo2, setLiveKgCo2] = useState(0);
  const [apiUploadResult, setApiUploadResult] =
    useState<UploadZipResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadStage, setUploadStage] =
    useState<UploadProgressStage>('uploading');
  const [activeFileName, setActiveFileName] = useState<string>('');
  const [pendingUpload, setPendingUpload] = useState<{
    file: File | null;
    fileName: string;
    fileSizeBytes?: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isApiMode = getApiSourceMode() === 'API';

  // ===== Imported Documents Table State =====
  const [docs, setDocs] = useState<ImportedDocumentRow[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalsByType, setTotalsByType] = useState({
    saidas: 0,
    devolucoes: 0,
    ctes: 0,
  });

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [tipoFilter, setTipoFilter] = useState<'ALL' | TipoDocumentoImportado>(
    'ALL'
  );
  const [blocoFilter, setBlocoFilter] = useState<string | null>(null);
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // ===== XML Detail Modal State =====
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedDetail, setSelectedDetail] =
    useState<ImportedDocumentDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Debounce da busca para não sobrecarregar a API ao digitar/colar
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    setDocsError(null);
    try {
      const res = await listarDocumentosImportados({
        busca: debouncedSearch || undefined,
        tipo: tipoFilter,
        blocoId: blocoFilter,
        dataInicio: dataInicio || undefined,
        dataFim: dataFim || undefined,
        page,
        pageSize: 15,
      });
      setDocs(res.items);
      setTotalCount(res.totalCount);
      setTotalPages(res.totalPages);
      setTotalsByType({
        saidas: res.totalSaidas,
        devolucoes: res.totalDevolucoes,
        ctes: res.totalCtes,
      });
    } catch (err) {
      setDocsError(formatApiErrorMessage(err));
      setDocs([]);
    } finally {
      setLoadingDocs(false);
    }
  }, [debouncedSearch, tipoFilter, blocoFilter, dataInicio, dataFim, page]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments, reloadNonce]);

  useEffect(() => {
    const refresh = () => setReloadNonce((n) => n + 1);
    carbonEventBus.addEventListener('DATA_SOURCE_CHANGED', refresh);
    carbonEventBus.addEventListener('DATA_MUTATED', refresh);
    return () => {
      carbonEventBus.removeEventListener('DATA_SOURCE_CHANGED', refresh);
      carbonEventBus.removeEventListener('DATA_MUTATED', refresh);
    };
  }, []);

  const handleOpenDetail = async (doc: ImportedDocumentRow) => {
    setDetailOpen(true);
    setLoadingDetail(true);
    setDetailError(null);
    setSelectedDetail(null);
    try {
      const detail = await obterDetalheDocumentoImportado(doc.id);
      if (detail) {
        setSelectedDetail(detail);
      } else {
        setDetailError('Documento não localizado no banco de dados.');
      }
    } catch (err) {
      setDetailError(formatApiErrorMessage(err));
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCopy = (text: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    void navigator.clipboard.writeText(text);
    setCopiedKey(text);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  // ===== Upload Handlers =====
  const handleRealZipUpload = async (file: File) => {
    if (isProcessing) return;
    setUploadError(null);
    setApiUploadResult(null);
    setActiveFileName(file.name);
    setProgress(5);
    setUploadStage('uploading');
    setIsProcessing(true);

    try {
      const result = await uploadZipIngestao(file, undefined, (pct, stage) => {
        setProgress(pct);
        setUploadStage(stage);
      });
      setProgress(100);
      setApiUploadResult(result);
      onBatchComplete(file.name);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setUploadError(formatApiErrorMessage(err));
    } finally {
      setIsProcessing(false);
    }
  };

  const startTelemetrySimulation = (fileName: string) => {
    if (isProcessing) return;
    setUploadError(null);
    setActiveFileName(fileName);
    setIsProcessing(true);
    setProgress(0);
    setProcessedCount(0);
    setLiveKgCo2(0);

    const totalSteps = 40;
    const targetKgCo2 = 3748.9;
    let currentStep = 0;

    const interval = setInterval(() => {
      currentStep += 1;
      const ratio = Math.min(currentStep / totalSteps, 1);
      const eased = 1 - Math.pow(1 - ratio, 1.8);

      setProgress(Math.round(eased * 100));
      setProcessedCount(Math.min(Math.round(eased * totalNotes), totalNotes));
      setLiveKgCo2(eased * targetKgCo2);
      setCurrentXmlFile(
        TELEMETRY_SAMPLE_FILES[currentStep % TELEMETRY_SAMPLE_FILES.length]
      );

      if (currentStep >= totalSteps) {
        clearInterval(interval);
        setTimeout(() => {
          setIsProcessing(false);
          onBatchComplete(fileName);
          setReloadNonce((n) => n + 1);
        }, 350);
      }
    }, 65);
  };

  const queueForConfirmation = (file?: File | null, mockName?: string) => {
    if (isProcessing) return;
    setUploadError(null);
    setApiUploadResult(null);

    if (file) {
      if (isApiMode && !file.name.toLowerCase().endsWith('.zip')) {
        setUploadError(
          'No modo API Real, o endpoint POST /api/v1/ingestao/upload-zip aceita arquivos .ZIP contendo XMLs fiscais (NF-e 55 / CT-e 57).'
        );
        return;
      }
      setPendingUpload({
        file,
        fileName: file.name,
        fileSizeBytes: file.size,
      });
    } else if (mockName) {
      setPendingUpload({
        file: null,
        fileName: mockName,
      });
    }
  };

  const handleConfirmUpload = () => {
    if (!pendingUpload || isProcessing) return;
    const target = pendingUpload;
    setPendingUpload(null);

    if (isApiMode && target.file) {
      void handleRealZipUpload(target.file);
    } else {
      startTelemetrySimulation(target.fileName);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      queueForConfirmation(file);
    } else if (!isApiMode) {
      queueForConfirmation(null, 'Lote_NFe_Saida_Devolucao_FLV_Q1.zip');
    }
  };

  const hasActiveFilters = Boolean(
    searchInput || tipoFilter !== 'ALL' || blocoFilter || dataInicio || dataFim
  );

  const totalAllDocs =
    totalsByType.saidas + totalsByType.devolucoes + totalsByType.ctes;

  return (
    <div className="space-y-6">
      {/* 1. Área de Upload de Lote XML/ZIP */}
      <Card className="relative overflow-hidden p-6 sm:p-8 subtle-dot-grid">
        <BotanicalCornerLeaves className="absolute -top-2 -right-2 w-32 h-32" />
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          <div className="lg:col-span-5 hidden lg:block">
            <CartoonIllustrationFrame
              src="/illustrations/step-xml-audit.jpg"
              alt="Ilustração cartoon de notas fiscais se transformando em folhas verdes e escudo de auditoria"
              aspectClass="aspect-[4/3]"
              badgeText="Notas fiscais → Impacto positivo"
            />
          </div>
        <div className="lg:col-span-7 text-center space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge variant="sage" className="py-1 px-3">
              <FileText className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
              {totalAllDocs} XML(s) importado(s) no sistema
            </Badge>
            <Badge variant="slate" className="font-mono text-[10px]">
              {isApiMode ? 'POST /api/v1/ingestao/upload-zip' : 'Simulação Mock'}
            </Badge>
          </div>

          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Importar Lote de Notas Fiscais (XML)
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Cruza automaticamente suas <strong>Notas de Venda</strong> com{' '}
            <strong>Notas de Devolução</strong> e{' '}
            <strong>Fretes de Retorno (CT-e)</strong> para encontrar
            divergências e perdas.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept={isApiMode ? '.zip' : '.xml,.zip'}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              queueForConfirmation(f);
              e.target.value = '';
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`mt-4 cursor-pointer rounded-2xl border border-dashed p-8 transition-all duration-200 group ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/35 ring-4 ring-emerald-500/10 scale-[1.01]'
                : 'border-slate-300/90 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-emerald-500/70 hover:bg-slate-50 dark:hover:bg-slate-800/60'
            }`}
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-slate-900 shadow-subtle transition-transform duration-200 group-hover:-translate-y-0.5">
              <UploadCloud className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {isApiMode
                ? 'Clique ou solte um arquivo .ZIP com XMLs fiscais'
                : 'Clique ou solte arquivos XML / ZIP aqui'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              NF-e Mod. 55 (Saída e Devolução) e CT-e Mod. 57
            </p>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
            {isApiMode ? (
              <Button
                variant="primary"
                size="md"
                isLoading={isProcessing}
                onClick={() => fileInputRef.current?.click()}
              >
                {!isProcessing && <FileArchive className="h-4 w-4 text-emerald-400 dark:text-white" />}
                {isProcessing
                  ? 'Enviando .ZIP para API...'
                  : 'Selecionar .ZIP para API'}
              </Button>
            ) : (
              <>
                <Button
                  variant="primary"
                  size="md"
                  isLoading={isProcessing}
                  onClick={() =>
                    queueForConfirmation(
                      null,
                      'Lote_NFe_Saida_Devolucao_FLV_Q1.zip'
                    )
                  }
                >
                  {!isProcessing && <FileArchive className="h-4 w-4 text-emerald-400 dark:text-white" />}
                  {isProcessing
                    ? 'Cruzando Notas...'
                    : 'Testar Lote de Devoluções (.ZIP)'}
                </Button>

                {hasUploadedExtraBatch && !isProcessing && (
                  <Button variant="outline" size="md" onClick={onResetBatch}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Voltar ao Lote Inicial
                  </Button>
                )}
              </>
            )}
          </div>

          {/* Confirmação obrigatória antes de enviar o lote */}
          <AnimatePresence>
            {pendingUpload && !isProcessing && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="text-left rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Confirmar envio do lote de XMLs?
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 break-all">
                        Arquivo:{' '}
                        <strong className="font-mono text-slate-900 dark:text-slate-100">
                          {pendingUpload.fileName}
                        </strong>
                        {pendingUpload.fileSizeBytes !== undefined && (
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {' '}
                            ({formatFileSize(pendingUpload.fileSizeBytes)})
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {isApiMode
                          ? 'Os XMLs contidos no .ZIP serão enviados para a API, salvos no banco e auditados automaticamente.'
                          : 'Modo Mock: os dados simulados do lote serão carregados na interface local.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingUpload(null)}
                    aria-label="Cancelar seleção"
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPendingUpload(null)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleConfirmUpload}
                  >
                    <FileArchive className="h-3.5 w-3.5" />
                    Confirmar e Enviar
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {uploadError && (
            <StatePanel
              variant="error"
              compact
              title="Falha no envio do lote"
              description={uploadError}
              className="text-left"
            />
          )}

          {apiUploadResult && (
            <StatePanel
              variant="success"
              compact
              title={`Lote enfileirado: ${apiUploadResult.totalEnfileirados} XML(s) (${apiUploadResult.ignorados} ignorado(s))`}
              description={`Lote ID: ${apiUploadResult.loteId} • ${apiUploadResult.mensagem}`}
              className="text-left"
            />
          )}
        </div>
        </div>

        {/* Barra de Progresso (API Real e Mock) */}
        <AnimatePresence>
          {isProcessing && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-6 max-w-2xl mx-auto overflow-hidden"
            >
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2.5">
                {isApiMode ? (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                        {uploadStage === 'uploading'
                          ? 'Enviando arquivo .ZIP para a API...'
                          : 'Extraindo e enfileirando XMLs no servidor...'}
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {progress}%
                      </span>
                    </div>

                    <div
                      role="progressbar"
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                    >
                      <div
                        className="h-full bg-emerald-600 transition-all duration-200"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span className="truncate">{activeFileName}</span>
                      <span>
                        {uploadStage === 'uploading'
                          ? 'Transferência'
                          : 'Processamento'}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Cruzando nota <strong>{processedCount}</strong> de{' '}
                        <strong>{totalNotes}</strong> via &lt;refNFe&gt;...
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        +{formatNumber(liveKgCo2, 1)} kg CO2e
                      </span>
                    </div>

                    <div
                      role="progressbar"
                      aria-valuenow={progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                    >
                      <div
                        className="h-full bg-emerald-600 transition-all duration-75"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span className="truncate">{currentXmlFile}</span>
                      <span>{progress}%</span>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      {/* 2. Tabela Paginada de Documentos Fiscais Importados */}
      <Card className="overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Documentos Fiscais Importados
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Consulte todas as NF-es e CT-es carregados, cole a chave de
                acesso de 44 dígitos para localizar rapidamente ou filtre por
                bloco de importação.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['ALL', `Todos (${totalAllDocs})`],
                  ['NFE_SAIDA', `Saídas (${totalsByType.saidas})`],
                  ['NFE_DEVOLUCAO', `Devoluções (${totalsByType.devolucoes})`],
                  ['CTE_57', `CT-e 57 (${totalsByType.ctes})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTipoFilter(key);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    tipoFilter === key
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setReloadNonce((n) => n + 1)}
                title="Atualizar listagem"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingDocs ? 'animate-spin' : ''}`}
                />
              </Button>
            </div>
          </div>

          {/* Barra de Busca (Chave 44 dígitos, Nº, Emitente, Destinatário, Bloco) + Datas */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[260px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Colar chave de acesso (44 dígitos), nº da nota, emitente, destinatário ou ID do bloco..."
                aria-label="Buscar documento fiscal importado"
                className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <input
                type="date"
                value={dataInicio}
                onChange={(e) => {
                  setDataInicio(e.target.value);
                  setPage(1);
                }}
                aria-label="Data inicial"
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-xs text-slate-700 dark:text-slate-200"
              />
              <span className="text-slate-400">–</span>
              <input
                type="date"
                value={dataFim}
                onChange={(e) => {
                  setDataFim(e.target.value);
                  setPage(1);
                }}
                aria-label="Data final"
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-xs text-slate-700 dark:text-slate-200"
              />
            </div>

            {blocoFilter && (
              <Badge
                variant="emerald"
                className="py-1 px-2.5 cursor-pointer font-mono"
                onClick={() => {
                  setBlocoFilter(null);
                  setPage(1);
                }}
              >
                <Layers className="h-3 w-3 mr-1" />
                Bloco {blocoFilter.slice(0, 8)}
                <X className="h-3 w-3 ml-1" />
              </Badge>
            )}

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setTipoFilter('ALL');
                  setBlocoFilter(null);
                  setDataInicio('');
                  setDataFim('');
                  setPage(1);
                }}
              >
                Limpar filtros
              </Button>
            )}
          </div>
        </div>

        {docsError && (
          <div className="p-4">
            <StatePanel
              variant="error"
              compact
              title="Falha ao carregar documentos importados"
              description={docsError}
            />
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Tipo / Nº</th>
                <th className="py-3 px-3">Emitente → Destinatário</th>
                <th className="py-3 px-3">Chave de Acesso</th>
                <th className="py-3 px-3">Bloco de Importação</th>
                <th className="py-3 px-3">Emissão / Importado em</th>
                <th className="py-3 px-3 text-right">Valor / Itens</th>
                <th className="py-3 px-4 text-right">XML</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loadingDocs ? (
                <tr>
                  <td colSpan={7} className="p-6">
                    <StatePanel
                      variant="loading"
                      title="Carregando documentos fiscais..."
                    />
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6">
                    <StatePanel
                      variant="empty"
                      title="Nenhum documento encontrado"
                      description="Ajuste a busca/filtros ou importe um lote .ZIP acima."
                    />
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const meta = TIPO_META[doc.tipoDocumento];
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => void handleOpenDetail(doc)}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge variant={meta.variant} className="text-[10px]">
                          {meta.label}
                        </Badge>
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-1">
                          #{doc.numero}
                        </div>
                      </td>

                      <td className="py-3 px-3 max-w-[260px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {doc.emitenteNome}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          → {doc.destinatarioNome} ({doc.municipioUf})
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                          <span>{mascararChaveNfe(doc.accessKey)}</span>
                          <button
                            type="button"
                            onClick={(e) => handleCopy(doc.accessKey, e)}
                            className="text-slate-400 hover:text-emerald-600 cursor-pointer"
                            title="Copiar chave de 44 dígitos"
                          >
                            {copiedKey === doc.accessKey ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {doc.idGuidBlockAudit ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setBlocoFilter(doc.idGuidBlockAudit);
                              setPage(1);
                            }}
                            title={`Filtrar todas as notas do bloco ${doc.idGuidBlockAudit}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-emerald-500 font-mono text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Layers className="h-3 w-3 text-emerald-600" />
                            {doc.idGuidBlockAudit.slice(0, 8)}
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px]">
                            Sem bloco
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">
                        <div className="text-slate-800 dark:text-slate-200">
                          {formatDateTimeShort(doc.dhEmi)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Imp: {formatDateTimeShort(doc.createdAt)}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatCurrency(doc.valorTotalBrl)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {doc.tipoDocumento === 'CTE_57'
                            ? `${doc.quantidadeItens} NF-e(s)`
                            : `${doc.quantidadeItens} item(ns)`}
                        </div>
                      </td>

                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleOpenDetail(doc)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ver XML
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Exibindo {docs.length} de {totalCount} documento(s)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loadingDocs}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </Button>
            <span className="font-mono px-2 text-slate-700 dark:text-slate-300">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loadingDocs}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Próxima
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Modal de Detalhes do XML */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-3xl">
          {loadingDetail ? (
            <StatePanel
              variant="loading"
              title="Carregando detalhes do XML..."
            />
          ) : detailError ? (
            <StatePanel
              variant="error"
              title="Erro ao carregar documento"
              description={detailError}
            />
          ) : selectedDetail ? (
            <div className="space-y-4 min-w-0 pr-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      TIPO_META[selectedDetail.summary.tipoDocumento].variant
                    }
                  >
                    {TIPO_META[selectedDetail.summary.tipoDocumento].label} •
                    Mod. {selectedDetail.summary.documentModel}
                  </Badge>
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                    Nº {selectedDetail.summary.numero}
                  </span>
                  {selectedDetail.summary.idGuidBlockAudit && (
                    <Badge variant="slate" className="font-mono text-[10px]">
                      Bloco {selectedDetail.summary.idGuidBlockAudit}
                    </Badge>
                  )}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(selectedDetail.xmlPreview)}
                >
                  {copiedKey === selectedDetail.xmlPreview ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar XML
                    </>
                  )}
                </Button>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
                    <strong>Chave:</strong> {selectedDetail.summary.accessKey}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Emitente
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {selectedDetail.summary.emitenteNome}
                    </span>
                    <span className="block font-mono text-[10px] text-slate-400">
                      CNPJ/CPF: {selectedDetail.summary.emitenteCnpj || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Destinatário
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {selectedDetail.summary.destinatarioNome}
                    </span>
                    <span className="block font-mono text-[10px] text-slate-400">
                      {selectedDetail.summary.municipioUf}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700 font-mono text-[11px]">
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      Emissão
                    </span>
                    {formatDateTimeShort(selectedDetail.summary.dhEmi)}
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      Importado em
                    </span>
                    {formatDateTimeShort(selectedDetail.summary.createdAt)}
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      Valor Total
                    </span>
                    <strong>
                      {formatCurrency(selectedDetail.summary.valorTotalBrl)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">
                      Peso
                    </span>
                    {formatNumber(selectedDetail.summary.pesoTotalKg, 2)} kg
                  </div>
                </div>
                {selectedDetail.summary.chavesReferenciadas.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 font-mono text-[11px] text-emerald-700 dark:text-emerald-400 break-all">
                    <strong>Chaves Referenciadas:</strong>{' '}
                    {selectedDetail.summary.chavesReferenciadas.join(', ')}
                  </div>
                )}
                {selectedDetail.summary.infCpl && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 font-mono text-[11px] text-slate-600 dark:text-slate-300 break-words">
                    <strong>&lt;infCpl&gt;:</strong>{' '}
                    {selectedDetail.summary.infCpl}
                  </div>
                )}
              </div>

              {selectedDetail.itens.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Itens do Documento ({selectedDetail.itens.length})
                  </div>
                  <div className="overflow-x-auto max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2 px-2.5">#</th>
                          <th className="py-2 px-2.5">Produto</th>
                          <th className="py-2 px-2.5">NCM / CFOP</th>
                          <th className="py-2 px-2.5 text-right">Qtd</th>
                          <th className="py-2 px-2.5 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                        {selectedDetail.itens.map((it) => (
                          <tr key={it.id}>
                            <td className="py-1.5 px-2.5 text-slate-400">
                              {it.nItem}
                            </td>
                            <td className="py-1.5 px-2.5 font-sans text-slate-900 dark:text-slate-100">
                              {it.xProd}
                            </td>
                            <td className="py-1.5 px-2.5 text-slate-500">
                              {it.ncm} / {it.cfop}
                            </td>
                            <td className="py-1.5 px-2.5 text-right">
                              {it.qCom} {it.uCom}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-semibold">
                              {formatCurrency(it.vProd)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Visualização do XML
                </span>
                <div className="rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] text-slate-200 overflow-x-auto max-h-72 overflow-y-auto">
                  <pre className="whitespace-pre-wrap break-all leading-relaxed">
                    {selectedDetail.xmlPreview}
                  </pre>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
};
