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
    <Card className="relative overflow-hidden rounded-3xl p-6 sm:p-7 space-y-5 bg-gradient-to-br from-[#0E2E20] via-[#0B2419] to-[#071811] text-white border-[#1E4D38] dark:bg-[#0B2219] dark:border-[#1E4D38] shadow-elevated">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Calculator className="h-3 w-3 text-emerald-400" />
              Simulador de Retorno Anual
            </span>
            <span className="text-[11px] font-mono text-emerald-400 font-semibold">
              Payback estimado: {metrics.paybackDias}{' '}
              {metrics.paybackDias === 1 ? 'dia útil' : 'dias'} • ROI{' '}
              {formatNumber(metrics.roiMultiplo, 1)}x
            </span>
          </div>
          <h3 className="font-display text-base sm:text-lg font-extrabold text-white mt-2">
            Simulador Executivo de Retorno Financeiro &amp; Impacto Anual
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            1 cobrança indevida travada na devolução já cobre a assinatura mensal da operação.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          {expanded ? 'Recolher Premissas' : 'Simular Porte da Operação'}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-emerald-400" />
          )}
        </button>
      </div>

      {/* 4 KPIs Executivos Diretos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Glosas Recuperadas / Ano</span>
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-white">
            {formatCurrency(metrics.glosaFiscalRecuperadaAnoBrl)}
          </div>
          <span className="text-[11px] text-slate-400">
            Cobranças a maior e devoluções excedentes
          </span>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Resgate de Carga &amp; Frete</span>
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-white">
            {formatCurrency(metrics.resgateOperacionalAnoBrl)}
          </div>
          <span className="text-[11px] text-slate-400">
            Reaproveitamento local + volta evitada
          </span>
        </div>

        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between text-[11px] text-emerald-300">
            <span>Ganho Líquido Anual</span>
            <Clock className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-emerald-400">
            +{formatCurrency(metrics.ganhoLiquidoAnualBrl)}
          </div>
          <span className="text-[11px] text-emerald-200/80 font-mono">
            Assinatura: {formatCurrency(mensalidadeSaasBrl)}/mês • ROI{' '}
            {formatNumber(metrics.roiMultiplo, 1)}x
          </span>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Impacto Ambiental Anual</span>
            <Leaf className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-white">
            {formatInteger(Math.round(metrics.tonAlimentoSalvoAno))} ton/ano
          </div>
          <span className="text-[11px] text-emerald-400 font-mono">
            -{formatNumber(metrics.tCo2eOperacionalEvitadoAno, 1)} t CO₂e evitadas
          </span>
        </div>
      </div>

      {/* Controles Interativos Recolhíveis */}
      {expanded && (
        <div className="pt-4 border-t border-white/10 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-400">
              Perfis de operação:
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
                className="rounded-xl border border-white/15 bg-white/[0.05] hover:border-emerald-400 hover:bg-emerald-500/15 px-3 py-1.5 text-[11px] font-medium text-slate-200 transition-colors cursor-pointer"
              >
                {p.label} ({formatCurrency(p.faturamentoMensalBrl / 1_000_000)}
                M/mês)
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="text-xs text-slate-300 flex items-center justify-between mb-1.5">
                <span>Faturamento Mensal do CD:</span>
                <strong className="font-mono text-white">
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
                className="w-full h-1.5 bg-white/15 rounded-lg accent-emerald-400 cursor-pointer"
              />
            </div>

            <div>
              <label className="text-xs text-slate-300 flex items-center justify-between mb-1.5">
                <span>Índice Atual de Devolução:</span>
                <strong className="font-mono text-white">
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
                className="w-full h-1.5 bg-white/15 rounded-lg accent-emerald-400 cursor-pointer"
              />
            </div>

            <div>
              <label className="text-xs text-slate-300 flex items-center justify-between mb-1.5">
                <span>Mensalidade por CD:</span>
                <strong className="font-mono text-emerald-400">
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
                className="w-full h-1.5 bg-white/15 rounded-lg accent-emerald-400 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
