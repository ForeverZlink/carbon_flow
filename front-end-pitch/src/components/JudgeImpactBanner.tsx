import { motion } from 'motion/react';
import { AlertTriangle, FileSearch, RotateCcw } from 'lucide-react';

export function JudgeImpactBanner() {
  return (
    <section
      id="problema"
      aria-label="Por que as empresas perdem dinheiro com devoluções"
      className="relative py-20 sm:py-28 bg-slate-50/80 border-y border-slate-200/70"
    >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto max-w-2xl text-center space-y-3"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                O Problema Invisível
              </p>
              <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-tight">
                Quando uma entrega volta, a empresa perde três vezes sem perceber.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Os sistemas tradicionais apenas registram que a mercadoria voltou — mas não conferem se
                a conta fecha nem ajudam a salvar a viagem.
              </p>
            </motion.div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Bento Card 1: Wrong Return Pricing */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 soft-card space-y-6"
              >
                    {/* Visual Mini UI */}
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500">Preço vendido na ida</span>
                        <span className="font-semibold text-slate-800">R$ 18,00 / un.</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-rose-50 border border-rose-200/80 px-3 py-2 text-xs">
                        <span className="font-medium text-rose-800">Cobrado na devolução</span>
                        <span className="font-bold text-rose-700">R$ 24,00 / un.</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-600">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Diferença passa despercebida no mês</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-lg font-bold text-slate-950">
                        1. Cobranças erradas na devolução
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-600">
                        Clientes devolvem produtos cobrando valores cheios sem desconto ou quantidades acima
                        do que compraram. Na correria, ninguém confere nota por nota.
                      </p>
                    </div>
                  </motion.div>

                          {/* Bento Card 2: Dead Freight */}
                          <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.2 }}
                            transition={{ duration: 0.4, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                            className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 soft-card space-y-6"
                          >
                            {/* Visual Mini UI */}
                            <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 space-y-3">
                              <div className="space-y-1">
                                <div className="flex justify-between text-[11px] text-slate-500">
                                  <span>Viagem de ida (entrega)</span>
                                  <span>320 km</span>
                                </div>
                                <div className="h-2 rounded-full bg-slate-300" />
                              </div>
                              <div className="space-y-1">
                                <div className="flex justify-between text-[11px] font-medium text-amber-700">
                                  <span className="inline-flex items-center gap-1">
                                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                    Volta com carga recusada
                                  </span>
                                  <span>+ 320 km perdidos</span>
                                </div>
                                <div className="h-2 rounded-full bg-amber-400" />
                              </div>
                              <p className="text-[11px] font-medium text-slate-600">
                                Frete pago em dobro + dobro de CO₂ emitido
                              </p>
                            </div>

                            <div className="space-y-2">
                              <h3 className="text-lg font-bold text-slate-950">
                                2. Caminhão voltando à toa (&ldquo;frete morto&rdquo;)
                              </h3>
                              <p className="text-sm leading-relaxed text-slate-600">
                                Trazer o produto recusado de volta para o galpão custa caro, desvaloriza a
                                mercadoria e queima combustível duas vezes sem gerar nenhuma venda.
                              </p>
                            </div>
                          </motion.div>

                          {/* Bento Card 3: Spreadsheet Blindness */}
                          <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.2 }}
                            transition={{ duration: 0.4, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                            className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 soft-card space-y-6"
                          >
                                  {/* Visual Mini UI */}
                                  <div className="rounded-2xl bg-slate-50 border border-slate-200/70 p-4 space-y-2.5">
                                    <div className="flex items-center justify-between rounded-xl bg-white border border-slate-200/80 px-3 py-2 text-xs">
                                      <span className="text-slate-600">Milhares de notas fiscais/mês</span>
                                      <span className="text-[11px] font-semibold text-slate-400">Paradas</span>
                                    </div>
                                    <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
                                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                                        <FileSearch className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                        Leitura automática CarbonFlow
                                      </span>
                                      <span className="font-bold text-emerald-700">2 seg</span>
                                    </div>
                                    <p className="text-[11px] font-medium text-emerald-700">
                                      Dados reais que toda empresa brasileira já possui
                                    </p>
                                  </div>

                                  <div className="space-y-2">
                                    <h3 className="text-lg font-bold text-slate-950">
                                      3. A solução já está nas notas da empresa
                                    </h3>
                                    <p className="text-sm leading-relaxed text-slate-600">
                                      Toda venda, devolução e frete gera uma nota fiscal eletrônica. Só faltava uma
                                      ferramenta simples que lesse tudo isso sozinha e mostrasse onde agir.
                                    </p>
                                  </div>
                                </motion.div>
                              </div>
                            </div>
                          </section>
                          );
}
