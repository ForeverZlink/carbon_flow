import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  GitBranch,
  Route,
  ShieldCheck,
} from 'lucide-react';

interface HeroSectionProps {
  onOpenStory: () => void;
}

const APP_DEMO_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_APP_URL ??
  'http://localhost:5173';

interface LiveScenario {
  id: string;
  tabLabel: string;
  sectorTag: string;
  saleDoc: string;
  returnDoc: string;
  freightDoc: string;
  routeLabel: string;
  ruleCode: string;
  ruleHeadline: string;
  ruleDetail: string;
  actionTaken: string;
  financialSaved: string;
  carbonSaved: string;
  statusTone: 'amber' | 'rose' | 'emerald';
}

const LIVE_SCENARIOS: LiveScenario[] = [
  {
    id: 'fmcg',
    tabLabel: 'Bens de Consumo',
    sectorTag: 'FMCG · Higiene & Limpeza · CFOP 5202',
    saleDoc: 'NF-e #148.920 (Venda Matriz)',
    returnDoc: 'NF-e #041.308 (Devolução Parcial)',
    freightDoc: 'CT-e #099.412 · Frete Retorno',
    routeLabel: 'CD Cajamar/SP → Rede Atacadista/MG',
    ruleCode: 'REGRA R06 · DIVERGÊNCIA UNIDADE/PREÇO',
    ruleHeadline: 'Devolução emitida em CX pelo preço unitário cheio sem abater desconto comercial',
    ruleDetail:
      'O comprador devolveu 180 unidades faturando o valor de caixa fechada (CX c/ 12) e cobrou frete retorno integral.',
    actionTaken: 'Contestação fiscal gerada com memória de cálculo + realocação em distribuidor local (22 km).',
    financialSaved: 'R$ 18.450',
    carbonSaved: '-380 kg CO₂e',
    statusTone: 'rose',
  },
  {
    id: 'industria',
    tabLabel: 'Indústria & Autopeças',
    sectorTag: 'Manufatura · Componentes · CFOP 6202',
    saleDoc: 'NF-e #310.805 (Remessa Faturada)',
    returnDoc: 'NF-e #078.114 (3ª Devolução Parcial)',
    freightDoc: 'CT-e #112.089 · Interestadual',
    routeLabel: 'Planta Joinville/SC → Montadora/SP',
    ruleCode: 'REGRA R04 · ACUMULADO > FATURADO (118%)',
    ruleHeadline: 'Soma cronológica de 3 notas parciais ultrapassou o lote originalmente vendido',
    ruleDetail:
      'Três devoluções fracionadas em semanas distintas somaram 590 peças sobre uma venda original de 500 peças (excesso de 90 un.).',
    actionTaken: 'Glosa automática das 90 unidades excedentes via vínculo <DFeReferenciado> antes do crédito tributário.',
    financialSaved: 'R$ 29.100',
    carbonSaved: '-520 kg CO₂e',
    statusTone: 'rose',
  },
  {
    id: 'farma',
    tabLabel: 'Farma & Termolábeis',
    sectorTag: 'Saúde · Cadeia Fria · NCM 3004',
    saleDoc: 'NF-e #092.410 (Lote Controlado)',
    returnDoc: 'Evento de Recusa em Doca · Fila 4h10',
    freightDoc: 'CT-e #064.201 · Baú Climatizado',
    routeLabel: 'CD Barueri/SP → Distribuidora Hospitalar/RJ',
    ruleCode: 'TELEMETRIA DOCA · JANELA OPERACIONAL CRÍTICA',
    ruleHeadline: 'Atraso no recebimento elevou risco de perda integral do lote no retorno de 430 km',
    ruleDetail:
      'Retornar à origem consumiria a janela de estabilidade restante e dobraria o custo de transporte refrigerado.',
    actionTaken: 'Transferência imediata para operador logístico homologado a 14 km na mesma praça.',
    financialSaved: 'R$ 64.200',
    carbonSaved: '-610 kg CO₂e',
    statusTone: 'amber',
  },
  {
    id: 'alimentos',
    tabLabel: 'Alimentos & Bebidas',
    sectorTag: 'Giro Rápido · Atacado · CFOP 5202',
    saleDoc: 'NF-e #204.118 (Saída CD)',
    returnDoc: 'Recusa Parcial · Divergência de Agenda',
    freightDoc: 'CT-e #088.730 · VUC Refrigerado',
    routeLabel: 'CD Campinas/SP → Varejo Regional/SP',
    ruleCode: 'DESVIO ISÓCRONO · ZERO FRETE MORTO',
    ruleHeadline: 'Carga recusada por janela de doca redirecionada em rota sem retornar ao CD',
    ruleDetail:
      'Em vez de rodar 196 km de volta vazio/improdutivo e perder o ativo, o motor localizou comprador secundário em 18 minutos.',
    actionTaken: 'Liquidação B2B secundária na própria região + registro auditável de emissões evitadas.',
    financialSaved: 'R$ 14.900',
    carbonSaved: '-1.180 kg CO₂e',
    statusTone: 'emerald',
  },
];

