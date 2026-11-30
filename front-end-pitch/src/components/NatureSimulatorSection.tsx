import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Leaf, TrendingUp, Truck } from 'lucide-react';
import {
  calculateEnterpriseRoi,
  formatPtBrCurrencyCompact,
  formatPtBrNumber,
  type OperationScaleId,
} from '../utils/carbonCalculations';

const SCALES: Array<{ id: OperationScaleId; title: string; hint: string }> = [
  { id: 'regional', title: 'Empresa Regional', hint: '1 a 2 galpões' },
  { id: 'nacional', title: 'Empresa Nacional', hint: '4 a 8 galpões' },
  { id: 'enterprise', title: 'Grande Rede', hint: 'Operação em todo o país' },
];

export function NatureSimulatorSection() {
  const [scaleId, setScaleId] = useState<OperationScaleId>('nacional');
  const [efficiencyPercent, setEfficiencyPercent] = useState(35);

  const roi = useMemo(
    () => calculateEnterpriseRoi(scaleId, efficiencyPercent),
    [scaleId, efficiencyPercent]
  );

  const sliderProgress = ((efficiencyPercent - 10) / (60 - 10)) * 100;

  return (
        <section id="simulador" className="relative py-20 sm:py-28 bg-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto max-w-2xl text-center space-y-3"
            >
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Simulador de Impacto
                </p>
                  <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-tight">
                    Quanto uma empresa economiza por ano na prática?
                  </h2>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Escolha o tamanho da operação e arraste a barra para ver o efeito no caixa e no meio
                      ambiente.
                    </p>
                  </motion.div>

                      <div className="mt-12 overflow-hidden rounded-3xl bg-slate-950 text-white p-6 sm:p-10 shadow-2xl space-y-8">
                        {/* Controls Row */}
                        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
                          {/* Step 1: Company Size */}
                          <div className="lg:col-span-6 space-y-3">
                              <span className="block text-xs font-semibold text-slate-400">
                                1. Tamanho da empresa
                              </span>
                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                  {
                                    SCALES.map((s) => {
                                      const active = s.id === scaleId;
                                      return (
                                        <button
                                          key={s.id}
                                          type="button"
                                className={`rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${active
                                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                                  }`}
                    >
                                <p className="text-xs font-bold">{s.title}</p>
                                <p className="mt-0.5 text-[11px] text-slate-400">{s.hint}</p>
                              </button>
                              );
                })}
                          </div>
                        </div>

                        {/* Step 2: Reduction Slider */}
                        <div className="lg:col-span-6 space-y-4">
              <div className="flex items-baseline justify-between">
                              <label htmlFor="roi-efficiency-slider" className="text-xs font-semibold text-slate-400">
                                2. Redução nas perdas e viagens de volta
                              </label>
                              <span
                                data-testid="sim-percent"
                                className="text-2xl font-extrabold text-emerald-400 tabular-nums"
                              >
                              {efficiencyPercent}%
                            </span>
                          </div>

                            <div>
                              <input
                                id="roi-efficiency-slider"
                                type="range"
                                min={10}
                                max={60}
                                step={5}
                                value={efficiencyPercent}
                                onChange={(e) => setEfficiencyPercent(Number(e.target.value))}
                                aria-label="Percentual de redução nas perdas"
                                className="roi-slider w-full"
                                style={{
                                  background: `linear-gradient(to right, #10b981 0%, #10b981 ${sliderProgress}%, rgba(255,255,255,0.14) ${sliderProgress}%, rgba(255,255,255,0.14) 100%)`,
                                  height: '8px',
                                  borderRadius: '9999px',
                                }}
                              />
                                <div className="mt-2.5 flex justify-between text-[11px] font-medium text-slate-500">
                                  <span>10% (Início)</span>
                                  <span>35% (Média esperada)</span>
                                  <span>60% (Operação madura)</span>
                                </div>
                              </div>
                            </div>
                          </div>

                                {/* 3 Clean, Big Result Cards */}
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-3 pt-2">
                                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 space-y-2">
                                    <div className="flex items-center justify-between text-xs font-medium text-emerald-300">
                                      <span>Dinheiro recuperado / ano</span>
                                      <TrendingUp className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                                    </div>
                                    <p
                                      data-testid="sim-margin"
                                      className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight tabular-nums"
                                    >
                                      {formatPtBrCurrencyCompact(roi.annualMarginRecoveredBrl)}
                                    </p>
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                      Somando erros de cobrança barrados e cargas reaproveitadas antes de voltar.
                                    </p>
                                  </div>

                                      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 space-y-2">
                                        <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                                          <span>Estrada vazia evitada</span>
                                          <Truck className="h-4 w-4 text-slate-300" aria-hidden="true" />
                                        </div>
                                        <p
                                          data-testid="sim-trips"
                                          className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight tabular-nums"
                                        >
                                          {formatPtBrNumber(roi.deadFreightKmAvoided)} km
                                        </p>
                                        <p className="text-xs text-slate-400 leading-relaxed">
                                          Cerca de {formatPtBrNumber(roi.dieselLitersSaved)} litros de diesel que deixam de ser
                                          queimados à toa.
                                        </p>
                                      </div>

                                          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.08] p-6 space-y-2">
                                            <div className="flex items-center justify-between text-xs font-medium text-emerald-300">
                                              <span>Poluição evitada no ano</span>
                                              <Leaf className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                                            </div>
                                            <p
                                              data-testid="sim-trees"
                                              className="text-3xl sm:text-4xl font-extrabold text-emerald-400 tracking-tight tabular-nums"
                                            >
                                              {formatPtBrNumber(roi.scope3TonsAvoided)} t CO₂
                                            </p>
                                              <p className="text-xs text-slate-300 leading-relaxed">
                                                Comprovado nota por nota para relatórios de sustentabilidade da empresa.
                                              </p>
                                          </div>
                                        </div>

                                        <p className="text-center text-[11px] text-slate-500">
                                          *Estimativa anual ilustrativa baseada em médias de logística de distribuição no Brasil.
                                        </p>
                                      </div>
                                    </div>
                                  </section>
                                  );
}
