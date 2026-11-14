import React from 'react';
import {
  FileSpreadsheet,
  FileText,
  Download,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import {
  FiscalAuditRecord,
  KpiSummaryData,
  SupplierNode,
  WhatIfScenario,
} from '@/types/carbon';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';
import { HEADQUARTERS_PLANT } from '@/data/mockCarbonData';

interface ReportsViewProps {
  kpis: KpiSummaryData;
  suppliers: SupplierNode[];
  records: FiscalAuditRecord[];
  activeScenarios: WhatIfScenario[];
  onExportXLSX: () => void;
  onExportPDF: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  kpis,
  suppliers,
  activeScenarios,
  onExportXLSX,
  onExportPDF,
}) => {
  return (
    <div className="space-y-6">
      {/* Two Clean Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card className="p-6 border-slate-200/70 shadow-none flex flex-col justify-between bg-white">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <Badge variant="sage">Excel (.XLSX)</Badge>
            </div>
            <h3 className="text-base font-semibold text-slate-900 pt-1">
              Planilha de Quebras, % Dev e Memória de Cálculo
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Baixe a planilha completa com o cruzamento <code className="font-mono">NF-e Venda ↔ NF-e Devolução (&lt;refNFe&gt;)</code>, motivo de recusa extraído via IA, prejuízo em R$ e carbono (Alimento + Aterro + Frete Morto).
            </p>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <Button
              variant="primary"
              size="md"
              onClick={onExportXLSX}
              className="w-full"
            >
              <Download className="h-4 w-4" />
              Exportar Planilha Completa (.XLSX)
            </Button>
          </div>
        </Card>

        <Card className="p-6 border-slate-200/70 shadow-none flex flex-col justify-between bg-white">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <FileText className="h-5 w-5" />
              </div>
              <Badge variant="slate">Documento (.PDF)</Badge>
            </div>
            <h3 className="text-base font-semibold text-slate-900 pt-1">
              Laudo Oficial de Perda de Alimentos e Emissões (IFRS S2 / CVM)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Relatório executivo formatado com o diagnóstico financeiro e climático de cada rota varejista, pronto para auditoria ESG e linhas de crédito verde.
            </p>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <Button
              variant="outline"
              size="md"
              onClick={onExportPDF}
              className="w-full"
            >
              <Download className="h-4 w-4 text-emerald-700" />
              Exportar Laudo Oficial (.PDF)
            </Button>
          </div>
        </Card>
      </div>

      {/* Clean Preview of the Executive Summary */}
      <Card className="p-6 border-slate-200/70 shadow-none bg-white space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Resumo do Laudo — {HEADQUARTERS_PLANT.razaoSocial}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              CNPJ {HEADQUARTERS_PLANT.cnpj} • {HEADQUARTERS_PLANT.nome}
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            Padrão FAO / IPCC Cat. 5 / GHG Protocol
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 pr-4">Cliente / Rede (Código Cliente)</th>
                <th className="py-2.5 px-3">% Dev</th>
                <th className="py-2.5 px-3">Perecível (Código do Item / NCM)</th>
                <th className="py-2.5 px-3 text-right">Alimento+Aterro</th>
                <th className="py-2.5 px-3 text-right">Frete Morto</th>
                <th className="py-2.5 px-3 text-right">Prejuízo (R$)</th>
                <th className="py-2.5 pl-3 text-right">Total CO2e</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    {s.nomeFantasia}{' '}
                    <span className="font-mono text-[11px] text-slate-400">
                      ({s.codigoCliente})
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono font-semibold text-crimson-600">
                    {s.taxaDevolucaoPct}%
                  </td>
                  <td className="py-3 px-3 text-slate-600">
                    {s.itemCode}{' '}
                    <span className="font-mono text-[11px] text-slate-400">
                      (NCM {s.ncm})
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-600">
                    {formatNumber(s.emissaoComprasTon, 1)} t
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-600">
                    {formatNumber(s.emissaoFreteTon, 1)} t
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-crimson-600">
                    {formatCurrency(s.custoFreteTrimestralBRL)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono font-semibold text-emerald-800">
                    {formatNumber(s.emissaoTotalTon, 1)} t CO2e
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Total auditado: {formatInteger(kpis.totalNfeCount)} NF-e de Venda cruzadas com{' '}
            {formatInteger(kpis.totalCteCount)} NF-e de Devolução via &lt;refNFe&gt;
          </span>
          {activeScenarios.length > 0 && (
            <span className="font-medium text-emerald-700">
              Recuperação simulada ativa: -{formatNumber(kpis.economiaProjetadaTon, 1)} t CO2e (+{formatCurrency(kpis.economiaFreteBRL)} salvos)
            </span>
          )}
        </div>
      </Card>
    </div>
  );
};