export function HeroSection({ onOpenStory }: HeroSectionProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = LIVE_SCENARIOS[activeIndex];

  return (
    <section
      id="inicio"
      className="relative overflow-hidden pt-24 pb-16 sm:pt-32 sm:pb-24 subtle-grid border-b border-slate-900/10"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Core Business Pitch */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 space-y-6 pt-1"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-900/15 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-2xs">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              <span>Auditoria de Logística Reversa, Glosas Fiscais &amp; Escopo 3</span>
            </div>

            <h1
              className="text-balance font-extrabold tracking-[-0.03em] text-slate-950 leading-[1.06]"
              style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.65rem)' }}
            >
              Toda devolução esconde margem vazando e frete queimado em dobro.
            </h1>

            <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
              Indústrias, distribuidores e operadores logísticos perdem milhões em devoluções B2B
              sem conciliação item a item e caminhões retornando improdutivos. O{' '}
              <strong className="font-semibold text-slate-900">CarbonFlow</strong> lê diretamente os
              XMLs de <span className="font-mono text-sm text-slate-800">NF-e</span> e{' '}
              <span className="font-mono text-sm text-slate-800">CT-e</span> que sua empresa já
              emite para travar cobranças indevidas, redirecionar cargas em rota e comprovar carbono
              evitado com lastro fiscal.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#simulador"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                <span>Calcular retorno na operação</span>
                <ArrowRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={onOpenStory}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-900/20 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
              >
                <span>Ver tese do produto (3 min)</span>
              </button>

              <a
                href={APP_DEMO_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-semibold text-slate-600 hover:text-slate-950 transition-colors"
              >
                <span>Testar ambiente ao vivo</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            {/* Concrete Operational Proof Strip */}
            <div className="grid grid-cols-3 gap-6 border-t border-slate-900/10 pt-6 max-w-xl">
              <div>
                <p className="font-mono text-xl sm:text-2xl font-semibold text-slate-950 tracking-tight">
                  0 ERP
                </p>
                <p className="mt-0.5 text-xs text-slate-600 leading-snug">
                  Implantação imediata via lote <span className="font-mono">.ZIP</span> de XMLs
                </p>
              </div>
              <div>
                <p className="font-mono text-xl sm:text-2xl font-semibold text-slate-950 tracking-tight">
                  R01–R12
                </p>
                <p className="mt-0.5 text-xs text-slate-600 leading-snug">
                  Regras determinísticas de preço, saldo e frete
                </p>
              </div>
              <div>
                <p className="font-mono text-xl sm:text-2xl font-semibold text-emerald-700 tracking-tight">
                  SEFAZ
                </p>
                <p className="mt-0.5 text-xs text-slate-600 leading-snug">
                  Escopo 3 auditável ancorado na chave de 44 dígitos
                </p>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Interactive Multi-Industry Product Console (No AI Art) */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <div className="overflow-hidden rounded-2xl border border-slate-900/15 bg-[#0C1311] text-slate-100 shadow-2xl">
              {/* Console Header + Sector Switcher */}
              <div className="border-b border-white/10 bg-[#111A17] px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                      motor-linhagem-fiscal · inspeção em tempo real
                    </span>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                    selecione o setor ↓
                  </span>
                </div>

                <div
                  role="tablist"
                  aria-label="Cenários por setor industrial"
                  className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                >
                  {LIVE_SCENARIOS.map((item, idx) => {
                    const active = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => setActiveIndex(idx)}
                        className={`rounded-md px-2.5 py-1.5 text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-white/[0.04] text-slate-400 border border-transparent hover:bg-white/[0.08] hover:text-slate-200'
                        }`}
                      >
                        {item.tabLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Console Body */}
              <motion.div
                key={current.id}
                initial={{ opacity: 0.4, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-400">{current.sectorTag}</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                    <Route className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    {current.routeLabel}
                  </span>
                </div>

                {/* 3-Node Fiscal Lineage Graph */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-slate-400">
                      <FileSpreadsheet className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      <span>Origem</span>
                    </div>
                    <p className="mt-1 font-mono text-xs font-medium text-white">
                      {current.saleDoc}
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-amber-300">
                      <GitBranch className="h-3 w-3 text-amber-400" aria-hidden="true" />
                      <span>Evento Reverso</span>
                    </div>
                    <p className="mt-1 font-mono text-xs font-medium text-white">
                      {current.returnDoc}
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-slate-400">
                      <ShieldCheck className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      <span>Transporte</span>
                    </div>
                    <p className="mt-1 font-mono text-xs font-medium text-white">
                      {current.freightDoc}
                    </p>
                  </div>
                </div>

                {/* Diagnostic Alert Box */}
                <div
                  className={`rounded-xl border p-4 space-y-2 ${
                    current.statusTone === 'rose'
                      ? 'border-rose-500/35 bg-rose-500/[0.08]'
                      : current.statusTone === 'amber'
                      ? 'border-amber-500/35 bg-amber-500/[0.08]'
                      : 'border-emerald-500/35 bg-emerald-500/[0.08]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 ${
                        current.statusTone === 'rose'
                          ? 'text-rose-400'
                          : current.statusTone === 'amber'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] font-semibold tracking-wide text-white">
                      {current.ruleCode}
                    </span>
                  </div>
                  <p data-testid="bento-hero-quote" className="text-sm font-semibold text-white">
                    {current.ruleHeadline}
                  </p>
                  <p className="text-xs leading-relaxed text-slate-300">{current.ruleDetail}</p>
                </div>

                {/* Automated Resolution + Dual Financial/Carbon Ledger */}
                <div className="rounded-xl border border-white/10 bg-[#111A17] p-4 space-y-3">
                  <div className="flex items-start gap-2 text-xs text-slate-200">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold text-white">Resposta do motor:</strong>{' '}
                      {current.actionTaken}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
                    <div>
                      <p className="text-[11px] text-slate-400">Margem protegida no evento</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold text-white">
                        {current.financialSaved}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-400">Escopo 3 evitado (GHG Protocol)</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-400">
                        {current.carbonSaved}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
