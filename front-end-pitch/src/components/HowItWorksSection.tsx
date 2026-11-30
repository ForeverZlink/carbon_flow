import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2, FileCode2, MapPin, Scale } from 'lucide-react';

const ENGINE_MODULES = [
  {
    id: 'grafo',
    step: 'Módulo 01',
    title: 'Ingestão Zero-ERP & Grafo de Linhagem SEFAZ',
    summary:
      'Arraste um lote .ZIP de XMLs ou integre via webhook. O parser reconstrói a árvore completa entre venda, devoluções fracionadas e conhecimento de frete.',
    icon: FileCode2,
    specHeader: 'PIPELINE DE PARSING DETERMINÍSTICO (.NET 9)',
    specs: [
      {
        key: 'Documentos suportados',
        val: 'NF-e (Modelo 55) + CT-e (Modelo 57) em lote .ZIP assíncrono',
      },
      {
        key: 'Resolução item a item',
        val: 'Cascata exata: <DFeReferenciado> → <refNFe> → GTIN/EAN → NCM + similaridade léxica',
      },
      {
        key: 'Segurança na borda',
        val: 'Validação Módulo 11 SEFAZ, bloqueio anti-XXE e autenticação HMAC-SHA256',
      },
    ],
    outputBadge: 'Saída: Linhagem pai-filho 100% indexada sem tocar no banco do ERP',
  },
  {
    id: 'auditoria',
    step: 'Módulo 02',
    title: 'Motor de Auditoria Comercial & Glosas (R01–R12)',
    summary:
      'Detecta automaticamente cobranças acima do líquido faturado, inversão de unidades comerciais e devoluções cumulativas que ultrapassam o lote original.',
    icon: Scale,
    specHeader: 'MATRIZ DE CONCILIAÇÃO FINANCEIRA E FISCAL',
    specs: [
      {
        key: 'Simetria de unidades',
        val: 'Normalização automática entre CX, FD, PCT, UN e KG com fator de peso auditável',
      },
      {
        key: 'Memória cronológica (R04)',
        val: 'Soma histórica deduplicada de múltiplas devoluções parciais contra a mesma nota mãe',
      },
      {
        key: 'Contestação em 1 clique',
        val: 'Geração imediata de minuta técnica e jurídica com chaves, itens e diferença em R$',
      },
    ],
    outputBadge: 'Saída: Bloqueio financeiro de devoluções abusivas e notas órfãs sem lastro',
  },
  {
    id: 'roteirizacao',
    step: 'Módulo 03',
    title: 'Torre de Redirecionamento & Contabilidade Escopo 3',
    summary:
      'Quando há recusa física em doca, evita que o veículo retorne improdutivo ao CD encontrando destinação secundária viável na mesma praça.',
    icon: MapPin,
    specHeader: 'DECISÃO GEOLOCALIZADA & INVENTÁRIO GHG PROTOCOL',
    specs: [
      {
        key: 'Geolocalização offline',
        val: 'Catálogo embarcado dos 5.570 municípios IBGE + refinamento por zona postal (CEP)',
      },
      {
        key: 'Malha de escoamento',
        val: 'Cálculo de raio isócrono para revenda B2B, transferência entre filiais ou doação legal',
      },
      {
        key: 'Lastro climático (Escopo 3)',
        val: 'Cálculo líquido de tCO₂e evitadas (transporte reverso + descarte evitado por NCM)',
      },
    ],
    outputBadge: 'Saída: Margem operacional recuperada + certificado auditável de carbono evitado',
  },
];

export function HowItWorksSection() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const activeModule = ENGINE_MODULES[selectedIdx];

  return (
    <section
      id="arquitetura"
      className="relative py-20 sm:py-28 bg-[#F7F6F2] border-b border-slate-900/10"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl space-y-3">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-emerald-700">
            02 · Arquitetura do Produto
          </p>
          <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-[1.1]">
            Implantação em minutos, não em trimestres. Três motores trabalhando sobre o mesmo XML.
          </h2>
          <p className="text-sm sm:text-base leading-relaxed text-slate-600">
            Projetos corporativos falham quando exigem meses de integração com SAP, TOTVS ou WMS
            legado. O CarbonFlow opera a partir dos documentos eletrônicos padronizados nacionalmente
            pela Receita Federal.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Left: Interactive Module Selector */}
          <div className="lg:col-span-6 space-y-3">
            {ENGINE_MODULES.map((mod, idx) => {
              const Icon = mod.icon;
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`w-full text-left rounded-xl border p-5 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-slate-950 bg-white shadow-sm'
                      : 'border-slate-900/10 bg-white/50 hover:bg-white hover:border-slate-900/25'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                        isSelected
                          ? 'border-slate-950 bg-slate-950 text-emerald-400'
                          : 'border-slate-900/15 bg-[#F7F6F2] text-slate-700'
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                          {mod.step}
                        </span>
                        <ArrowRight
                          className={`h-4 w-4 transition-transform ${
                            isSelected ? 'translate-x-0.5 text-slate-950' : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-950 leading-snug">
                        {mod.title}
                      </h3>
                      <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
                        {mod.summary}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Technical Specification Card */}
          <motion.div
            key={activeModule.id}
            initial={{ opacity: 0.5, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="lg:col-span-6 rounded-2xl border border-slate-900/15 bg-white p-6 sm:p-8 shadow-sm space-y-6"
          >
            <div className="border-b border-slate-900/10 pb-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {activeModule.specHeader}
              </p>
              <h3 className="mt-1 text-xl font-bold text-slate-950">{activeModule.title}</h3>
            </div>

            <dl className="space-y-4">
              {activeModule.specs.map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-slate-900/8 bg-[#F7F6F2] p-4"
                >
                  <dt className="font-mono text-xs font-semibold text-slate-900">{item.key}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-slate-600">{item.val}</dd>
                </div>
              ))}
            </dl>

            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-700/20 bg-emerald-950/[0.04] px-4 py-3 text-xs font-semibold text-emerald-950">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{activeModule.outputBadge}</span>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
