import React, { useState } from 'react';
import {
  Calculator,
  BookOpen,
  FileCode2,
  Copy,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Dialog,
  DialogContent,
} from '@/components/ui/primitives';
import { EvidenceTraceData } from '@/types/carbon';

interface EvidenceNumberProps {
  value: string;
  trace: EvidenceTraceData;
  className?: string;
}

export const EvidenceNumber: React.FC<EvidenceNumberProps> = ({
  value,
  trace,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const handleCopy = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1800);
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title="Clique para abrir a Trilha de Auditoria e Memória de Cálculo"
        className={`inline-flex items-baseline gap-1 border-b border-dashed border-current/40 hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-emerald-600/30 rounded-sm ${className}`}
      >
        <span>{value}</span>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <div className="space-y-4 min-w-0 pr-1">
            <div>
              <Badge variant="emerald" className="mb-1.5">
                <Calculator className="h-3 w-3" />
                Trilha de Auditoria & Memória de Cálculo
              </Badge>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {trace.titulo}
              </h3>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold text-emerald-800 dark:text-emerald-400">
                  {trace.valorFormatado}
                </span>
                {trace.unidade && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {trace.unidade}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-900 text-white p-3.5 space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 block">
                1. Equação Matemática Executada
              </span>
              <code className="font-mono text-xs text-slate-100 block leading-relaxed break-words">
                {trace.formula}
              </code>
            </div>

            {trace.faixaIncerteza && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/40 p-3.5 space-y-1 text-xs">
                <div className="flex items-center justify-between font-semibold text-emerald-900 dark:text-emerald-200">
                  <span>Intervalo de Incerteza (Mín–Máx)</span>
                  <span className="font-mono">
                    {trace.faixaIncerteza.minFormatado} —{' '}
                    {trace.faixaIncerteza.maxFormatado}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {trace.faixaIncerteza.notaMetodologica}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                2. Fatores Científicos e Fontes
              </span>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {trace.fatoresUsados.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        {f.nome}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Fonte: {f.fonte}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100 shrink-0 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200/70 dark:border-slate-700">
                      {f.valor}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {(trace.chaveAcesso44 || trace.trechoInfCpl) && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <FileCode2 className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300" />
                  3. Lastro Documental XML SEFAZ
                </span>

                {trace.chaveAcesso44 && (
                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-2 rounded border border-slate-200/80 dark:border-slate-700 font-mono text-[11px]">
                    <span className="text-slate-700 dark:text-slate-300 break-all">
                      Chave: {trace.chaveAcesso44}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(trace.chaveAcesso44!)}
                      className="text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 shrink-0 cursor-pointer"
                      title="Copiar chave de 44 dígitos"
                    >
                      {copiedKey ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                )}

                {trace.refNFe44 && (
                  <div className="font-mono text-[11px] text-emerald-800 dark:text-emerald-400 break-all">
                    ↳ &lt;refNFe&gt;: {trace.refNFe44}
                  </div>
                )}

                {trace.trechoInfCpl && (
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-2 rounded border border-slate-200/70 dark:border-slate-700">
                    <span className="inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-emerald-800 dark:text-emerald-400 mb-0.5">
                      <Sparkles className="h-3 w-3" />
                      Trecho &lt;infCpl&gt;:
                    </span>
                    <p className="break-words">&quot;{trace.trechoInfCpl}&quot;</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
