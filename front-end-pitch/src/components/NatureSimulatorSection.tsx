import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Play, Trees, Truck, Utensils } from 'lucide-react';
import {
  calculateNatureImpact,
  formatPtBrNumber,
  getMascotReaction,
} from '../utils/carbonCalculations';

const PRESET_STEPS = [15, 25, 40, 60];
const MASCOT_AVATAR = '/src/assets/images/cool_bunny_hero_1795568316315.jpg';

interface ComicTreeSpec {
  id: number;
  x: number;
  baseY: number;
  scale: number;
  canopyColor: string;
  shadeColor: string;
  shape: 'pine' | 'canopy';
}

const FOREST_TREES: ComicTreeSpec[] = [
  { id: 1, x: 74, baseY: 164, scale: 0.94, canopyColor: '#16A34A', shadeColor: '#15803D', shape: 'pine' },
  { id: 2, x: 146, baseY: 158, scale: 1.08, canopyColor: '#22C55E', shadeColor: '#16A34A', shape: 'canopy' },
  { id: 3, x: 220, baseY: 164, scale: 1.02, canopyColor: '#15803D', shadeColor: '#14532D', shape: 'pine' },
  { id: 4, x: 296, baseY: 156, scale: 1.15, canopyColor: '#16A34A', shadeColor: '#15803D', shape: 'pine' },
  { id: 5, x: 372, baseY: 162, scale: 0.96, canopyColor: '#22C55E', shadeColor: '#16A34A', shape: 'canopy' },
  { id: 6, x: 446, baseY: 154, scale: 1.2, canopyColor: '#15803D', shadeColor: '#14532D', shape: 'pine' },
  { id: 7, x: 522, baseY: 160, scale: 1.04, canopyColor: '#16A34A', shadeColor: '#15803D', shape: 'canopy' },
  { id: 8, x: 596, baseY: 158, scale: 1.12, canopyColor: '#22C55E', shadeColor: '#15803D', shape: 'pine' },
  { id: 9, x: 670, baseY: 164, scale: 0.94, canopyColor: '#16A34A', shadeColor: '#14532D', shape: 'canopy' },
  { id: 10, x: 742, baseY: 158, scale: 1.08, canopyColor: '#15803D', shadeColor: '#14532D', shape: 'pine' },
  { id: 11, x: 812, baseY: 163, scale: 0.96, canopyColor: '#22C55E', shadeColor: '#16A34A', shape: 'pine' },
];

