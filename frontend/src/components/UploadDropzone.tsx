import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud,
  FileArchive,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { TELEMETRY_SAMPLE_FILES } from '@/data/mockCarbonData';
import { FiscalAuditRecord } from '@/types/carbon';
import { formatInteger, formatNumber } from '@/lib/utils';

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
  const [currentXmlFile, setCurrentXmlFile] = useState(TELEMETRY_SAMPLE_FILES[0]);
  const [liveKgCo2, setLiveKgCo2] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const startTelemetrySimulation = (fileName: string) => {
    if (isProcessing) return;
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
        }, 400);
      }
    }, 70);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    const name =
      files && files.length > 0
        ? files[0].name
        : 'Lote_NFe_Saida_Devolucao_FLV_Q1.zip';
    startTelemetrySimulation(name);
  };

  return (
    <div className="space-y-6">
      {/* Main Upload Card */}
      <Card className="p-8 border-slate-200/70 shadow-none bg-white">
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <Badge variant="sage" className="py-1 px-3">
            <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
            {sanitizedCount} notas de devolução (finNFe=4) cruzadas e lidas via IA
          </Badge>

          <h2 className="text-lg font-semibold text-slate-900">
            Importe os XMLs de Venda (finNFe=1), Devolução (finNFe=4) e Frete (CT-e)
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            O sistema cruza automaticamente a nota de venda original com a nota de devolução emitida pelo supermercado (via chave <code className="font-mono text-slate-700">&lt;refNFe&gt;</code>), lê o motivo da recusa escrito no rodapé da nota (<code className="font-mono text-slate-700">&lt;infCpl&gt;</code>) e calcula o peso dos perecíveis perdidos.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xml,.zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) startTelemetrySimulation(f.name);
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
            className={`mt-4 cursor-pointer rounded-xl border border-dashed p-8 transition-colors ${isDragging
                ? 'border-emerald-600 bg-emerald-50/40'
                : 'border-slate-300 bg-slate-50/60 hover:border-emerald-600/70 hover:bg-slate-50'
              }`}
          >
            <UploadCloud className="h-8 w-8 text-emerald-700 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-800">
              Clique para selecionar ou solte os arquivos XML / ZIP aqui
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Reconhece automaticamente NCMs Cap. 07 (Hortaliças), Cap. 08 (Frutas) e CFOPs 1202 / 5202
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              size="md"
              disabled={isProcessing}
              onClick={() =>
                startTelemetrySimulation('Lote_NFe_Saida_Devolucao_FLV_Q1.zip')
              }
            >
              <FileArchive className="h-4 w-4" />
              {isProcessing
                ? 'Cruzando Notas de Venda ↔ Devolução...'
                : 'Testar Lote de Devoluções FLV (.ZIP)'}
            </Button>

            {hasUploadedExtraBatch && !isProcessing && (
              <Button variant="outline" size="md" onClick={onResetBatch}>
                <RefreshCw className="h-3.5 w-3.5" />
                Voltar ao Lote Inicial
              </Button>
            )}
          </div>
        </div>

        {/* Clean Progress Bar */}
        <AnimatePresence>
          {isProcessing && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-6 max-w-2xl mx-auto overflow-hidden"
            >
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">
                    Cruzando nota <strong>{processedCount}</strong> de{' '}
                    <strong>{totalNotes}</strong> via &lt;refNFe&gt;...
                  </span>
                  <span className="font-mono font-semibold text-emerald-700">
                    +{formatNumber(liveKgCo2, 1)} kg CO2e apurados
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-75"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span className="truncate">{currentXmlFile}</span>
                  <span>{progress}%</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      {/* Intuitive Explanation of AI Extraction from <infCpl> */}
      {sanitizedRecords.length > 0 && (
        <Card className="p-6 border-slate-200/70 shadow-none bg-white">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Leitura Inteligente do Motivo de Quebra e Peso (&lt;infCpl&gt;)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Quando o supermercado emite uma NF-e de devolução (<code className="font-mono">finNFe=4</code>), o motivo real da recusa fica escondido no texto livre das observações. Veja como a IA extraiu os dados:
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {sanitizedRecords.map((rec) => (
              <div
                key={rec.id}
                className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {rec.insumoDescricao}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      (Código Cliente: {rec.codigoCliente} • Ref NF {rec.numeroNfeVendaOriginal})
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200/60 break-words">
                    Texto na Nota: "{rec.textoInfCplOriginal}"
                  </p>
                </div>

                <div className="flex items-center gap-2.5 font-mono shrink-0 bg-emerald-50/60 px-3.5 py-2 rounded-lg border border-emerald-200/70">
                  <div className="text-right">
                    <span className="block text-[11px] font-sans font-semibold text-emerald-900">
                      {rec.motivoQuebraExtraidoIa}
                    </span>
                    <span className="text-emerald-700 font-bold">
                      {formatInteger(rec.pesoKg)} kg devolvidos ({rec.taxaDevNotaPct}% Dev)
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
