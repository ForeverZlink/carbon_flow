import { motion } from 'motion/react';
import { IllustratedFrame } from './IllustratedFrame';

const ROCCO_ROAD_IMAGE = '/src/assets/images/cool_bunny_road_1795568315279.jpg';

const IMPACT_FACTS = [
  {
    figure: '1/3',
    accentClass: 'text-[#EA580C]',
    label: 'de toda a comida produzida no mundo se perde antes de chegar ao prato.',
  },
  {
    figure: '2×',
    accentClass: 'text-[#111D18]',
    label: 'mais diesel queimado toda vez que um caminhão volta com a carga recusada.',
  },
  {
    figure: '100%',
    accentClass: 'text-[#15803D]',
    label: 'dos dados para resolver isso já estão parados nos XMLs fiscais das empresas.',
  },
];

export function JudgeImpactBanner() {
  return (
    <section
      aria-label="O impacto em números simples"
      className="relative py-16 sm:py-24 border-y-2 border-[#111D18] bg-white"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Graphic Novel Highway Transformation */}
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 group"
          >
            <div className="overflow-hidden rounded-2xl border-2 border-[#111D18] bg-[#F5F2E9] p-2 editorial-shadow">
              <IllustratedFrame
                src={ROCCO_ROAD_IMAGE}
                alt="Rocco de braços cruzados na estrada dividindo um caminhão soltando fumaça escura à esquerda de uma floresta densa de pinheiros verdes à direita"
                aspectClass="aspect-[16/9]"
                className="rounded-xl border border-[#111D18]"
                fallbackTitle="Da fumaça à rota limpa"
              />
            </div>
          </motion.div>

          {/* 3 Bold Editorial Stats */}
          <motion.div
            initial={{ opacity: 0, x: 16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 space-y-6"
          >
            <div className="space-y-2">
              <p className="text-sm font-extrabold text-[#EA580C]">O choque de realidade</p>
              <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-[#111D18] leading-[1.06]">
                O desperdício é invisível — até a gente acender a luz.
              </h2>
            </div>

            <div className="divide-y-2 divide-[#111D18]/12">
              {IMPACT_FACTS.map((fact) => (
                <div
                  key={fact.figure}
                  className="flex items-baseline gap-5 py-4 first:pt-1 last:pb-0"
                >
                  <span
                    className={`w-24 shrink-0 font-extrabold text-3xl sm:text-4xl tracking-tight tabular-nums ${fact.accentClass}`}
                  >
                    {fact.figure}
                  </span>
                  <p className="text-sm sm:text-base font-medium leading-relaxed text-[#111D18]/80">
                    {fact.label}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
