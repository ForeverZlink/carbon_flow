import React, { useState, useMemo } from 'react';
import {
  Calculator,
  TrendingUp,
  Clock,
  ShieldCheck,
  Leaf,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui/primitives';
import { KpiSummaryData } from '@/types/carbon';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';

interface ExecutiveRoiCalculatorProps {
  kpis: KpiSummaryData;
}

const PRESETS = [
  {
    id: 'ceasa-mid',
    label: 'Atacadista CEASA Médio',
    faturamentoMensalBrl: 6_000_000,
    taxaDevolucaoPct: 4.8,
    mensalidadeSaasBrl: 2490,
  },
  {
    id: 'regional-dist',
    label: 'Distribuidora Regional FLV/Frios',
    faturamentoMensalBrl: 15_000_000,
    taxaDevolucaoPct: 5.5,
    mensalidadeSaasBrl: 3990,
  },
  {
    id: 'enterprise',
    label: 'Operação Multi-CD Enterprise',
    faturamentoMensalBrl: 38_000_000,
    taxaDevolucaoPct: 6.2,
    mensalidadeSaasBrl: 7900,
  },
] as const;

export const ExecutiveRoiCalculator: React.FC<ExecutiveRoiCalculatorProps> = ({
  kpis,
}) => {
  const [expanded, setExpanded] = useState<boolean>(false);
  const [faturamentoMensalBrl, setFaturamentoMensalBrl] =
    useState<number>(8_000_000);
  const [taxaDevolucaoPct, setTaxaDevolucaoPct] = useState<number>(
    kpis.taxaDevolucaoMediaPct > 0
      ? Math.min(12, Math.max(2, Number(kpis.taxaDevolucaoMediaPct.toFixed(1))))
      : 5.0
  );
  const [mensalidadeSaasBrl, setMensalidadeSaasBrl] = useState<number>(2990);

  const metrics = useMemo(() => {
    const devolucaoMensalTotalBrl =
      faturamentoMensalBrl * (taxaDevolucaoPct / 100);

    // 18% das devoluções apresentam sobre-devolução cumulativa (R04), preço fora do líquido (R06) ou falta de lastro físico (R12)
    // Assumimos taxa conservadora de recuperação efetiva de 65% sobre as glosas identificadas
    const glosaFiscalRecuperadaMesBrl = devolucaoMensalTotalBrl * 0.18 * 0.65;

    // 32% das cargas recusadas ainda têm janela Q10 p/ revenda secundária (recuperando 60% do valor) ou doação Lei 14.016 (evitando R$ 420/ton de aterro + frete volta)
    const precoMedioKg = 9.5;
    const tonDevolvidasMes = devolucaoMensalTotalBrl / precoMedioKg / 1000;
    const tonSalvasMes = tonDevolvidasMes * 0.35;
    const receitaEscoamentoSecundarioMesBrl =
      devolucaoMensalTotalBrl * 0.22 * 0.6;
    const economiaAterroEFreteReversoMesBrl = tonSalvasMes * 610; // R$ 420/t aterro + R$ 190/t diesel retorno

    const ganhoBrutoMensalBrl =
      glosaFiscalRecuperadaMesBrl +
      receitaEscoamentoSecundarioMesBrl +
      economiaAterroEFreteReversoMesBrl;
    const ganhoLiquidoAnualBrl =
      (ganhoBrutoMensalBrl - mensalidadeSaasBrl) * 12;
    const roiMultiplo =
      mensalidadeSaasBrl > 0 ? ganhoBrutoMensalBrl / mensalidadeSaasBrl : 0;
    const paybackDias =
      ganhoBrutoMensalBrl > 0
        ? Math.max(1, Math.round((mensalidadeSaasBrl / ganhoBrutoMensalBrl) * 30))
        : 30;

    // Impacto anual: metano aterro (~0.68 tCO2e/t) + frete reverso líquido (~0.04 tCO2e/t já descontando desvio)
    const tCo2eOperacionalEvitadoAno = tonSalvasMes * 12 * 0.72;
    const tonAlimentoSalvoAno = tonSalvasMes * 12;

    return {
      devolucaoMensalTotalBrl,
      glosaFiscalRecuperadaAnoBrl: glosaFiscalRecuperadaMesBrl * 12,
      resgateOperacionalAnoBrl:
        (receitaEscoamentoSecundarioMesBrl +
          economiaAterroEFreteReversoMesBrl) *
        12,
      ganhoBrutoMensalBrl,
      ganhoLiquidoAnualBrl,
      custoSaasAnualBrl: mensalidadeSaasBrl * 12,
      roiMultiplo,
      paybackDias,
      tonAlimentoSalvoAno,
      tCo2eOperacionalEvitadoAno,
    };
  }, [faturamentoMensalBrl, taxaDevolucaoPct, mensalidadeSaasBrl]);

  return (
    <Card className="p-5 space-y-4 border-emerald-200/80 dark:border-emerald-900/50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="emerald">
              <Calculator className="h-3 w-3" />
              Viabilidade B2B &amp; Unit Economics (Visão do CFO)
            </Badge>
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
              Payback estimado: {metrics.paybackDias}{' '}
              {metrics.paybackDias === 1 ? 'dia útil' : 'dias'} • ROI{' '}
              {formatNumber(metrics.roiMultiplo, 1)}x
            </span>
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
            Simulador Executivo de Retorno Financeiro &amp; Impacto Anual
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Quem paga: Distribuidor / Indústria de Perecíveis • Por que paga: 1
            glosa indevida travada já cobre a assinatura mensal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          {expanded ? 'Recolher Premissas' : 'Simular Porte da Operação'}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* 4 KPIs Executivos Diretos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Glosas Fiscais Recuperadas / Ano</span>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(metrics.glosaFiscalRecuperadaAnoBrl)}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Sobre-devoluções (R04), preço (R06) e doca (R12)
          </span>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Resgate de Carga &amp; Aterro Evitado</span>
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
            {formatCurrency(metrics.resgateOperacionalAnoBrl)}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Liquidação secundária + economia taxa aterro
          </span>
        </div>

        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/30 p-3.5">
          <div className="flex items-center justify-between text-[11px] text-emerald-800 dark:text-emerald-300">
            <span>Ganho Líquido Anual (Pós-SaaS)</span>
            <Clock className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
            +{formatCurrency(metrics.ganhoLiquidoAnualBrl)}
          </div>
          <span className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80 font-mono">
            Assinatura: {formatCurrency(mensalidadeSaasBrl)}/mês • ROI{' '}
            {formatNumber(metrics.roiMultiplo, 1)}x
          </span>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Impacto Anual Defensável</span>
            <Leaf className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
            {formatInteger(Math.round(metrics.tonAlimentoSalvoAno))} ton/ano
          </div>
          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
            -{formatNumber(metrics.tCo2eOperacionalEvitadoAno, 1)} tCO2e líq.
            (Cat. 4/5)
          </span>
        </div>
      </div>

      {/* Controles Interativos Recolhíveis (Zero poluição visual por padrão) */}
      {expanded && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Perfis de cliente (ICP):
            </span>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setFaturamentoMensalBrl(p.faturamentoMensalBrl);
                  setTaxaDevolucaoPct(p.taxaDevolucaoPct);
                  setMensalidadeSaasBrl(p.mensalidadeSaasBrl);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-emerald-600 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {p.label} ({formatCurrency(p.faturamentoMensalBrl / 1_000_000)}
                M/mês)
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between mb-1">
                <span>Faturamento Mensal do CD:</span>
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {formatCurrency(faturamentoMensalBrl)}
                </strong>
              </label>
              <input
                type="range"
                min={2_000_000}
                max={50_000_000}
                step={1_000_000}
                value={faturamentoMensalBrl}
                onChange={(e) => setFaturamentoMensalBrl(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg accent-emerald-600 cursor-pointer"
              />
            </div>

            <div>
              <label className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between mb-1">
                <span>Índice Atual de Devolução/Quebra:</span>
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {taxaDevolucaoPct.toFixed(1)}%
                </strong>
              </label>
              <input
                type="range"
                min={1.5}
                max={12}
                step={0.5}
                value={taxaDevolucaoPct}
                onChange={(e) => setTaxaDevolucaoPct(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg accent-emerald-600 cursor-pointer"
              />
            </div>

            <div>
              <label className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between mb-1">
                <span>Mensalidade SaaS por CD:</span>
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(mensalidadeSaasBrl)}/mês
                </strong>
              </label>
              <input
                type="range"
                min={1490}
                max={9900}
                step={500}
                value={mensalidadeSaasBrl}
                onChange={(e) => setMensalidadeSaasBrl(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg accent-emerald-600 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
