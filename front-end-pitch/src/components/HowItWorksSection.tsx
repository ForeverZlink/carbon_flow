import { motion } from 'motion/react';
import { FolderArchive, SearchCheck, Sprout } from 'lucide-react';
import { IllustratedFrame } from './IllustratedFrame';

const ROCCO_XML_IMAGE = '/src/assets/images/cool_bunny_xml_1795568316884.jpg';

const SIMPLE_STEPS = [
  {
    number: '01',
    title: 'Solta o .zip dos XMLs',
    description:
      'Sem integração complicada. A empresa usa as notas fiscais (NF-e e CT-e) que já guarda todo mês.',
    icon: FolderArchive,
    badgeClass: 'bg-[#15803D] text-white',
  },
  {
    number: '02',
    title: 'O Rocco fareja o vazamento',
    description:
      'Em segundos, o motor cruza devoluções, rotas e carga perdida — sem ninguém abrir uma planilha.',
    icon: SearchCheck,
    badgeClass: 'bg-[#EA580C] text-white',
  },
  {
    number: '03',
    title: 'Corte no desperdício real',
    description:
      'Um painel simples mostra onde agir primeiro para economizar dinheiro, salvar alimentos e cortar CO₂.',
    icon: Sprout,
    badgeClass: 'bg-[#111D18] text-emerald-400',
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="como-funciona"
      className="relative py-20 sm:py-28 bg-white border-y-2 border-[#111D18]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left: Rocco Action Art */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 group"
          >
            <div className="overflow-hidden rounded-2xl border-2 border-[#111D18] bg-[#F5F2E9] p-3 editorial-shadow">
              <IllustratedFrame
                src={ROCCO_XML_IMAGE}
                alt="Rocco em pose de ação com prancheta transformando folhas de XML voadoras em rotas verdes e pinheiros"
                aspectClass="aspect-square"
                className="rounded-xl border border-[#111D18]"
                fallbackTitle="Rocco auditando XMLs"
              />
            </div>
          </motion.div>

          {/* Right: 3 Punchy Steps */}
          <div className="lg:col-span-7 space-y-8">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-3"
            >
              <p className="text-sm font-extrabold text-[#EA580C]">Como funciona na prática</p>
              <h2 className="text-balance text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111D18] leading-[1.06]">
                De arquivo fiscal esquecido para ação pelo planeta.
              </h2>
            </motion.div>

            <ol className="space-y-4">
              {SIMPLE_STEPS.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <motion.li
                    key={step.number}
                    initial={{ opacity: 0, x: 14 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.42, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-start gap-4 rounded-xl border-2 border-[#111D18] bg-[#F5F2E9] p-5 editorial-shadow-sm"
                  >
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#111D18] ${step.badgeClass}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-extrabold text-[#15803D]">Passo {step.number}</p>
                      <h3 className="text-lg font-extrabold text-[#111D18]">{step.title}</h3>
                      <p className="text-sm sm:text-base font-medium leading-relaxed text-[#111D18]/80">
                        {step.description}
                      </p>
                    </div>
                  </motion.li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
