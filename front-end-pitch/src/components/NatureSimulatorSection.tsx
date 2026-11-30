import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Clock, DollarSign, Leaf, Route } from 'lucide-react';
import {
  calculateEnterpriseRoi,
  formatPtBrCurrencyCompact,
  formatPtBrNumber,
  OPERATION_SCALES,
  type OperationScaleId,
} from '../utils/carbonCalculations';

const SCALE_LIST: OperationScaleId[] = ['regional', 'nacional', 'enterprise'];
const PRESET_RATES = [20, 35, 50];

export function NatureSimulatorSection() {
  const [scaleId, setScaleId] = useState<OperationScaleId>('nacional');
  const [efficiencyPercent, setEfficiencyPercent] = useState(35);

  const roi = useMemo(
    () => calculateEnterpriseRoi(scaleId, efficiencyPercent),
    [scaleId, efficiencyPercent]
  );

  const sliderProgress = ((efficiencyPercent - 10) / (60 - 10)) * 100;

  return (
    <section
      id="simulador"
      className="relative py-20 sm:py-28 bg-[#0B1310] text-slate-100 dark-subtle-grid border-b border-white/10"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-3xl space-y-3"
        >
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-emerald-400">
            04 · Calculadora Executiva de Retorno (CFO &amp; Supply Chain)
          </p>
          <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-[1.1]">
            Simule o impacto financeiro anual e a descarbonização auditável na sua malha.
          </h2>
          <p className="text-sm sm:text-base leading-relaxed text-slate-400">
            Selecione o porte da operação e a meta de captura sobre devoluções divergentes e viagens
            de retorno improdutivas.
          </p>
        </motion.div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-white/12 bg-[#101A16] shadow-2xl">
          {/* Top Controls: Scale Selector + Slider */}
          <div className="grid grid-cols-1 gap-8 p-6 sm:p-8 lg:grid-cols-12 border-b border-white/10">
            {/* Operation Scale Picker */}
            <div className="lg:col-span-6 space-y-3">
              <span className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                1. Porte da Operação Logística
              </span>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {SCALE_LIST.map((id) => {
                  const item = OPERATION_SCALES[id];
                  const active = id === scaleId;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setScaleId(id)}
                      className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-white'
                          : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <p className="text-xs font-bold leading-snug">{item.label}</p>
                      <p className="mt-1 font-mono text-[10px] text-slate-400">{item.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Efficiency Slider */}
            <div className="lg:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="roi-efficiency-slider"
                  className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  2. Taxa de Recuperação &amp; Redução de Retorno:{' '}
                  <span data-testid="sim-percent" className="text-emerald-400 text-sm font-bold">
                    {efficiencyPercent}%
                  </span>
                </label>

                <div className="flex items-center gap-1.5">
                  {PRESET_RATES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEfficiencyPercent(preset)}
                      className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                        efficiencyPercent === preset
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                          : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <input
                  id="roi-efficiency-slider"
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={efficiencyPercent}
                  onChange={(e) => setEfficiencyPercent(Number(e.target.value))}
                  aria-label="Percentual de eficiência sobre devoluções e frete reverso"
                  className="roi-slider w-full"
                  style={{
                    background: `linear-gradient(to right, #10b981 0%, #10b981 ${sliderProgress}%, rgba(255,255,255,0.12) ${sliderProgress}%, rgba(255,255,255,0.12) 100%)`,
                    height: '6px',
                    borderRadius: '9999px',
                  }}
                />
                <div className="mt-2.5 flex justify-between font-mono text-[11px] text-slate-500">
                  <span>10% (Conservador)</span>
                  <span>35% ( Operação Padrão )</span>
                  <span>60% (Malha Integrada)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Primary KPI Readout */}
          <div className="grid grid-cols-1 divide-y divide-white/10 sm:grid-cols-2 lg:grid-cols-4 sm:divide-y-0 sm:divide-x bg-[#0D1613]">
            <div className="p-6 sm:p-7 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Margem Anual Protegida</span>
                <DollarSign className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              </div>
              <p
                data-testid="sim-margin"
                className="font-mono text-2xl sm:text-3xl font-semibold text-white tracking-tight"
              >
                {formatPtBrCurrencyCompact(roi.annualMarginRecoveredBrl)}
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {formatPtBrCurrencyCompact(roi.glosaBlockedBrl)} em glosas bloqueadas +{' '}
                {formatPtBrCurrencyCompact(roi.freightAndAssetSavedBrl)} em ativo/frete salvos
              </p>
            </div>

            <div className="p-6 sm:p-7 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Frete Morto Eliminado</span>
                <Route className="h-4 w-4 text-slate-300" aria-hidden="true" />
              </div>
              <p
                data-testid="sim-trips"
                className="font-mono text-2xl sm:text-3xl font-semibold text-white tracking-tight"
              >
                {formatPtBrNumber(roi.deadFreightKmAvoided)} km
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Equivalente a ~{formatPtBrNumber(roi.dieselLitersSaved)} litros de diesel poupados/ano
              </p>
            </div>

            <div className="p-6 sm:p-7 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Escopo 3 Evitado (SEFAZ)</span>
                <Leaf className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              </div>
              <p
                data-testid="sim-trees"
                className="font-mono text-2xl sm:text-3xl font-semibold text-emerald-400 tracking-tight"
              >
                {formatPtBrNumber(roi.scope3TonsAvoided)} tCO₂e
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Inventário auditável GHG Protocol (Cat. 4 e Cat. 5) por documento fiscal
              </p>
            </div>

            <div className="p-6 sm:p-7 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Tempo de Auditoria Poupado</span>
                <Clock className="h-4 w-4 text-slate-300" aria-hidden="true" />
              </div>
              <p className="font-mono text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                {formatPtBrNumber(roi.auditHoursSavedPerYear)} h
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                Horas anuais liberadas da equipe fiscal sobre{' '}
                {formatPtBrNumber(roi.scale.monthlyDocsAudited)} notas/mês
              </p>
            </div>
          </div>

          {/* Transparent Methodology Footer */}
          <div className="px-6 py-3.5 bg-[#09100E] border-t border-white/10 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-[11px] text-slate-400">
            <span>
              Base de exposição anual estimada para o perfil:{' '}
              <strong className="font-mono text-slate-200">
                {formatPtBrCurrencyCompact(roi.scale.annualReturnExposureBrl)}/ano
              </strong>{' '}
              em devoluções, avarias e frete retorno.
            </span>
            <span className="font-mono text-slate-500">
              Simulação paramétrica ilustrativa · Benchmark B2B Brasil
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
