import { motion } from 'motion/react';
import { IllustratedFrame } from './IllustratedFrame';

const CAUSE_STORIES = [
  {
    id: 'fome',
    kicker: '01 · Combate à fome',
    title: 'Comida boa não pode apodrecer no baú',
    description:
      'Toneladas de alimentos frescos perdem a validade quando uma entrega é recusada. Mostrar onde isso acontece evita o descarte antes que seja tarde.',
    image: '/src/assets/images/cartoon_food_impact_1795386848755.jpg',
    alt: 'Ilustração em cartoon de caixas de frutas frescas, pães e verduras sendo preservadas para alimentação',
    accentClass: 'text-[#EA580C]',
  },
  {
    id: 'arvores',
    kicker: '02 · Florestas de pé',
    title: 'Menos fumaça no céu, mais mata viva',
    description:
      'Diesel queimado em viagem perdida só aumenta a poluição sem entregar nada. Cortar o frete morto equivale a preservar florestas inteiras.',
    image: '/src/assets/images/cartoon_forest_trees_1795386847150.jpg',
    alt: 'Ilustração em cartoon de floresta verde vibrante transformando fumaça cinza em ar limpo',
    accentClass: 'text-[#15803D]',
  },
  {
    id: 'frete-morto',
    kicker: '03 · Fim do frete morto',
    title: 'Chega de caminhão rodando ida e volta à toa',
    description:
      'Quando a carga volta, a empresa paga o frete em dobro e o planeta paga com carbono extra. O CarbonEngine aponta exatamente qual rota corrigir.',
    image: '/src/assets/images/cartoon_dead_freight_1795386848753.jpg',
    alt: 'Ilustração em cartoon contrastando uma estrada cinzenta com fumaça virando uma rota limpa cercada de verde',
    accentClass: 'text-[#111D18]',
  },
];

export function CauseSection() {
  return (
    <section id="causa" className="relative py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-3xl space-y-3"
        >
          <p className="text-sm font-extrabold text-[#15803D]">Por que isso importa</p>
          <h2 className="text-balance text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111D18] leading-[1.06]">
            Quando um caminhão volta com a carga, o prejuízo bate três vezes.
          </h2>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-3">
          {CAUSE_STORIES.map((story, idx) => (
            <motion.article
              key={story.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -5 }}
              className="group flex flex-col overflow-hidden rounded-2xl border-2 border-[#111D18] bg-white editorial-shadow-sm"
            >
              <div className="border-b-2 border-[#111D18]">
                <IllustratedFrame
                  src={story.image}
                  alt={story.alt}
                  aspectClass="aspect-[4/3]"
                  fallbackTitle={story.title}
                />
              </div>

              <div className="flex flex-1 flex-col p-6 space-y-2.5">
                <p className={`text-xs font-extrabold tracking-wide ${story.accentClass}`}>
                  {story.kicker}
                </p>
                <h3 className="text-xl font-extrabold text-[#111D18] leading-snug">
                  {story.title}
                </h3>
                <p className="text-sm sm:text-base leading-relaxed text-[#111D18]/75">
                  {story.description}
                </p>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
