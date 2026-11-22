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

/**
 * Componente <EvidenceNumber>:
 * Torna qualquer número relevante (R$, kg, kgCO2e, tCO2e) clicável e auditável.
 * Ao clicar, abre um modal/drawer exibindo a fórmula matemática exata, fatores científicos usados,
 * fonte bibliográfica, chave de acesso de 44 dígitos, trecho do <infCpl> e faixa de incerteza (mín–máx).
 */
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
        title="Clique para abrir a Trilha de Auditoria e Memória de Cálculo deste número"
        className={`inline-flex items-baseline gap-1 border-b border-dashed border-current/40 hover:border-emerald-600 hover:text-emerald-800 transition-colors cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-emerald-600/30 rounded-sm ${className}`}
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
              <h3 className="text-base font-bold text-slate-900">
                {trace.titulo}
              </h3>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold text-emerald-800">
                  {trace.valorFormatado}
                </span>
                {trace.unidade && (
                  <span className="text-xs text-slate-500 font-mono">
                    {trace.unidade}
                  </span>
                )}
              </div>
            </div>

            {/* 1. Fórmula Aplicada */}
            <div className="rounded-xl border border-slate-200 bg-slate-900 text-white p-3.5 space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 block">
                1. Equação Matemática Executada
              </span>
              <code className="font-mono text-xs text-slate-100 block leading-relaxed break-words">
                {trace.formula}
              </code>
            </div>

            {/* 2. Faixa de Incerteza Científica (Mín–Máx) */}
            {trace.faixaIncerteza && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1 text-xs">
                <div className="flex items-center justify-between font-semibold text-emerald-900">
                  <span>Intervalo de Confiança / Incerteza (Mín–Máx)</span>
                  <span className="font-mono">
                    {trace.faixaIncerteza.minFormatado} —{' '}
                    {trace.faixaIncerteza.maxFormatado}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {trace.faixaIncerteza.notaMetodologica}
                </p>
              </div>
            )}

            {/* 3. Fatores Usados e Fontes */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
                2. Fatores Científicos e Fontes Bibliográficas
              </span>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {trace.fatoresUsados.map((f, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 block">
                        {f.nome}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Fonte: {f.fonte}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900 shrink-0 bg-slate-50 px-2 py-0.5 rounded border border-slate-200/70">
                      {f.valor}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Lastro Fiscal SEFAZ (Chave 44 dígitos + trecho <infCpl>) */}
            {(trace.chaveAcesso44 || trace.trechoInfCpl) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <FileCode2 className="h-3.5 w-3.5 text-slate-700" />
                  3. Lastro Documental XML SEFAZ (44 dígitos)
                </span>

                {trace.chaveAcesso44 && (
                  <div className="flex items-center justify-between gap-2 bg-white p-2 rounded border border-slate-200/80 font-mono text-[11px]">
                    <span className="text-slate-700 break-all">
                      Chave: {trace.chaveAcesso44}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(trace.chaveAcesso44!)}
                      className="text-emerald-700 hover:text-emerald-900 shrink-0"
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
                  <div className="font-mono text-[11px] text-emerald-800 break-all">
                    ↳ &lt;refNFe&gt;: {trace.refNFe44}
                  </div>
                )}

                {trace.trechoInfCpl && (
                  <div className="font-mono text-[11px] text-slate-600 bg-white p-2 rounded border border-slate-200/70">
                    <span className="inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-emerald-800 mb-0.5">
                      <Sparkles className="h-3 w-3" />
                      Trecho &lt;infCpl&gt; extraído:
                    </span>
                    <p className="break-words">"{trace.trechoInfCpl}"</p>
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

