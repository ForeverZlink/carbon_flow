import { motion } from 'motion/react';
import { Factory, PackageCheck, Pill, ShoppingBag } from 'lucide-react';

const SECTOR_CARDS = [
  {
    code: 'SETOR 01 · FMCG & ATACADO DISTRIBUIDOR',
    title: 'Bens de Consumo, Higiene, Cosméticos e Varejo',
    pain: 'Redes varejistas devolvem lotes parciais por divergência de pedido ou avaria de embalagem secundária, cobrando preço cheio sem descontos promocionais da nota mãe.',
    value:
      'Conciliação automática de bonificações/descontos (R06), bloqueio de notas sem referência válida e revenda rápida para canais de atacarejo na mesma praça.',
    metrics: 'CFOP 5202 / 6202 · NCM Cap. 33–34 · Redução direta de glosas comerciais',
    icon: ShoppingBag,
  },
  {
    code: 'SETOR 02 · MANUFATURA & REPOSIÇÃO',
    title: 'Indústria, Autopeças, Materiais e Eletroeletrônicos',
    pain: 'Devoluções fracionadas de múltiplos distribuidores ao longo de meses dificultam saber se o saldo acumulado de garantias ou retornos já superou a remessa original.',
    value:
      'Rastreamento histórico por item exato (<DFeReferenciado>), trava de devolução cumulativa excedente (R04) e auditoria do frete CT-e cobrado no retorno.',
    metrics: 'CFOP 5411 / 6202 · NCM Cap. 84–87 · Controle estrito de saldo físico-fiscal',
    icon: Factory,
  },
  {
    code: 'SETOR 03 · SAÚDE, QUÍMICOS & CADEIA FRIA',
    title: 'Farmacêutico, Hospitalar e Insumos Termolábeis',
    pain: 'Atrasos em doca ou recusa parcial em rotas longas comprometem a estabilidade térmica de alto valor agregado e geram custo elevado de logística reversa dedicada.',
    value:
      'Monitoramento de janela crítica de estabilidade, priorização de transferência para operadores climatizados próximos e trilha completa para compliance regulatório.',
    metrics: 'NCM Cap. 29–30 · Controle de excursão térmica · Proteção de margem alta',
    icon: Pill,
  },
  {
    code: 'SETOR 04 · AGROINDÚSTRIA, BEBIDAS & PERECÍVEIS',
    title: 'Alimentos, Bebidas, Laticínios e Proteínas',
    pain: 'Quando um carregamento de giro rápido volta ao CD, a empresa perde o produto por vida útil curta, paga frete dobrado e multiplica emissões de metano e diesel.',
    value:
      'Roteirização imediata para compradores secundários em raio isócrono ou formalização jurídica instantânea (Lei 14.016/2020) com crédito auditável de Escopo 3.',
    metrics: 'NCM Cap. 02–22 · Giro crítico · Zero perda integral de carga recusada',
    icon: PackageCheck,
  },
];

export function CauseSection() {
  return (
    <section id="setores" className="relative py-20 sm:py-28 bg-white border-b border-slate-900/10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-emerald-700">
              03 · Aplicabilidade Multi-Setorial
            </p>
            <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-[1.1]">
              Um motor fiscal e logístico horizontal para qualquer cadeia B2B com devoluções.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-slate-600">
            Como os parâmetros de conversão, criticidade e fatores de emissão são configuráveis por{' '}
            <span className="font-mono text-xs text-slate-900">NCM</span>, a mesma infraestrutura
            atende desde bens duráveis até cargas refrigeradas críticas.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {SECTOR_CARDS.map((sector, idx) => {
            const Icon = sector.icon;
            return (
              <motion.article
                key={sector.code}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col justify-between rounded-2xl border border-slate-900/12 bg-[#F7F6F2] p-6 sm:p-7 hover:border-slate-900/30 transition-colors"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {sector.code}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-900/12 bg-white text-slate-900">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>

                  <h3 className="text-lg sm:text-xl font-bold text-slate-950 leading-snug">
                    {sector.title}
                  </h3>

                  <div className="space-y-2.5 text-sm leading-relaxed">
                    <p className="text-slate-600">
                      <strong className="font-semibold text-slate-900">Gargalo atual:</strong>{' '}
                      {sector.pain}
                    </p>
                    <p className="text-slate-700">
                      <strong className="font-semibold text-emerald-800">Atuação CarbonFlow:</strong>{' '}
                      {sector.value}
                    </p>
                  </div>
                </div>

                <div className="mt-6 border-t border-slate-900/10 pt-3.5">
                  <p className="font-mono text-[11px] text-slate-500">{sector.metrics}</p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
