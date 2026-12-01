import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  UploadCloud,
  GitFork,
  MapPin,
  FileCheck2,
  ShieldAlert,
  ClipboardCheck,
  Building2,
  Sliders,
  Database,
  Cpu,
  Radio,
  Layers,
  CheckCircle2,
  LayoutDashboard,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { NavigationTab } from '@/components/SidebarNav';

interface HowItWorksViewProps {
  onNavigateTab: (tab: NavigationTab) => void;
}

interface JourneyStep {
  number: string;
  stage: string;
  title: string;
  description: string;
  outputLabel: string;
  icon: React.ElementType;
  targetTab: NavigationTab;
}

const JOURNEY_STEPS: JourneyStep[] = [
  {
    number: '01',
    stage: 'Entrada',
    title: 'Envie o lote .ZIP de notas fiscais',
    description:
      'Arraste os XMLs obrigatórios que a operação já emite (NF-e de venda, NF-e de devolução e CT-e de frete) — ou explore imediatamente usando o Modo Demo local.',
    outputLabel: 'Zero sensores extras ou integração longa',
    icon: UploadCloud,
    targetTab: 'ingestion',
  },
  {
    number: '02',
    stage: 'Processamento',
    title: 'Cruzamento automático de vendas e devoluções',
    description:
      'O motor reconstrói a linhagem entre a venda original e suas devoluções parciais, converte unidades (CX, UN e KG) e aplica 12 regras de integridade (R01–R12).',
    outputLabel: 'Detecta preço divergente e saldo excedido',
    icon: GitFork,
    targetTab: 'audit',
  },
  {
    number: '03',
    stage: 'Decisão em Rota',
    title: 'Check-in de doca e resgate antes de estragar',
    description:
      'Com base no peso e na temperatura real medida na doca (Q10 = 2), o mapa calcula a vida útil restante e localiza compradores ou bancos de alimentos próximos.',
    outputLabel: '5.570 cidades IBGE + faixas de CEP offline',
    icon: MapPin,
    targetTab: 'map',
  },
  {
    number: '04',
    stage: 'Resultado & Prova',
    title: 'Recupere margem e comprove o carbono evitado',
    description:
      'Gere em 1 clique a Minuta de Contestação Comercial para barrar glosas indevidas, o Termo da Lei 14.016/2020 e laudos PDF/XLSX com Escopos 1 e 3.',
    outputLabel: 'Auditoria financeira + GHG Protocol',
    icon: FileCheck2,
    targetTab: 'overview',
  },
];

interface FeatureItem {
  title: string;
  description: string;
  ctaLabel: string;
  targetTab: NavigationTab;
  icon: React.ElementType;
}

const CORE_FEATURES: FeatureItem[] = [
  {
    title: 'Grafo Interativo de Linhagem Fiscal',
    description:
      'Visualize o vínculo completo entre NF-e de saída, múltiplas NF-es de devolução (incluindo item exato referenciado) e CT-es de retorno.',
    ctaLabel: 'Ver na Conferência',
    targetTab: 'audit',
    icon: GitFork,
  },
  {
    title: 'Filtro 1-Clique de Divergências',
    description:
      'Isole instantaneamente notas sem lastro, preços cobrados acima do líquido faturado e devoluções fracionadas que somam mais de 100%.',
    ctaLabel: 'Filtrar Divergentes',
    targetTab: 'audit',
    icon: ShieldAlert,
  },
  {
    title: 'Check-in Físico na Doca & Minutas',
    description:
      'Compare o XML com o que realmente chegou na balança/termômetro da portaria e emita notificações formais de glosa comercial.',
    ctaLabel: 'Testar Check-in',
    targetTab: 'audit',
    icon: ClipboardCheck,
  },
  {
    title: 'Mapa Isócrono de Escoamento',
    description:
      'Simule a temperatura do baú em tempo real e encontre atacarejos, cozinhas industriais ou bancos de alimentos dentro da janela segura.',
    ctaLabel: 'Abrir Mapa',
    targetTab: 'map',
    icon: MapPin,
  },
  {
    title: 'Rentabilidade por Cliente & Simulador ROI',
    description:
      'Identifique quais redes corroem margem com devoluções recorrentes e exporte dossiês executivos prontos para renegociação comercial.',
    ctaLabel: 'Ver Indicadores',
    targetTab: 'overview',
    icon: Building2,
  },
  {
    title: 'Modo Duplo: API .NET Real ou Demo',
    description:
      'Rode conectado ao back-end .NET 9 + PostgreSQL para ingestão real de lotes ou alterne em 1 clique para o dataset demonstrativo.',
    ctaLabel: 'Ajustar Fonte',
    targetTab: 'parameters',
    icon: Sliders,
  },
];

const ARCHITECTURE_FLOW = [
  {
    label: 'Lote .ZIP (XMLs)',
    detail: 'NF-e 55 & CT-e 57',
    icon: UploadCloud,
  },
  {
    label: 'API .NET 9',
    detail: 'Fila assíncrona + Parser',
    icon: Cpu,
  },
  {
    label: 'Motor Fiscal & GHG',
    detail: 'Regras R01–R12 + IBGE',
    icon: Layers,
  },
  {
    label: 'PostgreSQL 16',
    detail: 'Linhagem, auditoria e rotas',
    icon: Database,
  },
  {
    label: 'Painel React',
    detail: 'Tempo real via SignalR / SSE',
    icon: Radio,
  },
];

