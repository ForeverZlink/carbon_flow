import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud,
  FileArchive,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  Loader2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Badge, Button, Card, StatePanel } from '@/components/ui/primitives';
import { TELEMETRY_SAMPLE_FILES } from '@/data/mockCarbonData';
import { FiscalAuditRecord } from '@/types/carbon';
import {
  formatApiErrorMessage,
  getApiSourceMode,
  uploadZipIngestao,
  UploadProgressStage,
  UploadZipResponse,
} from '@/api/carbonApi';
import { formatInteger, formatNumber } from '@/lib/utils';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface UploadDropzoneProps {
  onBatchComplete: (fileName: string) => void;
  hasUploadedExtraBatch: boolean;
  onResetBatch: () => void;
  sanitizedCount: number;
  sanitizedRecords?: FiscalAuditRecord[];
}

export const UploadDropzone: React.FC<UploadDropzoneProps> = ({
  onBatchComplete,
  hasUploadedExtraBatch,
  onResetBatch,
  sanitizedCount,
  sanitizedRecords = [],
}) => {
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

  return (
    <div className="space-y-6">
      <Card className="p-8">
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge variant="sage" className="py-1 px-3">
              <Sparkles className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
              {sanitizedCount} nota(s) lidas via IA (&lt;infCpl&gt;)
            </Badge>
            <Badge variant="slate" className="font-mono text-[10px]">
              {isApiMode ? 'POST /api/v1/ingestao/upload-zip' : 'Simulação Mock'}
            </Badge>
          </div>

          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Importar XMLs de Venda, Devolução e Frete
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Cruza automaticamente NF-e de Saída (<code className="font-mono">finNFe=1</code>) com Devolução (<code className="font-mono">finNFe=4</code> via <code className="font-mono">&lt;refNFe&gt;</code>) e CT-e 57.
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
            className={`mt-4 cursor-pointer rounded-xl border border-dashed p-8 transition-colors ${
              isDragging
                ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/30'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-emerald-600/70'
            }`}
          >
            <UploadCloud className="h-8 w-8 text-emerald-700 dark:text-emerald-400 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              {isApiMode
                ? 'Clique ou solte um arquivo .ZIP com XMLs fiscais'
                : 'Clique ou solte arquivos XML / ZIP aqui'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              NF-e Mod. 55 (Cap. 07/08, CFOP 1202/5202) e CT-e Mod. 57
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {isApiMode ? (
              <Button
                variant="primary"
                size="md"
                disabled={isProcessing}
                onClick={() => fileInputRef.current?.click()}
              >
                {isProcessing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileArchive className="h-4 w-4" />
                )}
                {isProcessing ? 'Enviando .ZIP para API...' : 'Selecionar .ZIP para API'}
              </Button>
            ) : (
              <>
                <Button
                  variant="primary"
                  size="md"
                  disabled={isProcessing}
                  onClick={() =>
                    queueForConfirmation(
                      null,
                      'Lote_NFe_Saida_Devolucao_FLV_Q1.zip'
                    )
                  }
                >
                  <FileArchive className="h-4 w-4" />
                  {isProcessing
                    ? 'Cruzando Notas...'
                    : 'Testar Lote de Devoluções FLV (.ZIP)'}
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

      {/* Extrações IA de <infCpl> */}
      {sanitizedRecords.length > 0 && (
        <Card className="p-6">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Leitura Inteligente (&lt;infCpl&gt;)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Motivos e pesos extraídos das observações das NF-es de devolução.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sanitizedRecords.map((rec) => (
              <div
                key={rec.id}
                className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {rec.insumoDescricao}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      ({rec.codigoCliente} • Ref NF {rec.numeroNfeVendaOriginal})
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 rounded border border-slate-200/60 dark:border-slate-700 break-words">
                    &quot;{rec.textoInfCplOriginal}&quot;
                  </p>
                </div>

                <div className="flex items-center gap-2.5 font-mono shrink-0 bg-emerald-50/60 dark:bg-emerald-950/40 px-3.5 py-2 rounded-lg border border-emerald-200/70 dark:border-emerald-800/70">
                  <div className="text-right">
                    <span className="block text-[11px] font-sans font-semibold text-emerald-900 dark:text-emerald-200">
                      {rec.motivoQuebraExtraidoIa}
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                      {formatInteger(rec.pesoKg)} kg ({rec.taxaDevNotaPct}%)
                    </span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
