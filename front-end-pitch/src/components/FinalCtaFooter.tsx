import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { CarbonLogo } from './CarbonLogo';
import { IllustratedFrame } from './IllustratedFrame';

interface FinalCtaFooterProps {
  onOpenStory: () => void;
}

const FINALE_MASCOT = '/src/assets/images/cool_bunny_finale_1795568316654.jpg';

export function FinalCtaFooter({ onOpenStory }: FinalCtaFooterProps) {
  return (
    <>
      {/* Bold Closing Pitch Poster starring Rocco */}
      <section id="futuro" className="relative py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden rounded-2xl border-2 border-[#111D18] bg-white editorial-shadow"
          >
            <div className="grid grid-cols-1 items-center gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:p-12">
              <div className="lg:col-span-7 space-y-5">
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#EA580C]">
                  Futuro sem desperdício · Impacto direto
                </p>
                <h2 className="text-balance text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#111D18] leading-[1.04]">
                  Chega de caminhão rodando à toa e comida indo pro lixo.
                </h2>
                <p className="text-base sm:text-lg text-[#30423B] max-w-xl leading-relaxed">
                  Com o CarbonEngine e o Rocco, os XMLs fiscais que já estão parados na empresa
                  viram um mapa direto para cortar frete morto e manter a floresta de pé.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onOpenStory}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#111D18] bg-[#15803D] px-6 py-3.5 text-sm sm:text-base font-extrabold text-white shadow-[4px_4px_0px_#111D18] transition-all duration-150 hover:bg-[#166534] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111D18] focus-visible:ring-offset-2 whitespace-nowrap cursor-pointer"
                  >
                    <span>Abrir Apresentação com o Rocco</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 group">
                <div className="overflow-hidden rounded-2xl border-2 border-[#111D18] bg-[#F5F2E9] p-2.5 editorial-shadow-sm">
                  <IllustratedFrame
                    src={FINALE_MASCOT}
                    alt="Rocco de braços cruzados com expressão confiante ao lado de uma árvore jovem e caixas de alimentos frescos sob um sol geométrico"
                    aspectClass="aspect-square"
                    className="rounded-xl border border-[#111D18]"
                    fallbackTitle="Rocco celebrando o fim do frete morto"
                  />
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Clean Print-Editorial Footer */}
      <footer className="border-t-2 border-[#111D18] bg-[#EBE7DB] py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <a
                href="#inicio"
                className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#111D18]"
              >
                <CarbonLogo className="h-7 w-7" />
                <span>CarbonEngine</span>
              </a>
              <p className="text-sm text-[#30423B] max-w-md">
                Menos frete morto, menos desperdício de alimentos e mais natureza preservada a
                partir dos seus XMLs fiscais.
              </p>
            </div>

            <nav
              aria-label="Links do rodapé"
              className="flex flex-wrap items-center gap-6 text-sm font-bold text-[#30423B]"
            >
              <a href="#causa" className="hover:text-[#111D18] transition-colors">
                A Causa
              </a>
              <a href="#como-funciona" className="hover:text-[#111D18] transition-colors">
                Como Funciona
              </a>
              <a href="#simulador" className="hover:text-[#111D18] transition-colors">
                Simulador
              </a>
              <a href="#futuro" className="hover:text-[#111D18] transition-colors">
                Futuro Verde
              </a>
            </nav>
          </div>

          <div className="mt-8 border-t border-[#111D18]/20 pt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs font-medium text-[#465952]">
            <p>© {new Date().getFullYear()} CarbonEngine · Projeto ClimateTech &amp; Impacto Ambiental.</p>
            <p>Conteúdo e estimativas exclusivamente ilustrativos para apresentação do projeto.</p>
          </div>
        </div>
      </footer>
    </>
  );
}
