import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowRight, MessageSquare } from 'lucide-react';
import { IllustratedFrame } from './IllustratedFrame';

interface HeroSectionProps {
  onOpenStory: () => void;
}

const ROCCO_HERO_IMAGE = '/src/assets/images/cool_bunny_hero_1795568316315.jpg';

const ROCCO_QUOTES = [
  'Eu sou o Rocco. Eu caço frete morto e comida desperdiçada direto nos XMLs — sem enrolação.',
  'Caminhão voltou com a carga? Dobrou o diesel, dobrou a fumaça e jogou comida fora. A gente corta isso na raiz.',
  'Chega de planilha infinita. Um clique no arquivo fiscal e o gargalo aparece na hora.',
];

export function HeroSection({ onOpenStory }: HeroSectionProps) {
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [bumpKey, setBumpKey] = useState(0);

  const handleTalkToRocco = () => {
    setQuoteIndex((prev) => (prev + 1) % ROCCO_QUOTES.length);
    setBumpKey((prev) => prev + 1);
  };

  return (
    <section id="inicio" className="relative overflow-hidden pt-24 pb-16 sm:pt-28 sm:pb-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Bold Editorial Pitch Headline */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 space-y-6"
          >
            <p className="text-sm font-extrabold tracking-wide text-[#EA580C]">
              CarbonEngine · Logística Limpa, Sem Desperdício
            </p>

            <h1
              className="text-balance font-extrabold tracking-tight text-[#111D18] leading-[1.02]"
              style={{ fontSize: 'clamp(2.5rem, 5vw, 4.35rem)' }}
            >
              Comida no prato. Zero caminhão rodando à toa.
            </h1>

            <p className="max-w-xl text-base sm:text-xl leading-relaxed text-[#111D18]/80 font-medium">
              A gente pega as notas fiscais (XML) que já existem na empresa e transforma em mapa
              direto contra o desperdício de alimentos, o frete morto e a poluição.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={onOpenStory}
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#111D18] bg-[#15803D] px-6 py-3.5 text-sm sm:text-base font-bold text-white shadow-[4px_4px_0px_#111D18] transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 whitespace-nowrap cursor-pointer"
              >
                <span>Ver Apresentação</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <a
                href="#simulador"
                className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#111D18] bg-white px-6 py-3.5 text-sm sm:text-base font-bold text-[#111D18] shadow-[4px_4px_0px_#111D18] transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 whitespace-nowrap"
              >
                <span>Simular ao vivo</span>
                <ArrowDown className="h-4 w-4 text-[#EA580C]" aria-hidden="true" />
              </a>
            </div>

            {/* Punchy 3-pillar proof strip */}
            <div className="grid grid-cols-3 gap-4 border-t-2 border-[#111D18]/15 pt-6 max-w-xl">
              <div>
                <p className="text-base sm:text-lg font-extrabold text-[#111D18]">Segundos</p>
                <p className="text-xs font-medium text-[#111D18]/70">Leitura direta do XML</p>
              </div>
              <div>
                <p className="text-base sm:text-lg font-extrabold text-[#15803D]">Sem planilha</p>
                <p className="text-xs font-medium text-[#111D18]/70">Direto ao gargalo</p>
              </div>
              <div>
                <p className="text-base sm:text-lg font-extrabold text-[#EA580C]">Impacto real</p>
                <p className="text-xs font-medium text-[#111D18]/70">Comida e floresta viva</p>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Editorial Graphic-Novel Poster Spotlight of Rocco */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5"
          >
            <div className="group rounded-2xl border-2 border-[#111D18] bg-white p-3 editorial-shadow">
              <motion.div
                key={bumpKey}
                animate={
                  bumpKey > 0
                    ? { y: [0, -8, 0], rotate: [0, -1, 1, 0] }
                    : { y: 0 }
                }
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              >
                <IllustratedFrame
                  src={ROCCO_HERO_IMAGE}
                  alt="Rocco, o coelho mascote do CarbonEngine, em traço de graphic novel usando jaqueta verde-floresta e óculos táticos, carregando uma caixa de hortifruti frescos no ombro"
                  aspectClass="aspect-square"
                  className="rounded-xl border-2 border-[#111D18]"
                  fallbackTitle="Rocco — CarbonEngine"
                  priority
                />
              </motion.div>

              {/* Editorial Dialogue Box */}
              <div className="mt-3 rounded-xl border-2 border-[#111D18] bg-[#F5F2E9] p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <MessageSquare
                    className="h-4 w-4 shrink-0 mt-1 text-[#EA580C]"
                    aria-hidden="true"
                  />
                  <motion.p
                    key={quoteIndex}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    data-testid="bento-hero-quote"
                    className="text-sm font-semibold leading-relaxed text-[#111D18]"
                  >
                    “{ROCCO_QUOTES[quoteIndex]}”
                  </motion.p>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-[#111D18]/15">
                  <span className="text-xs font-extrabold text-[#15803D]">
                    Rocco · Caçador de Frete Morto
                  </span>
                  <button
                    type="button"
                    onClick={handleTalkToRocco}
                    className="rounded-lg border-2 border-[#111D18] bg-[#F97316] px-3 py-1 text-xs font-extrabold text-white transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111D18] whitespace-nowrap cursor-pointer"
                  >
                    Ouvir o Rocco →
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
