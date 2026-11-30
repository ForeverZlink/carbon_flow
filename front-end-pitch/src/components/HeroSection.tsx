import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  RotateCcw,
  Truck,
} from 'lucide-react';

interface HeroSectionProps {
  onOpenStory: () => void;
}

interface SectorExample {
  id: string;
  name: string;
  productExample: string;
  returnDistanceKm: number;
  localRedirectKm: number;
  wrongChargeBrl: string;
  totalSavedBrl: string;
  co2SavedKg: string;
}

const EXAMPLES: SectorExample[] = [
  {
    id: 'varejo',
    name: 'Varejo & Consumo',
    productExample: 'Lote de Higiene & Limpeza',
    returnDistanceKm: 340,
    localRedirectKm: 18,
    wrongChargeBrl: 'R$ 4.850',
    totalSavedBrl: 'R$ 18.450',
    co2SavedKg: '380 kg',
  },
  {
    id: 'industria',
    name: 'Indústria & Peças',
    productExample: 'Componentes & Embalagens',
    returnDistanceKm: 480,
    localRedirectKm: 26,
    wrongChargeBrl: 'R$ 9.200',
    totalSavedBrl: 'R$ 29.100',
    co2SavedKg: '520 kg',
  },
  {
    id: 'saude',
    name: 'Saúde & Farma',
    productExample: 'Insumos Refrigerados',
    returnDistanceKm: 410,
    localRedirectKm: 14,
    wrongChargeBrl: 'R$ 12.400',
    totalSavedBrl: 'R$ 64.200',
    co2SavedKg: '610 kg',
  },
  {
    id: 'bebidas',
    name: 'Alimentos & Bebidas',
    productExample: 'Carga de Giro Rápido',
    returnDistanceKm: 220,
    localRedirectKm: 12,
    wrongChargeBrl: 'R$ 3.600',
    totalSavedBrl: 'R$ 14.900',
    co2SavedKg: '1.180 kg',
  },
];