const STACK_BADGES = [
  'React 19',
  'TypeScript 5.7',
  'Tailwind CSS',
  '.NET 9 Web API',
  'Entity Framework Core',
  'PostgreSQL 16',
  'SignalR & SSE',
  'Leaflet + IBGE Offline',
  'HMAC-SHA256 Anti-Replay',
  'GHG Protocol (Escopos 1 & 3)',
];

export const HowItWorksView: React.FC<HowItWorksViewProps> = ({
  onNavigateTab,
}) => {
  return (
    <div className="space-y-8 pb-6">
      {/* 1. Hero Enxuto */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <Card className="relative overflow-hidden rounded-3xl p-6 sm:p-10 subtle-dot-grid">
          <div className="max-w-3xl space-y-4">
            <Badge variant="sage">Guia Rápido da Plataforma</Badge>

            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.12]">
              Transforme notas fiscais em auditoria automática de devoluções e
              resgate de cargas.
            </h2>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              O CarbonFlow usa os arquivos XML que a operação já emite por lei
              para estancar prejuízos silenciosos com cobranças indevidas e
              redirecionar cargas recusadas antes que virem frete morto ou
              descarte em aterro.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="lg"
                onClick={() => onNavigateTab('ingestion')}
              >
                <UploadCloud className="h-4 w-4 text-emerald-400 dark:text-white" />
                Importar Lote .ZIP
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => onNavigateTab('audit')}
              >
                Explorar Conferência de Notas
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Button>
            </div>

            <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Sem instalar sensores na frota
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Funciona com API .NET ou Modo Demo local
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Memória de cálculo auditável nota a nota
              </span>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* 2. Fluxo Passo a Passo Numerado */}
      <section aria-labelledby="journey-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Jornada Principal
            </p>
            <h3
              id="journey-heading"
              className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-slate-100 mt-0.5"
            >
              Do arquivo fiscal bruto à decisão financeira e climática
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Clique em qualquer etapa para ir direto à tela
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {JOURNEY_STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.number}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.05 }}
              >
                <Card
                  onClick={() => onNavigateTab(step.targetTab)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onNavigateTab(step.targetTab);
                    }
                  }}
                  className="h-full p-5 flex flex-col justify-between gap-5 hover:border-slate-300 dark:hover:border-slate-700 hover:-translate-y-0.5 transition-all cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        {step.number} · {step.stage}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-300 transition-transform group-hover:scale-105">
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-slate-950 dark:text-slate-100 leading-snug">
                      {step.title}
                    </h4>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {step.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {step.outputLabel}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-slate-900 dark:group-hover:text-white transition-all shrink-0" />
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 3. Grid de Principais Recursos / Diferenciais */}
      <section aria-labelledby="features-heading" className="space-y-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            O Que Você Consegue Fazer
          </p>
          <h3
            id="features-heading"
            className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-slate-100 mt-0.5"
          >
            Principais recursos e diferenciais operacionais
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CORE_FEATURES.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <motion.div
                key={feat.title}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: 0.1 + idx * 0.04 }}
              >
                <Card className="h-full p-5 flex flex-col justify-between gap-4 hover:border-slate-300/90 dark:hover:border-slate-700 transition-colors">
                  <div className="space-y-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h4 className="text-sm font-bold text-slate-950 dark:text-slate-100">
                      {feat.title}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => onNavigateTab(feat.targetTab)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                    >
                      <span>{feat.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 4. Arquitetura & Stack Resumida */}
      <Card className="p-6 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Por Baixo do Capô
            </p>
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-slate-100 mt-0.5">
              Arquitetura enxuta e tecnologias utilizadas
            </h3>
          </div>
          <Badge variant="outline">Execução Full-Stack ou Demo Offline</Badge>
        </div>

        {/* Pipeline Visual Simplificado */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {ARCHITECTURE_FLOW.map((node, idx) => {
            const Icon = node.icon;
            return (
              <div
                key={node.label}
                className="relative rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 flex items-center gap-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                  <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono text-slate-400 block">
                    Etapa {idx + 1}
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block truncate">
                    {node.label}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    {node.detail}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Stack Badges Discretos */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
          {STACK_BADGES.map((tech) => (
            <Badge key={tech} variant="slate" className="font-medium">
              {tech}
            </Badge>
          ))}
        </div>
      </Card>

      {/* 5. CTA Final */}
      <div className="rounded-3xl bg-slate-950 text-white p-6 sm:p-8 shadow-elevated border border-slate-900 dark:border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div className="space-y-1.5 max-w-xl">
          <span className="text-xs font-semibold text-emerald-400">
            Pronto para explorar na prática?
          </span>
          <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Comece subindo o lote de demonstração ou acompanhe os indicadores.
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            Use o arquivo <code className="font-mono text-slate-200">Lote_Ouro_Demo_Hackathon.zip</code>{' '}
            para ver divergências reais de preço, saldo cumulativo e rotas no mapa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => onNavigateTab('ingestion')}
            className="bg-emerald-500 text-slate-950 hover:bg-emerald-400 border-transparent font-bold"
          >
            <UploadCloud className="h-4 w-4" />
            Importar XML (.ZIP)
          </Button>
          <Button
            variant="outline"
            size="lg"
            onClick={() => onNavigateTab('overview')}
            className="bg-white/10 text-white border-white/15 hover:bg-white/15 hover:text-white"
          >
            <LayoutDashboard className="h-4 w-4" />
            Voltar para Visão Geral
          </Button>
        </div>
      </div>
    </div>
  );
};
