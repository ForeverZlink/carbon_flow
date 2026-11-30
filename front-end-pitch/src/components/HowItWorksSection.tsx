import { motion } from 'motion/react';
import { CheckCircle2, FolderUp, MapPinned, ShieldAlert } from 'lucide-react';

const STEPS = [
  {
    step: 'Passo 1',
    title: 'Envie as notas fiscais',
    description:
      'Basta arrastar um arquivo .zip com as notas do mês. Não precisa instalar nada nem mexer no sistema atual da empresa.',
    icon: FolderUp,
    preview: (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 p-4 text-center space-y-1.5">
        <p className="text-xs font-bold text-slate-800">notas_do_mes.zip</p>
        <p className="text-[11px] text-slate-500">Vendas, devoluções e fretes lidos na hora</p>
        <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
          Zero integração demorada
        </span>
      </div>
    ),
  },
  {
    step: 'Passo 2',
    title: 'Veja cada erro mastigado',
    description:
      'O sistema cruza quem comprou, quanto devolveu e quanto cobrou — separando em 1 clique tudo que tem cobrança indevida.',
    icon: ShieldAlert,
    preview: (
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 space-y-2">
        <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs border border-rose-200">
          <span className="font-semibold text-slate-800">Nota #9011</span>
          <span className="font-bold text-rose-600">Cobrou R$ 4.820 a mais</span>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs border border-slate-200/70">
          <span className="font-medium text-slate-600">Nota #9012</span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Conferida
          </span>
        </div>
      </div>
    ),
  },
  {
    step: 'Passo 3',
    title: 'Redirecione a carga no mapa',
    description:
      'Se uma entrega for recusada, o mapa sugere compradores ou parceiros próximos para reaproveitar a carga sem voltar ao galpão.',
    icon: MapPinned,
    preview: (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-emerald-950">3 destinos próximos encontrados</span>
          <span className="font-bold text-emerald-700">14 km</span>
        </div>
        <div className="rounded-lg bg-white px-3 py-2 text-[11px] text-slate-600 border border-emerald-200/60">
          Economia de <strong className="text-slate-900">306 km de estrada</strong> e menos CO₂
          comprovado
        </div>
      </div>
    ),
  },
];

export function HowItWorksSection() {
  return (
            <section id="como-funciona" className="relative py-20 sm:py-28 bg-white">
              <div className="mx-auto max-w-6xl px-4 sm:px-6">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="mx-auto max-w-2xl text-center space-y-3"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Como Funciona
                  </p>
                    <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-tight">
                      Três passos simples. Resultado no primeiro dia.
                    </h2>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                        Enquanto outros softwares levam meses para implantar, o CarbonFlow entrega respostas em
                        minutos usando arquivos que a empresa já guarda.
                      </p>
                </motion.div>

                              <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-3">
                                {STEPS.map((item, idx) => {
                                  const Icon = item.icon;
                                  return (
                                    <motion.div
                                      key={item.step}
                                      initial={{ opacity: 0, y: 18 }}
                                      whileInView={{ opacity: 1, y: 0 }}
                                      viewport={{ once: true, amount: 0.2 }}
                                      transition={{ duration: 0.4, delay: idx * 0.07, ease: [0.16, 1, 0.3, 1] }}
                                      className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-6 soft-card space-y-6"
                                    >
                                      <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">
                                            {item.step}
                                          </span>
                                          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-emerald-400">
                                            <Icon className="h-5 w-5" aria-hidden="true" />
                                          </div>
                                        </div>

                                          <h3 className="text-xl font-bold text-slate-950">{item.title}</h3>
                                          <p className="text-sm leading-relaxed text-slate-600">{item.description}</p>
                                        </div>

                                  { item.preview }
              </motion.div>
                              );
          })}
                            </div>
                          </div>
                        </section>
                      );
                    }
