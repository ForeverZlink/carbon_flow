import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Leaf, X } from 'lucide-react';
import { IllustratedFrame } from './IllustratedFrame';

interface ProjectStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STORY_SLIDES = [
  {
    step: '1 de 3 · O Alerta do Rocco',
    title: 'Caminhões voltam cheios de comida perdida e fumaça extra',
    description:
      'Toda devolução gera um prejuízo silencioso: alimentos frescos estragam antes de chegar à mesa e o diesel é queimado duas vezes sem entregar valor.',
    image: '/src/assets/images/cool_bunny_road_1795568315279.jpg',
    alt: 'Rocco de braços cruzados na estrada dividindo a fumaça do frete morto de uma floresta verde e lavouras douradas',
  },
  {
    step: '2 de 3 · O Raio-X dos XMLs',
    title: 'O Rocco lê as notas fiscais e aponta o vazamento na hora',
    description:
      'Sem planilhas intermináveis: o CarbonEngine lê os arquivos XML que a empresa já guarda e mostra direto quais rotas e cargas estão dando prejuízo.',
    image: '/src/assets/images/cool_bunny_xml_1795568316884.jpg',
    alt: 'Rocco segurando prancheta enquanto notas XML se transformam em rotas limpas e árvores de pinheiro',
  },
  {
    step: '3 de 3 · Vamos Virar Esse Jogo',
    title: 'Menos desperdício, mais floresta de pé',
    description:
      'Curtiu a proposta? Deixe seu e-mail para receber o material completo do CarbonEngine e acompanhar os próximos passos do projeto.',
    image: '/src/assets/images/cool_bunny_finale_1795568316654.jpg',
    alt: 'Rocco confiante ao lado de uma árvore jovem e caixas de frutas e legumes frescos',
  },
];

export function ProjectStoryModal({ isOpen, onClose }: ProjectStoryModalProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const current = STORY_SLIDES[slideIndex];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    if (!valid) {
      setEmailError('Digite um e-mail válido para receber o material do projeto.');
      return;
    }
    setEmailError('');
    setSubmitted(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091510]/75 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border-2 border-[#111D18] bg-[#F5F2E9] shadow-[8px_8px_0px_#111D18]">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b-2 border-[#111D18] bg-white">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#111D18]">
            <Leaf className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <span>Apresentação com o Rocco</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar apresentação"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#111D18] bg-[#F5F2E9] text-[#111D18] hover:bg-[#E7E2D3] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Illustrated slide */}
        <div className="p-6 space-y-5">
          <IllustratedFrame
            src={current.image}
            alt={current.alt}
            aspectClass="aspect-[16/10]"
            className="rounded-xl border-2 border-[#111D18]"
            fallbackTitle={current.title}
          />

          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#EA580C]">
              {current.step}
            </p>
            <h2 id="story-modal-title" className="text-2xl font-extrabold text-[#111D18] leading-tight">
              {current.title}
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-[#30423B]">
              {current.description}
            </p>
          </div>

          {slideIndex === STORY_SLIDES.length - 1 && (
            <div className="pt-1">
              {submitted ? (
                <div className="flex items-center gap-3 rounded-xl border-2 border-[#111D18] bg-[#DCFCE7] p-4 text-sm font-semibold text-[#111D18]">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#15803D]" aria-hidden="true" />
                  <span>
                    Feito! O Rocco registrou <strong>{email}</strong> para enviar a apresentação
                    completa do CarbonEngine.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-2">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <label htmlFor="story-email" className="sr-only">
                      Seu e-mail
                    </label>
                    <input
                      id="story-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailError) setEmailError('');
                      }}
                      placeholder="seu@email.com.br"
                      className="flex-1 rounded-xl border-2 border-[#111D18] bg-white px-4 py-2.5 text-sm font-medium text-[#111D18] placeholder:text-[#6B7A73] focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center rounded-xl border-2 border-[#111D18] bg-[#15803D] px-5 py-2.5 text-sm font-extrabold text-white shadow-[2px_2px_0px_#111D18] hover:bg-[#166534] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Quero acompanhar
                    </button>
                  </div>
                  {emailError && (
                    <p role="alert" className="text-xs font-bold text-[#DC2626]">
                      {emailError}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Slide Navigation */}
          <div className="flex items-center justify-between pt-3 border-t-2 border-[#111D18]/15">
            <button
              type="button"
              onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
              disabled={slideIndex === 0}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold text-[#111D18] hover:bg-[#E7E2D3] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Anterior</span>
            </button>

            <div className="flex items-center gap-2" aria-label="Progresso da apresentação">
              {STORY_SLIDES.map((s, idx) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setSlideIndex(idx)}
                  aria-label={`Ir para etapa ${idx + 1}`}
                  className={`h-2.5 rounded-sm border border-[#111D18] transition-all cursor-pointer ${
                    idx === slideIndex
                      ? 'w-7 bg-[#EA580C]'
                      : 'w-2.5 bg-white hover:bg-[#E7E2D3]'
                  }`}
                />
              ))}
            </div>

            {slideIndex < STORY_SLIDES.length - 1 ? (
              <button
                type="button"
                onClick={() => setSlideIndex((i) => Math.min(STORY_SLIDES.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#111D18] bg-[#15803D] px-4 py-2 text-sm font-extrabold text-white shadow-[2px_2px_0px_#111D18] hover:bg-[#166534] transition-colors cursor-pointer"
              >
                <span>Próximo</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#111D18] bg-white px-4 py-2 text-sm font-extrabold text-[#111D18] shadow-[2px_2px_0px_#111D18] hover:bg-[#E7E2D3] transition-colors cursor-pointer"
              >
                <span>Concluir</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
