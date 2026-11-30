import { motion } from 'motion/react';
import { Check, Minus } from 'lucide-react';

const ECONOMIC_FACTS = [
  {
    figure: '4%–8%',
    label:
      'da receita bruta em cadeias B2B de alto giro sofre atrito com devoluções parciais, recusas em doca ou avarias comerciais.',
  },
  {
    figure: '2,1×',
    label:
      'é o custo médio de trazer um lote recusado de volta ao CD quando somados frete retorno, reprocessamento, armazenagem e perda de valor.',
  },
  {
    figure: '100%',
    label:
      'das evidências fiscais e logísticas para estancar esse vazamento já existem dentro dos XMLs obrigatórios (NF-e 55 e CT-e 57).',
  },
];

const COMPARISON_ROWS = [
  {
    dimension: 'Auditoria de devoluções',
    legacy: 'Amostragem manual em planilhas dias após o fechamento contábil',
    modern: '100% dos itens cruzados em segundos contra a NF-e de venda original',
  },
  {
    dimension: 'Unidades e descontos',
    legacy: 'ERP aceita devolução em CX pelo preço cheio ou ignora desconto rateado',
    modern: 'Conversão simétrica (CX/FD/UN/KG) e trava automática de excesso (R04/R06)',
  },
  {
    dimension: 'Recusa física na doca',
    legacy: 'Caminhão retorna ao CD queimando diesel dobrado e depreciando o estoque',
    modern: 'Cálculo imediato de praça secundária em raio isócrono sem frete morto',
  },
  {
    dimension: 'Relatório de Escopo 3',
    legacy: 'Médias anuais genéricas sem rastreabilidade documental por viagem',
    modern: 'Ledger auditável por operação ancorado na chave SEFAZ de 44 dígitos',
  },
];

export function JudgeImpactBanner() {
  return (
    <section
      id="problema"
      aria-label="Economia do problema de logística reversa"
      className="relative py-20 sm:py-28 bg-white border-b border-slate-900/10"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-12 items-start">
          {/* Left: Problem Thesis + Economic Multipliers */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 space-y-6"
          >
            <div className="space-y-3">
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-emerald-700">
                01 · O Problema Econômico
              </p>
              <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-[1.1]">
                O ERP registra que a nota entrou. Ele não audita se a devolução era justa.
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-slate-600">
                Na operação real entre indústria, distribuidor e grande varejo, milhares de notas de
                retorno entram todo mês com divergência de embalagem, preço cheio sem abatimento
                comercial ou quantidades fracionadas que superam a venda original.
              </p>
            </div>

            <div className="divide-y divide-slate-900/10 border-t border-slate-900/10">
              {ECONOMIC_FACTS.map((fact) => (
                <div key={fact.figure} className="flex items-baseline gap-5 py-4">
                  <span className="w-24 shrink-0 font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950">
                    {fact.figure}
                  </span>
                  <p className="text-sm leading-relaxed text-slate-600">{fact.label}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right: Operational Comparison Matrix */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7"
          >
            <div className="overflow-hidden rounded-2xl border border-slate-900/12 bg-[#F7F6F2]">
              <div className="border-b border-slate-900/10 bg-white px-5 py-4 sm:px-6 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-950">
                    Comparativo Operacional · Logística Reversa B2B
                  </h3>
                  <p className="text-xs text-slate-500">
                    Como a mesma devolução é tratada hoje vs. motor determinístico CarbonFlow
                  </p>
                </div>
                <span className="hidden sm:inline-block font-mono text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-700/20 px-2.5 py-1 rounded-md">
                  Time-to-Value &lt; 5 min
                </span>
              </div>

              <div className="divide-y divide-slate-900/10">
                {COMPARISON_ROWS.map((row) => (
                  <div
                    key={row.dimension}
                    className="p-5 sm:px-6 space-y-3 bg-[#F7F6F2] hover:bg-white/70 transition-colors"
                  >
                    <p className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-800">
                      {row.dimension}
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="flex items-start gap-2.5 rounded-lg border border-slate-900/8 bg-white/80 p-3">
                        <Minus
                          className="h-4 w-4 shrink-0 mt-0.5 text-slate-400"
                          aria-hidden="true"
                        />
                        <div>
                          <span className="block text-[10px] font-mono uppercase tracking-wider text-slate-400">
                            Fluxo Convencional
                          </span>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            {row.legacy}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5 rounded-lg border border-emerald-700/25 bg-emerald-950/[0.03] p-3">
                        <Check
                          className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700"
                          aria-hidden="true"
                        />
                        <div>
                          <span className="block text-[10px] font-mono uppercase tracking-wider text-emerald-800 font-semibold">
                            Com CarbonFlow
                          </span>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-900 font-medium">
                            {row.modern}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