export function NatureSimulatorSection() {
  const [reductionPercent, setReductionPercent] = useState(25);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  const impact = useMemo(() => calculateNatureImpact(reductionPercent), [reductionPercent]);
  const reaction = useMemo(() => getMascotReaction(reductionPercent), [reductionPercent]);

  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = window.setInterval(() => {
      setReductionPercent((prev) => {
        if (prev >= 60) {
          window.clearInterval(timer);
          setIsAutoPlaying(false);
          return 60;
        }
        return prev + 5;
      });
    }, 240);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying]);

  const handleAutoShowcase = () => {
    setReductionPercent(10);
    setIsAutoPlaying(true);
  };

  const sliderProgress = ((reductionPercent - 10) / (60 - 10)) * 100;

  return (
    <section
      id="simulador"
      className="relative py-20 sm:py-28 bg-[#0E2A1F] text-[#F5F2E9] border-y-2 border-[#111D18] overflow-hidden"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-2xl text-center space-y-4"
        >
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#FB923C]">
            Simulador ao vivo com o Rocco
          </p>
          <h2 className="text-balance text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.06]">
            Corte as devoluções. Veja a mata voltar.
          </h2>
          <p className="text-base sm:text-lg text-[#D5E3DC] leading-relaxed">
            Arraste o controle ou aperte o botão de demonstração para mostrar na hora o que acontece
            quando o frete morto sai da estrada.
          </p>
        </motion.div>

        <div className="mt-12 rounded-2xl border-2 border-[#111D18] bg-[#133528] shadow-[6px_6px_0px_#07120D] overflow-hidden">
          {/* Graphic-Novel Growing Forest Stage */}
          <div className="relative bg-gradient-to-b from-[#173E2F] via-[#123326] to-[#0D261C] px-4 pt-6 pb-2 sm:px-8">
            <svg
              viewBox="0 0 880 200"
              role="img"
              aria-label={`Floresta ilustrada exibindo ${impact.visibleTreeCount} árvores em crescimento conforme a redução de devoluções`}
              className="w-full h-auto max-h-[210px]"
            >
              {/* Bold editorial amber sun */}
              <motion.g
                animate={{ scale: [1, 1.04, 1] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '760px 44px' }}
              >
                <circle
                  cx="760"
                  cy="44"
                  r="24"
                  fill="#F97316"
                  stroke="#111D18"
                  strokeWidth="2.5"
                />
                <circle cx="754" cy="38" r="7" fill="#FDBA74" fillOpacity="0.6" />
              </motion.g>

              {/* Graphic horizon ridge */}
              <path
                d="M0,164 L130,136 L260,154 L410,126 L565,152 L715,132 L880,148 L880,200 L0,200 Z"
                fill="#0D3B2B"
                stroke="#111D18"
                strokeWidth="2"
              />

              {/* Crisp birds in flight as reduction grows */}
              {reductionPercent >= 25 && (
                <motion.g
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 0.95, x: [0, 8, 0] }}
                  transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                  stroke="#F5F2E9"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                >
                  <path d="M262 54 L272 47 L282 54" />
                  <path d="M306 42 L314 37 L322 42" />
                </motion.g>
              )}

              {reductionPercent >= 40 && (
                <motion.g
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 0.95, x: [0, -8, 0] }}
                  transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
                  stroke="#FDBA74"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                >
                  <path d="M582 56 L591 49 L600 56" />
                </motion.g>
              )}

              {/* Ink-Outlined Sprouting Comic Trees */}
              {FOREST_TREES.map((tree, idx) => {
                const isVisible = idx < impact.visibleTreeCount;
                return (
                  <motion.g
                    key={tree.id}
                    initial={false}
                    animate={{
                      scale: isVisible ? tree.scale : 0,
                      opacity: isVisible ? 1 : 0,
                    }}
                    transition={{
                      type: 'spring',
                      stiffness: 260,
                      damping: 18,
                    }}
                    style={{
                      transformOrigin: `${tree.x}px ${tree.baseY}px`,
                    }}
                  >
                    <rect
                      x={tree.x - 5}
                      y={tree.baseY - 36}
                      width="10"
                      height="38"
                      fill="#92400E"
                      stroke="#111D18"
                      strokeWidth="2.2"
                    />
                    {tree.shape === 'canopy' ? (
                      <>
                        <polygon
                          points={`${tree.x - 26},${tree.baseY - 40} ${tree.x - 16},${tree.baseY - 76} ${tree.x + 16},${tree.baseY - 76} ${tree.x + 26},${tree.baseY - 40}`}
                          fill={tree.canopyColor}
                          stroke="#111D18"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                        />
                        <polygon
                          points={`${tree.x},${tree.baseY - 76} ${tree.x + 16},${tree.baseY - 76} ${tree.x + 26},${tree.baseY - 40} ${tree.x},${tree.baseY - 40}`}
                          fill={tree.shadeColor}
                          fillOpacity="0.45"
                        />
                      </>
                    ) : (
                      <>
                        <polygon
                          points={`${tree.x},${tree.baseY - 82} ${tree.x - 28},${tree.baseY - 26} ${tree.x + 28},${tree.baseY - 26}`}
                          fill={tree.shadeColor}
                          stroke="#111D18"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                        />
                        <polygon
                          points={`${tree.x},${tree.baseY - 104} ${tree.x - 23},${tree.baseY - 46} ${tree.x + 23},${tree.baseY - 46}`}
                          fill={tree.canopyColor}
                          stroke="#111D18"
                          strokeWidth="2.4"
                          strokeLinejoin="round"
                        />
                      </>
                    )}
                  </motion.g>
                );
              })}

              {/* Foreground ground band */}
              <path
                d="M0,168 L880,164 L880,200 L0,200 Z"
                fill="#15803D"
                stroke="#111D18"
                strokeWidth="2.5"
              />
            </svg>
          </div>

          {/* Rocco Reaction Strip + Live Pitch Trigger */}
          <div className="border-t-2 border-[#111D18] bg-[#0B2219] px-6 py-4 sm:px-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <motion.img
                key={reaction.mood}
                initial={{ scale: 0.9, rotate: -3 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 16 }}
                src={MASCOT_AVATAR}
                alt="Rocco reagindo ao avanço da redução de frete morto"
                referrerPolicy="no-referrer"
                className="h-14 w-14 shrink-0 rounded-xl border-2 border-[#111D18] shadow-[2px_2px_0px_#111D18] object-cover"
              />
              <div>
                <p
                  data-testid="rocco-mood-headline"
                  className="text-sm font-extrabold text-[#FB923C]"
                >
                  {reaction.headline}
                </p>
                <p className="text-xs sm:text-sm text-[#E5EDE8] leading-relaxed">
                  {reaction.speech}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAutoShowcase}
              disabled={isAutoPlaying}
              className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#111D18] bg-[#F97316] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#111D18] shadow-[3px_3px_0px_#111D18] transition-all hover:bg-[#FB923C] hover:-translate-y-0.5 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{isAutoPlaying ? 'Reflorestando...' : 'Animar ao vivo'}</span>
            </button>
          </div>

          {/* Simple Slider Control */}
          <div className="p-6 sm:p-8 space-y-5 border-t-2 border-[#111D18]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label
                htmlFor="nature-reduction-slider"
                className="text-xl sm:text-2xl font-extrabold text-white"
              >
                Se reduzirmos as devoluções em{' '}
                <span data-testid="sim-percent" className="text-[#FB923C] tabular-nums">
                  {reductionPercent}%
                </span>
              </label>

              <div className="flex items-center gap-2">
                {PRESET_STEPS.map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setReductionPercent(step);
                    }}
                    className={`rounded-lg border-2 border-[#111D18] px-3 py-1.5 text-xs font-extrabold tabular-nums transition-all cursor-pointer ${
                      reductionPercent === step
                        ? 'bg-[#F97316] text-[#111D18] shadow-[2px_2px_0px_#111D18]'
                        : 'bg-[#0B2219] text-[#E5EDE8] hover:bg-[#194736]'
                    }`}
                  >
                    {step}%
                  </button>
                ))}
              </div>
            </div>

            <div>
              <input
                id="nature-reduction-slider"
                type="range"
                min={10}
                max={60}
                step={5}
                value={reductionPercent}
                onChange={(e) => {
                  setIsAutoPlaying(false);
                  setReductionPercent(Number(e.target.value));
                }}
                aria-label="Percentual de redução de devoluções"
                className="nature-slider w-full"
                style={{
                  background: `linear-gradient(to right, #F97316 0%, #F97316 ${sliderProgress}%, rgba(245,242,233,0.18) ${sliderProgress}%, rgba(245,242,233,0.18) 100%)`,
                  height: '10px',
                  borderRadius: '4px',
                }}
              />
              <div className="mt-2.5 flex justify-between text-xs font-bold text-[#B8CEC3] tabular-nums">
                <span>10%</span>
                <span>25%</span>
                <span>40%</span>
                <span>60%</span>
              </div>
            </div>
          </div>

          {/* 3 Bold Human Impact Cards */}
          <div className="grid grid-cols-1 divide-y-2 divide-[#111D18] md:grid-cols-3 md:divide-y-0 md:divide-x-2 border-t-2 border-[#111D18] bg-[#0B2219]">
            <div className="p-6 sm:p-8 flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#111D18] bg-[#15803D] text-white shadow-[2px_2px_0px_#111D18]">
                <Trees className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p
                  data-testid="sim-trees"
                  className="text-3xl font-extrabold text-[#4ADE80] tabular-nums"
                >
                  {formatPtBrNumber(impact.treesPreserved)}
                </p>
                <p className="mt-1 text-sm font-bold text-white">Árvores preservadas</p>
                <p className="mt-0.5 text-xs text-[#C6D9CF]">
                  Equivalente anual em absorção de carbono
                </p>
              </div>
            </div>

            <div className="p-6 sm:p-8 flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#111D18] bg-[#EA580C] text-white shadow-[2px_2px_0px_#111D18]">
                <Utensils className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p
                  data-testid="sim-meals"
                  className="text-3xl font-extrabold text-[#FB923C] tabular-nums"
                >
                  {formatPtBrNumber(impact.mealsSaved)}
                </p>
                <p className="mt-1 text-sm font-bold text-white">Refeições salvas</p>
                <p className="mt-0.5 text-xs text-[#C6D9CF]">
                  Alimentos que deixam de ir para o lixo
                </p>
              </div>
            </div>

            <div className="p-6 sm:p-8 flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#111D18] bg-[#F5F2E9] text-[#111D18] shadow-[2px_2px_0px_#111D18]">
                <Truck className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p
                  data-testid="sim-trips"
                  className="text-3xl font-extrabold text-white tabular-nums"
                >
                  {formatPtBrNumber(impact.emptyTripsAvoided)}
                </p>
                <p className="mt-1 text-sm font-bold text-white">Viagens vazias evitadas</p>
                <p className="mt-0.5 text-xs text-[#C6D9CF]">
                  Menos diesel queimado à toa nas rodovias
                </p>
              </div>
            </div>
          </div>

          <div className="border-t-2 border-[#111D18] bg-[#081A13] px-6 py-3.5 text-center text-xs text-[#A3BDB0]">
            *Valores ilustrativos para apresentação visual do projeto CarbonEngine.
          </div>
        </div>
      </div>
    </section>
  );
}
