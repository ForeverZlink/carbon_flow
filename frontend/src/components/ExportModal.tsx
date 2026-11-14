import React from 'react';
import {
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  CheckCircle2,
  Download,
  Award,
} from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
} from '@/components/ui/primitives';
import { KpiSummaryData, WhatIfScenario } from '@/types/carbon';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';
import { HEADQUARTERS_PLANT } from '@/data/mockCarbonData';

interface ExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kpis: KpiSummaryData;
  activeScenarios: WhatIfScenario[];
  onExportXLSX: () => void;
  onExportPDF: () => void;
  lastExportMessage: string | null;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onOpenChange,
  kpis,
  activeScenarios,
  onExportXLSX,
  onExportPDF,
  lastExportMessage,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <div className="space-y-4">
          <div className="flex items-start gap-3 pr-6">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Centro de Exportação e Asseguração ESG
                </h3>
                <Badge variant="emerald">IFRS S2 • CVM 193 • GHG Protocol</Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Gere artefatos auditáveis com memória de cálculo determinística por documento fiscal XML
              </p>
            </div>
          </div>

          {lastExportMessage && (
            <div className="rounded-xl border border-emerald-300 bg-sage-100/90 p-3 flex items-center gap-2.5 text-xs font-medium text-emerald-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>{lastExportMessage}</span>
            </div>
          )}

          {/* Summary Snapshot to be exported */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between font-semibold text-slate-900">
              <span>Escopo do Pacote de Auditoria Atual</span>
              <span className="font-mono text-emerald-700">
                CNPJ: {HEADQUARTERS_PLANT.cnpj}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="rounded-lg bg-white p-2.5 border border-slate-200/80">
                <span className="text-[10px] uppercase text-slate-400 block">
                  Emissão Líquida
                </span>
                <strong className="font-mono text-sm text-slate-900">
                  {formatNumber(kpis.emissoesTotaisTon, 1)} t CO2e
                </strong>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-slate-200/80">
                <span className="text-[10px] uppercase text-slate-400 block">
                  Docs Auditados
                </span>
                <strong className="font-mono text-sm text-slate-900">
                  {formatInteger(kpis.totalNfeCount + kpis.totalCteCount)} XMLs
                </strong>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-slate-200/80">
                <span className="text-[10px] uppercase text-slate-400 block">
                  Sanitização IA
                </span>
                <strong className="font-mono text-sm text-emerald-700">
                  {kpis.itensSanitizadosIaCount} itens
                </strong>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-slate-200/80">
                <span className="text-[10px] uppercase text-slate-400 block">
                  Saving Simulado
                </span>
                <strong className="font-mono text-sm text-emerald-700">
                  {activeScenarios.length > 0
                    ? formatCurrency(kpis.economiaFreteBRL)
                    : 'Base Original'}
                </strong>
              </div>
            </div>
          </div>

          {/* Two Export Format Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* XLSX Option */}
            <div className="rounded-xl border border-slate-200/90 p-4 flex flex-col justify-between hover:border-emerald-600/60 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <FileSpreadsheet className="h-5 w-5" />
                  </span>
                  <Badge variant="sage">4 Abas Auditáveis</Badge>
                </div>
                <h4 className="text-sm font-bold text-slate-900">
                  Planilha Memória de Cálculo (.XLSX)
                </h4>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Contém Sumário GHG Protocol, Raio-X Linha a Linha com Chave SEFAZ de 44 dígitos, Matriz de Rotas IBGE e Simulações What-If.
                </p>
              </div>

              <Button
                variant="primary"
                size="md"
                onClick={onExportXLSX}
                className="mt-4 w-full"
              >
                <Download className="h-4 w-4" />
                Baixar Planilha Completa (.XLSX)
              </Button>
            </div>

            {/* PDF Option */}
            <div className="rounded-xl border border-slate-200/90 p-4 flex flex-col justify-between hover:border-emerald-600/60 transition-colors">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-800 border border-slate-200">
                    <FileText className="h-5 w-5" />
                  </span>
                  <Badge variant="slate">Padrão CVM 193 / ISSB</Badge>
                </div>
                <h4 className="text-sm font-bold text-slate-900">
                  Laudo Executivo Oficial (.PDF)
                </h4>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Relatório executivo formatado com KPIs consolidados, matriz de fornecedores, amostra documental e Termo de Conformidade IFRS S2.
                </p>
              </div>

              <Button
                variant="outline"
                size="md"
                onClick={onExportPDF}
                className="mt-4 w-full border-slate-300"
              >
                <Download className="h-4 w-4 text-emerald-700" />
                Baixar Laudo Oficial (.PDF)
              </Button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Pronto para asseguração externa (Big Four / Verificadoras OVV)
            </span>
            <span className="font-mono">Ecoinvent v3.10 + GHG Protocol BR</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