export function HeroSection({ onOpenStory }: HeroSectionProps) {
  const [withCarbonFlow, setWithCarbonFlow] = useState(true);
  const [sectorIdx, setSectorIdx] = useState(0);
  const active = EXAMPLES[sectorIdx];

  return (
          <section id="inicio" className="hero-backdrop relative pt-28 pb-20 sm:pt-36 sm:pb-28">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
                {/* Left Column: Clear, Human, High-Conviction Pitch */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="lg:col-span-6 space-y-6"
                >
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      <span>Menos prejuízo logístico · Menos CO₂ na estrada</span>
                    </div>

                    <h1
                      className="text-balance font-extrabold tracking-[-0.03em] text-slate-950 leading-[1.08]"
                      style={{ fontSize: 'clamp(2.3rem, 4.4vw, 3.6rem)' }}
                    >
                      Pare de perder dinheiro e queimar diesel com devoluções.
                    </h1>

                    <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
                      Toda empresa que entrega produtos sofre com mercadorias recusadas e notas de devolução
                      cobradas errado. O <strong className="font-semibold text-slate-900">CarbonFlow</strong>{' '}
                      lê as notas fiscais que a empresa já tem, aponta as perdas em segundos e ajuda a
                      redirecionar a carga antes que o caminhão volte vazio.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href="#simulador"
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-slate-800 hover:-translate-y-0.5"
                      >
                        <span>Simular economia anual</span>
                        <ArrowRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      </a>

                      <button
                        type="button"
                        onClick={onOpenStory}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 transition-all hover:bg-slate-50 cursor-pointer"
                      >
                        <span>Entender a ideia em 1 min</span>
                      </button>
                    </div>

                      {/* 3 Simple Proof Pillars */}
                      <div className="grid grid-cols-3 gap-4 border-t border-slate-200/80 pt-6 max-w-lg">
                        <div>
                          <p className="text-sm sm:text-base font-bold text-slate-950">Zero instalação</p>
                          <p className="mt-0.5 text-xs text-slate-500">Só subir o .zip das notas</p>
                        </div>
                        <div>
                          <p className="text-sm sm:text-base font-bold text-slate-950">Em segundos</p>
                          <p className="mt-0.5 text-xs text-slate-500">acha cobranças erradas</p>
                        </div>
                        <div>
                          <p className="text-sm sm:text-base font-bold text-emerald-700">Rota inteligente</p>
                          <p className="mt-0.5 text-xs text-slate-500">evita volta de caminhão</p>
                        </div>
                      </div>
                    </motion.div>

                    {/* Right Column: Visual Interactive Before/After Card */}
                    <motion.div
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                      className="lg:col-span-6"
                    >
                          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 soft-card space-y-5">
                            {/* Top Toggle: Hoje vs Com CarbonFlow */}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <span className="text-xs font-semibold text-slate-500">
                                O que acontece quando uma entrega é recusada:
                              </span>

                                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                                  <button
                                    type="button"
                                    onClick={() => setWithCarbonFlow(false)}
                                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${!withCarbonFlow
                                        ? 'bg-white text-rose-700 shadow-xs'
                                        : 'text-slate-500 hover:text-slate-800'
                                      }`}
                                  >
                                    Hoje (No escuro)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setWithCarbonFlow(true)}
                                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${withCarbonFlow
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : 'text-slate-500 hover:text-slate-800'
                                      }`}
                                  >
                                    Com CarbonFlow
                                  </button>
                                </div>
                              </div>

                              {/* Sector Selector Pills */}
                              <div className="flex flex-wrap gap-1.5">
                                {EXAMPLES.map((item, idx) => (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => setSectorIdx(idx)}
                                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${idx === sectorIdx
                                        ? 'bg-slate-900 text-white'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                                      }`}
                                  >
                                    {item.name}
                                  </button>
                                ))}
                              </div>

                              {/* Visual Route Story Card */}
                              <motion.div
                                key={`${active.id}-${withCarbonFlow ? 'on' : 'off'}`}
                                initial={{ opacity: 0.5, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.2 }}
                                className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${withCarbonFlow
                                    ? 'border-emerald-200 bg-emerald-50/40'
                                    : 'border-rose-200 bg-rose-50/40'
                                  }`}
                              >
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-semibold text-slate-800">{active.productExample}</span>
                                      <span
                                        className={`rounded-full px-2.5 py-0.5 font-semibold ${withCarbonFlow
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-rose-100 text-rose-800'
                                          }`}
                                      >
                                        {withCarbonFlow ? 'Problema resolvido na hora' : 'Prejuízo invisível'}
                                      </span>
                                    </div>

                                          {/* Visual 3-Stop Diagram */}
                                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                            <div className="rounded-xl bg-white p-3 border border-slate-200/70">
                                              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                                                <Building2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                                <span>1. Saída</span>
                                              </div>
                                              <p className="mt-1 text-xs font-bold text-slate-900">Centro de Distribuição</p>
                                              <p className="text-[11px] text-slate-500">Carga faturada e enviada</p>
                                            </div>

                                                <div className="rounded-xl bg-white p-3 border border-slate-200/70">
                                                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-600">
                                                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                                                    <span>2. Doca do Cliente</span>
                                                  </div>
                                                  <p className="mt-1 text-xs font-bold text-slate-900">Entrega Recusada</p>
                                                  <p className="text-[11px] text-slate-500">Sobra ou divergência no pedido</p>
                                                </div>

                                                    <div
                                                      className={`rounded-xl p-3 border ${withCarbonFlow
                                                          ? 'bg-emerald-600 text-white border-emerald-700'
                                                          : 'bg-rose-600 text-white border-rose-700'
                                                        }`}
                                                    >
                                                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/85">
                                                        {withCarbonFlow ? (
                                                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                                        ) : (
                                                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                                        )}
                                                        <span>3. Destino</span>
                                                      </div>
                                                        <p className="mt-1 text-xs font-bold">
                                                          {withCarbonFlow
                                                            ? `Parceiro a ${active.localRedirectKm} km`
                                                            : `Volta ${active.returnDistanceKm} km vazio`}
                                                        </p>
                                                        <p className="text-[11px] text-white/85">
                                                          {withCarbonFlow ? 'Carga vendida na região' : 'Frete pago em dobro'}
                                                        </p>
                                                    </div>
                                                  </div>

                                                        {/* Note Check Comparison */}
                <div className="flex items-start gap-2.5 rounded-xl bg-white p-3.5 border border-slate-200/80 text-xs">
                                                        {withCarbonFlow ? (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600"
                      aria-hidden="true"
                    />
                                                        ) : (
                                                        <AlertCircle
                                                          className="h-4 w-4 shrink-0 mt-0.5 text-rose-600"
                                                          aria-hidden="true"
                                                        />
                  )}
                                                        <p data-testid="bento-hero-quote" className="text-slate-700 leading-relaxed">
                                                          {withCarbonFlow ? (
                                                            <>
                                                              <strong className="text-slate-950">Nota conferida automaticamente:</strong>{' '}
                                                              bloqueou {active.wrongChargeBrl} cobrados a mais na devolução e reaproveitou
                                                              a carga ali perto.
                                                            </>
                                                          ) : (
                                                            <>
                                                              <strong className="text-slate-950">Sem conferência automática:</strong> o
                                                              cliente emitiu a nota de devolução com {active.wrongChargeBrl} a mais e o
                                                              caminhão rodou {active.returnDistanceKm} km de volta.
                                                            </>
                                                          )}
                                                        </p>
                                                    </div>

                                                        {/* Bottom Result Numbers */}
                                                        <div className="grid grid-cols-2 gap-3 pt-1">
                                                          <div className="rounded-xl bg-white px-4 py-3 border border-slate-200/80">
                                                            <p className="text-[11px] text-slate-500">
                                                              {withCarbonFlow ? 'Economia gerada' : 'Dinheiro perdido'}
                                                            </p>
                                                            <p
                                                              className={`mt-0.5 text-xl font-extrabold ${withCarbonFlow ? 'text-emerald-700' : 'text-rose-600'
                                                                }`}
                                                            >
                                                              {withCarbonFlow ? `+ ${active.totalSavedBrl}` : `- ${active.totalSavedBrl}`}
                                                            </p>
                                                          </div>

                                                            <div className="rounded-xl bg-white px-4 py-3 border border-slate-200/80">
                                                              <p className="text-[11px] text-slate-500">
                                                                {withCarbonFlow ? 'Poluição evitada' : 'Fumaça extra desnecessária'}
                                                              </p>
                                                              <p
                                                                className={`mt-0.5 text-xl font-extrabold ${withCarbonFlow ? 'text-slate-900' : 'text-rose-600'
                                                                  }`}
                                                              >
                                                                {withCarbonFlow ? `- ${active.co2SavedKg} CO₂` : `+ ${active.co2SavedKg} CO₂`}
                                                              </p>
                                                            </div>
                                                          </div>
                                                        </motion.div>
                                                      </div>
                                                    </motion.div>
                                                  </div>
                                                </div>
                                              </section>
                                              );
}
