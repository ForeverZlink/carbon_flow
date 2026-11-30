import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { CarbonLogo } from './CarbonLogo';

interface FinalCtaFooterProps {
  onOpenStory: () => void;
}

const APP_DEMO_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_APP_URL ??
  'http://localhost:5173';

export function FinalCtaFooter({ onOpenStory }: FinalCtaFooterProps) {
  return (
    <>
          <section className="relative pb-20 sm:pb-28 bg-white">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-3xl border border-slate-200/90 bg-slate-50 px-6 py-12 sm:px-12 sm:py-16 text-center space-y-6 soft-card"
              >
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Pronto para Testar
                    </p>
                    <h2 className="mx-auto max-w-2xl text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-tight">
                      Transforme arquivos esquecidos em economia real e rotas mais limpas.
                    </h2>
                    <p className="mx-auto max-w-xl text-sm sm:text-base text-slate-600 leading-relaxed">
                      Sem projetos longos de TI e sem planilhas manuais. Veja a plataforma analisando um
                      lote completo de demonstração em tempo real.
                    </p>

                      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <a
                          href={APP_DEMO_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-950 px-6 py-3.5 text-sm font-semibold text-white transition-all hover:bg-slate-800 hover:-translate-y-0.5"
                        >
                          <span>Abrir Plataforma de Demonstração</span>
                          <ArrowUpRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        </a>

                    <button
                      type="button"
                      onClick={onOpenStory}
                      className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
                    >
                      Rever resumo em 1 minuto
                    </button>
                  </div>
              </motion.div>
            </div>
          </section>

                <footer className="border-t border-slate-200/80 bg-white py-10">
                  <div className="mx-auto max-w-6xl px-4 sm:px-6">
                    <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                      <a
                        href="#inicio"
                        className="inline-flex items-center gap-2.5 text-base font-extrabold tracking-tight text-slate-950"
                      >
                        <CarbonLogo className="h-6 w-6" />
                        <span>CarbonFlow</span>
                      </a>

                      <nav
                        aria-label="Links do rodapé"
                        className="flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-500"
                      >
                        <a href="#problema" className="hover:text-slate-950 transition-colors">
                          O Problema
                        </a>
                          <a href="#como-funciona" className="hover:text-slate-950 transition-colors">
                            Como Funciona
                          </a>
                          <a href="#setores" className="hover:text-slate-950 transition-colors">
                            Onde Atua
                          </a>
                          <a href="#simulador" className="hover:text-slate-950 transition-colors">
                            Simulador
                          </a>
                      </nav>
                    </div>

                      <div className="mt-8 border-t border-slate-100 pt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-[11px] text-slate-400">
                        <p>© {new Date().getFullYear()} CarbonFlow · Logística Inteligente &amp; Impacto Ambiental.</p>
                        <p>Dados demonstrativos 100% sintéticos e anonimizados.</p>
                      </div>
                    </div>
                </footer>
              </>
              );
}
