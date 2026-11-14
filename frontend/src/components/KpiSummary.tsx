import React from 'react';
import {
  Leaf,
  DollarSign,
  Truck,
  FileCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/primitives';
import { KpiSummaryData } from '@/types/carbon';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';

interface KpiSummaryProps {
  kpis: KpiSummaryData;
  activeSimulationsCount: number;
}

export const KpiSummary: React.FC<KpiSummaryProps> = ({ kpis }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {/* 1. Custo Climático da Rejeição Logística */}
      <Card className="p-6 border-slate-200/70 shadow-none flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs font-medium text-slate-500">
              Carbono Total da Quebra (FLV)
            </span>
            <Leaf className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono">
              {formatNumber(kpis.emissoesTotaisTon, 1)}
            </span>
            <span className="text-xs font-medium text-slate-500">t CO2e</span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
          <strong className="text-slate-700">{formatNumber(kpis.intensidadeComprasTon, 1)} t</strong> do alimento/aterro +{' '}
          <strong className="text-slate-700">{formatNumber(kpis.pegadaLogisticaTon, 1)} t</strong> de frete morto
        </div>
      </Card>

      {/* 2. Sangramento Financeiro (R$ Mercadoria + R$ Frete Morto) */}
      <Card className="p-6 border-slate-200/70 shadow-none flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs font-medium text-slate-500">
              Prejuízo Financeiro (Mercadoria + Frete)
            </span>
            <DollarSign className="h-4 w-4 text-crimson-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-mono">
              {formatCurrency(kpis.prejuizoTotalBRL)}
            </span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
          {formatNumber(kpis.toneladasAlimentoPerdido, 1)} toneladas de hortifruti recusadas em doca
        </div>
      </Card>

      {/* 3. Taxa de Devolução (% Dev) & Frete Morto */}
      <Card className="p-6 border-slate-200/70 shadow-none flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs font-medium text-slate-500">
              Índice de Devolução (% Dev)
            </span>
            <Truck className="h-4 w-4 text-amber-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold tracking-tight text-slate-900 font-mono">
              {formatNumber(kpis.taxaDevolucaoMediaPct, 1)}%
            </span>
            <span className="text-xs font-medium text-slate-500">média nas rotas</span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
          Frete morto ida e volta:{' '}
          <strong className="font-mono text-slate-700">
            {formatInteger(kpis.totalTkm)} t.km
          </strong>
        </div>
      </Card>

      {/* 4. Cruzamento Fiscal SEFAZ (NF-e Venda <-> NF-e Devolução) */}
      <Card className="p-6 border-slate-200/70 shadow-none flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-slate-400 mb-3">
            <span className="text-xs font-medium text-slate-500">
              Cruzamento Venda ↔ Devolução
            </span>
            <FileCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-900 font-mono">
              {formatInteger(kpis.totalNfeCount)} Vendas
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-xl font-semibold text-crimson-600 font-mono">
              {formatInteger(kpis.totalCteCount)} Dev.
            </span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="font-semibold text-emerald-700">100% via &lt;refNFe&gt;</span>
          <span className="text-slate-500">
            {kpis.itensSanitizadosIaCount} motivos lidos por IA
          </span>
        </div>
      </Card>
    </div>
  );
};
