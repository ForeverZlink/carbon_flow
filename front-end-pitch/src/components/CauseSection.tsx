import { motion } from 'motion/react';
import { Factory, HeartPulse, Package, ShoppingBag } from 'lucide-react';

const SECTORS = [
  {
    title: 'Varejo & Bens de Consumo',
    subtitle: 'Cosméticos, limpeza, higiene e atacado',
    benefit:
      'Trava devoluções cobradas sem considerar descontos promocionais e reaproveita lotes em distribuidores vizinhos.',
    icon: ShoppingBag,
  },
  {
    title: 'Indústria & Distribuição',
    subtitle: 'Peças, eletrônicos, materiais e insumos',
    benefit:
      'Soma devoluções parciais ao longo dos meses para impedir que clientes devolvam mais itens do que compraram.',
    icon: Factory,
  },
  {
    title: 'Saúde & Farmacêutico',
    subtitle: 'Medicamentos e cargas refrigeradas',
    benefit:
      'Evita perda total de lotes sensíveis em filas de entrega encontrando armazéns climatizados na mesma cidade.',
    icon: HeartPulse,
  },
  {
    title: 'Alimentos & Bebidas',
    subtitle: 'Bebidas, laticínios e perecíveis',
    benefit:
      'Dá destino rápido a produtos de validade curta na própria região, zerando o descarte e a viagem de volta.',
    icon: Package,
  },
];

export function CauseSection() {
  return (
            <section
              id="setores"
              className="relative py-20 sm:py-24 bg-slate-50/80 border-t border-slate-200/70"
            >
              <div className="mx-auto max-w-6xl px-4 sm:px-6">
                <div className="mx-auto max-w-2xl text-center space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Onde Atua</p>
                  <h2 className="text-balance text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 leading-tight">
                    Feito para qualquer empresa que movimenta produtos em escala.
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    A mesma tecnologia se adapta de bens industriais até cargas refrigeradas de giro rápido.
                  </p>
                </div>

                    <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                      {SECTORS.map((sector, idx) => {
                        const Icon = sector.icon;
                        return (
                          <motion.article
                            key={sector.title}
                            initial={{ opacity: 0, y: 14 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.2 }}
                            transition={{ duration: 0.38, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                            className="rounded-3xl border border-slate-200/80 bg-white p-6 soft-card space-y-4 hover:-translate-y-0.5 transition-transform"
                          >
                              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                                <Icon className="h-5 w-5" aria-hidden="true" />
                              </div>

                              <div className="space-y-1">
                                <h3 className="text-base font-bold text-slate-950">{sector.title}</h3>
                                <p className="text-xs font-medium text-emerald-700">{sector.subtitle}</p>
                              </div>

                              <p className="text-sm leading-relaxed text-slate-600">{sector.benefit}</p>
                          </motion.article>
                        );
                      })}
                    </div>
      </div>
            </section>
            );
}
