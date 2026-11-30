import { motion } from 'motion/react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { CarbonLogo } from './CarbonLogo';

interface FinalCtaFooterProps {
  onOpenStory: () => void;
}

const APP_DEMO_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_APP_URL ??
  'http://localhost:5173';

const COMMERCIAL_PILLARS = [
  {
    title: 'Diagnóstico Retroativo sem Custo de TI',
    detail:
      'Suba os XMLs dos últimos 90 dias em um único .ZIP e identifique em minutos o passivo oculto de devoluções e fretes improdutivos.',
  },
  {
    title: 'SaaS por Volume + Performance',
    detail:
      'Assinatura previsível por faixa de documentos processados, pagando-se integralmente já nas primeiras glosas indevidas bloqueadas.',
  },
  {
    title: 'Pronto para Auditoria Financeira e ESG',
    detail:
      'Relatórios exportáveis com memória de cálculo determinística para controladoria fiscal, jurídico e relatórios climáticos corporativos.',
  },
];

export function FinalCtaFooter({ onOpenStory }: FinalCtaFooterProps) {
  return (
    <>
      <section id="modelo" className="relative py-20 sm:py-28 bg-[#F7F6F2]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden rounded-2xl border border-slate-900/15 bg-white p-6 sm:p-10 lg:p-12 shadow-xs"
          >
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-center">
              <div className="lg:col-span-6 space-y-5">
                <p className="font-mono text-xs font-semibold uppercase tracking-widest text-emerald-700">
                  05 · Adoção e Modelo Comercial
                </p>
                <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-[1.08]">
                  Comece pelo dado fiscal que sua empresa já tem hoje.
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                  Não é preciso trocar de ERP, instalar sensores proprietários na frota nem parar a
                  operação. Um único lote de XMLs revela onde sua logística reversa está perdendo
                  dinheiro e emitindo carbono desnecessário.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <a
                    href={APP_DEMO_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                  >
                    <span>Testar Plataforma com Lote Demo</span>
                    <ArrowUpRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  </a>

                  <button
                    type="button"
                    onClick={onOpenStory}
                    className="inline-flex items-center justify-center rounded-lg border border-slate-900/20 bg-[#F7F6F2] px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
                  >
                    Abrir Resumo Executivo
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3">
                {COMMERCIAL_PILLARS.map((pillar) => (
                  <div
                    key={pillar.title}
                    className="flex items-start gap-3 rounded-xl border border-slate-900/10 bg-[#F7F6F2] p-4"
                  >
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-slate-950">{pillar.title}</h3>
                      <p className="text-xs leading-relaxed text-slate-600">{pillar.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <footer className="border-t border-slate-900/10 bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5">
              <a
                href="#inicio"
                className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-slate-950"
              >
                <CarbonLogo className="h-6 w-6" />
                <span>CarbonFlow</span>
              </a>
              <p className="text-xs text-slate-500 max-w-md">
                Inteligência fiscal, auditoria de devoluções B2B e contabilidade auditável de Escopo
                3 a partir de documentos eletrônicos SEFAZ.
              </p>
            </div>

            <nav
              aria-label="Links do rodapé"
              className="flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-600"
            >
              <a href="#problema" className="hover:text-slate-950 transition-colors">
                O Problema
              </a>
              <a href="#arquitetura" className="hover:text-slate-950 transition-colors">
                Produto
              </a>
              <a href="#setores" className="hover:text-slate-950 transition-colors">
                Setores
              </a>
              <a href="#simulador" className="hover:text-slate-950 transition-colors">
                Calculadora de ROI
              </a>
            </nav>
          </div>

          <div className="mt-8 border-t border-slate-900/10 pt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-[11px] text-slate-500">
            <p>© {new Date().getFullYear()} CarbonFlow · Engenharia Fiscal, Supply Chain &amp; Escopo 3.</p>
            <p>Dados operacionais e simulações paramétricas com finalidade demonstrativa (LGPD Compliant).</p>
          </div>
        </div>
      </footer>
    </>
  );
}
