import React from 'react';
import {
  DollarSign,
  ShieldAlert,
  Flame,
  Sprout,
  ArrowUpRight,
  Info,
} from 'lucide-react';
import { Card, Skeleton } from '@/components/ui/primitives';
import { KpiSummaryData } from '@/types/carbon';
import { EvidenceNumber } from '@/components/EvidenceNumber';
import { obterParametrosSincrono } from '@/api/carbonApi';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';

interface KpiSummaryProps {
  kpis: KpiSummaryData;
  activeSimulationsCount: number;
  loading?: boolean;
  onOpenIntegrityAudit?: () => void;
}

export const KpiSummary: React.FC<KpiSummaryProps> = ({
  kpis,
  loading = false,
  onOpenIntegrityAudit,
}) => {
  const parametros = obterParametrosSincrono();

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((idx) => (
          <Card key={idx} className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-8 w-8 rounded-xl" />
            </div>
            <Skeleton className="h-8 w-36" />
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <Skeleton className="h-3 w-full" />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  const incorridaTon =
    kpis.emissaoIncorridaEvitavelTon ??
    Number(
      (kpis.pegadaLogisticaTon + kpis.intensidadeComprasTon * 0.32).toFixed(1)
    );
  const incorridaRange: [number, number] = kpis.emissaoIncorridaRangeTon ?? [
    Number((incorridaTon * 0.88).toFixed(1)),
    Number((incorridaTon * 1.15).toFixed(1)),
  ];

  const embutidaTon =
    kpis.emissaoEmbutidaDesperdicadaTon ??
    Number((kpis.intensidadeComprasTon * 0.68).toFixed(1));
  const embutidaRange: [number, number] = kpis.emissaoEmbutidaRangeTon ?? [
    Number((embutidaTon * 0.87).toFixed(1)),
    Number((embutidaTon * 1.18).toFixed(1)),
  ];

  const semLastroBrl = kpis.valorDevolvidoSemLastroBrl ?? 0;
  const semLastroCount = kpis.devolucoesSemLastroCount ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {/* 1. Prejuízo Total */}
      <Card className="p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Prejuízo Total
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <EvidenceNumber
              className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-slate-100 font-mono"
              value={formatCurrency(kpis.prejuizoTotalBRL)}
              trace={{
                titulo:
                  'Prejuízo Financeiro Total Consolidado (/api/v1/dashboard/kpis)',
                valorFormatado: formatCurrency(kpis.prejuizoTotalBRL),
                formula:
                  'TotalFinancialLossBrl = Σ(AuditItem.ReturnedTotalValue) + Σ(Cte57.VTPrest_FreteMorto)',
                fatoresUsados: [
                  {
                    nome: 'Custo Médio Frete Morto',
                    valor: `R$ ${parametros.custoKmFreteMortoBrlPorTon.valor}/t.km`,
                    fonte: parametros.custoKmFreteMortoBrlPorTon.fonte,
                  },
                  {
                    nome: 'Documentos Auditados',
                    valor: `${kpis.totalNfeCount} NF-es • ${kpis.totalCteCount} CT-es`,
                    fonte: 'audit_documents (Active = true)',
                  },
                ],
              }}
            />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {formatInteger(kpis.toneladasAlimentoPerdido * 1000)} kg (
            {formatNumber(kpis.taxaDevolucaoMediaPct, 1)}% Dev)
          </span>
          {kpis.economiaFreteBRL > 0 && (
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              +{formatCurrency(kpis.economiaFreteBRL)}
            </span>
          )}
        </div>
      </Card>

      {/* 2. R$ Devolvido sem Lastro */}
      <Card
        onClick={onOpenIntegrityAudit}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenIntegrityAudit?.();
          }
        }}
        className="p-5 sm:p-6 border-crimson-200/80 dark:border-red-900/50 bg-crimson-50/30 dark:bg-red-950/20 hover:bg-crimson-50/60 dark:hover:bg-red-950/35 hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
      >
        <div>
          <div className="flex items-center justify-between text-crimson-800 dark:text-red-300 mb-3.5">
            <span className="text-xs font-semibold">
              Devoluções com Divergência
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-crimson-100/80 dark:bg-red-900/40 text-crimson-600 dark:text-red-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tracking-tight text-crimson-700 dark:text-red-400 font-mono">
              {formatCurrency(semLastroBrl)}
            </span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-crimson-200/60 dark:border-red-900/40 flex items-center justify-between text-xs text-crimson-900 dark:text-red-200">
          <span>{semLastroCount} nota(s) para contestar</span>
          <span className="inline-flex items-center gap-0.5 font-semibold text-crimson-700 dark:text-red-300">
            Conferir
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </Card>

      {/* 3. Emissão Incorrida Evitável */}
      <Card className="p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Carbono Evitável (Frete + Lixo)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
              <Flame className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <EvidenceNumber
              className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-slate-100 font-mono"
              value={formatNumber(incorridaTon, 1)}
              trace={{
                titulo:
                  'Emissão Incorrida Evitável (DeadFreight + Disposal CH4)',
                valorFormatado: `${formatNumber(incorridaTon, 1)} tCO2e`,
                formula:
                  'EmissaoIncorridaTon = Σ(TotalDeadFreightCo2eKg + TotalDisposalCo2eKg) / 1000',
                fatoresUsados: [
                  {
                    nome: 'Diesel Refrigerado (CT-e 57)',
                    valor: `${parametros.dieselRefrigeradoKgCo2ePorTkm.valor} kgCO2e/t.km`,
                    fonte: parametros.dieselRefrigeradoKgCo2ePorTkm.fonte,
                  },
                  {
                    nome: 'Decomposição Metano Aterro (Cat. 5)',
                    valor: `${parametros.fatorMetanoAterroKgCo2ePorKg.valor} kgCO2e/kg`,
                    fonte: parametros.fatorMetanoAterroKgCo2ePorKg.fonte,
                  },
                ],
                faixaIncerteza: {
                  minFormatado: `${formatNumber(incorridaRange[0], 1)} tCO2e`,
                  maxFormatado: `${formatNumber(incorridaRange[1], 1)} tCO2e`,
                  notaMetodologica: `Intervalo calculado conforme ${parametros.gwpVersion}.`,
                },
              }}
            />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              tCO2e
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono text-slate-400 dark:text-slate-500">
            Faixa: {formatNumber(incorridaRange[0], 1)} –{' '}
            {formatNumber(incorridaRange[1], 1)} t
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
          Hotspot operacional (Escopo 1 / Cat. 4, 5 e 12)
        </div>
      </Card>

      {/* 4. Emissão Embutida Desperdiçada */}
      <Card className="p-5 sm:p-6 border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/35 dark:bg-emerald-950/25 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-emerald-900 dark:text-emerald-200 mb-3.5">
            <span
              className="text-xs font-semibold inline-flex items-center gap-1"
              title="Indicador informativo FLW Standard (Cat. 1): não somado ao carbono operacional para evitar dupla contagem no GHG Protocol."
            >
              Pegada Embutida (Cat. 1 Info)
              <Info className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100/80 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400">
              <Sprout className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-1.5">
            <EvidenceNumber
              className="text-2xl font-extrabold tracking-tight text-emerald-900 dark:text-emerald-200 font-mono"
              value={formatNumber(embutidaTon, 1)}
              trace={{
                titulo:
                  'Emissão Embutida Desperdiçada (TotalEmbeddedFoodCo2eKg)',
                valorFormatado: `${formatNumber(embutidaTon, 1)} tCO2e`,
                formula:
                  'EmissaoEmbutidaTon = Σ(ReturnedWeightKg × FatorProducao_NCM) / 1000',
                fatoresUsados: parametros.fatoresNcm.slice(0, 3).map((f) => ({
                  nome: `NCM ${f.ncm} (${f.produto.slice(0, 22)})`,
                  valor: `${f.fatorProducaoKgCo2ePorKg} kgCO2e/kg`,
                  fonte: f.fonte,
                })),
                faixaIncerteza: {
                  minFormatado: `${formatNumber(embutidaRange[0], 1)} tCO2e`,
                  maxFormatado: `${formatNumber(embutidaRange[1], 1)} tCO2e`,
                  notaMetodologica:
                    'Contrafactual FLW Standard: a emissão já ocorreu na produção agrícola; redirecionar a carga preserva a função alimentar.',
                },
              }}
            />
            <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
              tCO2e
            </span>
          </div>
          <div className="mt-1 text-[11px] font-mono text-emerald-700/80 dark:text-emerald-400/80">
            Faixa: {formatNumber(embutidaRange[0], 1)} –{' '}
            {formatNumber(embutidaRange[1], 1)} t
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-emerald-200/60 dark:border-emerald-900/50 text-[11px] text-emerald-900 dark:text-emerald-300/90 leading-snug">
          Redirecionar preserva o alimento produzido
        </div>
      </Card>
    </div>
  );
};
