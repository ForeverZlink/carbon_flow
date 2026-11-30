import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, CheckCircle2, X } from 'lucide-react';
import { CarbonLogo } from './CarbonLogo';

interface ProjectStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const APP_DEMO_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_APP_URL ??
  'http://localhost:5173';

const PITCH_CARDS = [
  {
      step: '1 de 4 · A Dor Real',
      title: 'Empresas perdem milhões todo ano quando uma entrega volta',
      summary:
      'Sempre que um cliente recusa ou devolve mercadorias, acontecem dois problemas invisíveis: erros de valor nas notas de devolução e caminhões voltando centenas de quilômetros sem necessidade.',
      highlights: [
        'Acontece todos os dias no varejo, indústria, saúde e alimentos',
        'Conferir milhares de notas fiscais na mão é humanamente impossível',
      ],
  },
  {
      step: '2 de 4 · A Grande Sacada',
      title: 'Não precisa instalar nada: a resposta já está nas notas fiscais',
      summary:
      'Em vez de exigir meses de projeto de TI para integrar sistemas antigos, o CarbonFlow lê direto o arquivo .zip das notas fiscais que toda empresa brasileira já emite por lei.',
      highlights: [
        'Em segundos, aponta quem cobrou errado ou devolveu acima do combinado',
        'Já entrega o documento de contestação pronto em 1 clique',
      ],
  },
  {
      step: '3 de 4 · Impacto Duplo',
      title: 'Transforma viagem perdida em venda local e menos CO₂',
      summary:
      'Quando uma carga é recusada na entrega, o mapa mostra compradores ou centros parceiros na mesma cidade — salvando a mercadoria e evitando o diesel da volta.',
      highlights: [
        'Gera economia financeira direta já no primeiro mês de uso',
        'Comprova exatamente quanto CO₂ deixou de ser emitido em cada rota',
      ],
  },
  {
      step: '4 de 4 · Modelo de Negócio',
      title: 'Pronto para escalar como assinatura mensal (SaaS B2B)',
      summary:
      'Qualquer distribuidora ou indústria pode testar subindo as notas dos últimos 90 dias e enxergar na hora quanto dinheiro estava deixando na mesa.',
      highlights: [
        'Assinatura simples conforme o volume de notas analisadas',
        'Aplicação completa já funcionando com dados de demonstração',
      ],
  },
];

export function ProjectStoryModal({ isOpen, onClose }: ProjectStoryModalProps) {
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') {
        setSlideIndex((i) => Math.min(PITCH_CARDS.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        setSlideIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const current = PITCH_CARDS[slideIndex];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
          <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-sm font-bold text-slate-950">
                <CarbonLogo className="h-6 w-6" />
                <span>Resumo Rápido · CarbonFlow</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar resumo"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    {current.step}
                  </p>
                  <h2
                    id="story-modal-title"
                    className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-snug"
                  >
                    {current.title}
                  </h2>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-600">{current.summary}</p>
              </div>

                    <ul className="space-y-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 p-4">
                      {current.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                          {slideIndex === PITCH_CARDS.length - 1 && (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 p-4 text-white">
                              <div>
                                <p className="text-xs font-bold text-emerald-400">Quer ver funcionando na prática?</p>
                                <p className="text-xs text-slate-300">
                                  Abra o painel completo e teste em segundos.
                                </p>
                              </div>
                              <a
                                href={APP_DEMO_URL}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
                              >
                                <span>Abrir Demo ao Vivo</span>
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            </div>
                          )}

                            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                                disabled={slideIndex === 0}
                                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Anterior</span>
                              </button>

                                  <div className="flex items-center gap-1.5" aria-label="Progresso do resumo">
                                    {PITCH_CARDS.map((s, idx) => (
                                      <button
                                        key={s.step}
                                        type="button"
                                        onClick={() => setSlideIndex(idx)}
                  aria-label={`Ir para cartão ${idx + 1}`}
                                        className={`h-2 rounded-full transition-all cursor-pointer ${idx === slideIndex ? 'w-6 bg-emerald-600' : 'w-2 bg-slate-200 hover:bg-slate-300'
                                          }`}
                                      />
                                    ))}
                                  </div>

                                      {
                                        slideIndex<PITCH_CARDS.length - 1 ? (
                                          <button
                                            type="button"
                                            onClick={() => setSlideIndex((i) => Math.min(PITCH_CARDS.length - 1, i + 1))}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
                                          >
                                            <span>Próximo</span>
                                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={onClose}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
                                          >
                                            <span>Fechar</span>
                                          </button>
                                        )
                                      }
          </div>
                            </div>
                          </div>
                        </div>
                        );
}
