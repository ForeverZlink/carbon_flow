import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, CheckCircle2, X } from 'lucide-react';
import { CarbonLogo } from './CarbonLogo';

interface ProjectStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const APP_DEMO_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_APP_URL ??
  'http://localhost:5173';

const EXECUTIVE_SLIDES = [
  {
    step: '01 / 04 · Tese de Mercado',
    title: 'Logística reversa não auditada é um dos maiores vazamentos silenciosos de margem no B2B',
    description:
      'Toda vez que uma mercadoria é devolvida ou recusada em doca, o ERP tradicional apenas escrititura a entrada fiscal. Divergências de unidade (CX vs UN), descontos não abatidos, devoluções acumuladas acima do vendido e fretes de retorno desnecessários corroem diretamente o EBITDA.',
    bullets: [
      'Atinge bens de consumo (FMCG), indústria, farma, autopeças, bebidas e perecíveis',
      '100% dos dados necessários já existem nos arquivos obrigatórios NF-e (55) e CT-e (57)',
    ],
  },
  {
    step: '02 / 04 · Diferencial de Engenharia',
    title: 'Zero integração com ERP legado: inteligência imediata a partir do lote .ZIP de XMLs',
    description:
      'Enquanto softwares corporativos exigem 6 meses de consultoria para conectar ao SAP ou TOTVS, o CarbonFlow reconstrói o grafo fiscal completo em segundos diretamente dos XMLs padronizados pela SEFAZ.',
    bullets: [
      'Vínculo determinístico em cascata: <DFeReferenciado> → <refNFe> → GTIN/EAN → NCM',
      '12 regras matemáticas de conciliação (R01–R12) + geração de minuta formal de glosa em 1 clique',
    ],
  },
  {
    step: '03 / 04 · Duplo Retorno (CFO + ESG)',
    title: 'Proteção financeira imediata aliada a inventário Escopo 3 imune a greenwashing',
    description:
      'Diante de uma recusa em doca, a torre de decisão compara o custo do retorno ao CD contra opções de redirecionamento na mesma região (revenda secundária B2B, transferência entre filiais ou destinação incentivada).',
    bullets: [
      'Cálculo geolocalizado offline (5.570 municípios IBGE + zonas de CEP) sem latência externa',
      'Cada kg e km poupado de carbono Escopo 3 fica ancorado na chave SEFAZ de 44 dígitos',
    ],
  },
  {
    step: '04 / 04 · Modelo de Negócio & Validação',
    title: 'SaaS B2B escalável com retorno sobre o investimento já no primeiro lote auditado',
    description:
      'Modelo comercial híbrido pensado para adoção sem atrito: assinatura mensal por faixa de documentos processados somada à recuperação comprovada de glosas e salvados logísticos.',
    bullets: [
      'Onboarding self-service: o cliente sobe os últimos 90 dias de XMLs e enxerga o vazamento na hora',
      'Arquitetura pronta em .NET 9, PostgreSQL e React com segurança HMAC-SHA256 anti-replay',
    ],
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
      if (e.key === 'ArrowRight') {
        setSlideIndex((i) => Math.min(EXECUTIVE_SLIDES.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        setSlideIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const current = EXECUTIVE_SLIDES[slideIndex];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    if (!valid) {
      setEmailError('Informe um e-mail corporativo válido.');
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-900/15 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-900/10 bg-[#F7F6F2]">
          <div className="flex items-center gap-2.5 text-sm font-bold text-slate-950">
            <CarbonLogo className="h-6 w-6" />
            <span>CarbonFlow · Resumo Executivo do Produto</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar resumo executivo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-900/15 bg-white text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Slide Body */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-2.5">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {current.step}
            </p>
            <h2
              id="story-modal-title"
              className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-snug"
            >
              {current.title}
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-slate-600">
              {current.description}
            </p>
          </div>

          <ul className="space-y-2.5 rounded-xl border border-slate-900/10 bg-[#F7F6F2] p-4">
            {current.bullets.map((b) => (
              <li key={b} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700"
                  aria-hidden="true"
                />
                <span>{b}</span>
              </li>
            ))}
          </ul>

          {slideIndex === EXECUTIVE_SLIDES.length - 1 && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-900/12 bg-slate-950 p-4 text-white">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-emerald-400">Demonstração Funcional</p>
                  <p className="text-xs text-slate-300">
                    Teste o upload do lote fiscal e a conferência de divergências ao vivo.
                  </p>
                </div>
                <a
                  href={APP_DEMO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
                >
                  <span>Abrir App Demo</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              {submitted ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-700/25 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-950">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>
                    Contato <strong>{email}</strong> registrado para envio de documentação técnica.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-1.5">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <label htmlFor="story-email" className="sr-only">
                      E-mail corporativo
                    </label>
                    <input
                      id="story-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailError) setEmailError('');
                      }}
                      placeholder="contato@empresa.com.br"
                      className="flex-1 rounded-lg border border-slate-900/20 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center rounded-lg border border-slate-900/20 bg-[#F7F6F2] px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Solicitar One-Pager
                    </button>
                  </div>
                  {emailError && (
                    <p role="alert" className="text-xs font-medium text-rose-600">
                      {emailError}
                    </p>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-900/10">
            <button
              type="button"
              onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
              disabled={slideIndex === 0}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Anterior</span>
            </button>

            <div className="flex items-center gap-1.5" aria-label="Etapas do resumo executivo">
              {EXECUTIVE_SLIDES.map((s, idx) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setSlideIndex(idx)}
                  aria-label={`Ir para slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === slideIndex ? 'w-6 bg-slate-950' : 'w-2 bg-slate-300 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>

            {slideIndex < EXECUTIVE_SLIDES.length - 1 ? (
              <button
                type="button"
                onClick={() => setSlideIndex((i) => Math.min(EXECUTIVE_SLIDES.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span>Próximo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span>Fechar</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
