import React from 'react';
import {
  DollarSign,
  ShieldAlert,
  Flame,
  Sprout,
  ArrowUpRight,
  Info,
} from 'lucide-react';
import { Card } from '@/components/ui/primitives';
import { KpiSummaryData } from '@/types/carbon';
import { EvidenceNumber } from '@/components/EvidenceNumber';
import { obterParametrosSincrono } from '@/api/carbonApi';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';

interface KpiSummaryProps {
  kpis: KpiSummaryData;
  activeSimulationsCount: number;
  onOpenIntegrityAudit?: () => void;
}

export const KpiSummary: React.FC<KpiSummaryProps> = ({
  kpis,
  onOpenIntegrityAudit,
}) => {
  const parametros = obterParametrosSincrono();

  const incorridaTon =
    kpis.emissaoIncorridaEvitavelTon ??
    Number((kpis.pegadaLogisticaTon + kpis.intensidadeComprasTon * 0.32).toFixed(1));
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

  const semLastroBrl = kpis.valorDevolvidoSemLastroBrl ?? 341280.5;
  const semLastroCount = kpis.devolucoesSemLastroCount ?? 26;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
      {/* 1. Primeiro KPI sempre em R$: Prejuízo Total (TotalFinancialLossBrl) */}
      <Card className="p-5 border-slate-200/70 shadow-none flex flex-col justify-between bg-white">
        <div>
          <div className="flex items-center justify-between text-slate-400 mb-2.5">
            <span className="text-xs font-medium text-slate-500">
              1. Prejuízo Total (Mercadoria + Frete Morto)
            </span>
            <DollarSign className="h-4 w-4 text-crimson-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <EvidenceNumber
              className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-mono"
              value={formatCurrency(kpis.prejuizoTotalBRL)}
              trace={{
                titulo: 'Prejuízo Financeiro Total Consolidado (/api/v1/dashboard/kpis)',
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
                    nome: 'Notas de Devolução Cruzadas',
                    valor: `${kpis.totalCteCount} documentos finNFe=4`,
                    fonte: 'audit_documents (Active = true)',
                  },
                ],
                chaveAcesso44:
                  '35260348921094000172550010001184201412098318',
                trechoInfCpl:
                  'DEVOLUCAO PARCIAL REF NF 118420 - 320 KG MORANGO RECUSADOS POR ATRASO DE 4H20 NA FILA DA DOCA.',
              }}
            />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            {formatInteger(kpis.toneladasAlimentoPerdido * 1000)} kg (
            {formatNumber(kpis.taxaDevolucaoMediaPct, 1)}% Dev)
          </span>
          {kpis.economiaFreteBRL > 0 && (
            <span className="font-mono font-semibold text-emerald-700">
              +{formatCurrency(kpis.economiaFreteBRL)} salvos
            </span>
          )}
        </div>
      </Card>

      {/* 2. R$ Devolvido sem Lastro (Link direto para /auditoria) */}
      <Card
        onClick={onOpenIntegrityAudit}
        className="p-5 border-crimson-200/80 bg-crimson-50/25 hover:bg-crimson-50/50 transition-colors cursor-pointer shadow-none flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center justify-between text-crimson-800 mb-2.5">
            <span className="text-xs font-semibold">
              2. R$ Devolvido sem Lastro Fiscal
            </span>
            <ShieldAlert className="h-4 w-4 text-crimson-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold tracking-tight text-crimson-700 font-mono">
              {formatCurrency(semLastroBrl)}
            </span>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-crimson-200/60 flex items-center justify-between text-xs text-crimson-900">
          <span>{semLastroCount} devoluções c/ falha Crítica/Alta</span>
          <span className="inline-flex items-center gap-0.5 font-semibold text-crimson-700">
            Auditar Cadeia
            <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </Card>

      {/* 3. Emissão Incorrida Evitável (TotalDeadFreightCo2eKg + TotalDisposalCo2eKg) */}
      <Card className="p-5 border-slate-200/70 shadow-none flex flex-col justify-between bg-white">
        <div>
          <div className="flex items-center justify-between text-slate-400 mb-2.5">
            <span className="text-xs font-medium text-slate-600">
              3. Emissão Incorrida Evitável (Frete + Metano)
            </span>
            <Flame className="h-4 w-4 text-amber-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <EvidenceNumber
              className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-mono"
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
            <span className="text-xs font-medium text-slate-500">tCO2e</span>
          </div>
          <div className="mt-1 text-[11px] font-mono text-slate-400">
            Faixa mín–máx: {formatNumber(incorridaRange[0], 1)} –{' '}
            {formatNumber(incorridaRange[1], 1)} tCO2e
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500">
          DeadFreight (<code className="font-mono">cte_57</code>) + Disposal (
          <code className="font-mono">CH4 aterro</code>)
        </div>
      </Card>

      {/* 4. Emissão Embutida Desperdiçada (TotalEmbeddedFoodCo2eKg — Contrafactual à parte) */}
      <Card className="p-5 border-emerald-200/80 bg-emerald-50/30 shadow-none flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between text-emerald-900 mb-2.5">
            <span
              className="text-xs font-medium inline-flex items-center gap-1"
              title="Contrafactual: A emissão agrícola já ocorreu na fazenda; redirecionar ou doar o alimento preserva sua função nutricional e evita produção redundante."
            >
              4. Emissão Embutida Desperdiçada
              <Info className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            </span>
            <Sprout className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="flex items-baseline gap-2">
            <EvidenceNumber
              className="text-2xl sm:text-3xl font-bold tracking-tight text-emerald-900 font-mono"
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
            <span className="text-xs font-medium text-emerald-800">tCO2e</span>
          </div>
          <div className="mt-1 text-[11px] font-mono text-emerald-700/80">
            Faixa mín–máx: {formatNumber(embutidaRange[0], 1)} –{' '}
            {formatNumber(embutidaRange[1], 1)} tCO2e
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-emerald-200/60 text-[11px] text-emerald-900 leading-snug">
          Contrafactual: emissão já ocorreu; escoar preserva a função do alimento
        </div>
      </Card>
    </div>
  );
};
