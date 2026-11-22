import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap,
  ShieldAlert,
  Smartphone,
  Navigation,
  Clock,
  CheckCircle2,
  X,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { Badge, Button } from '@/components/ui/primitives';
import {
  carbonEventBus,
  DemoRecusaEventDetail,
  formatApiErrorMessage,
  getApiSourceMode,
  injetarDevolucaoSuspeita,
  NOTAS_SAIDA_MOCK,
  registrarRecusaDoca,
} from '@/api/carbonApi';
import { Devolucao, RefusedLoadIncident } from '@/types/carbon';
import { formatCurrency } from '@/lib/utils';

interface DemoControlBarProps {
  onSimulatedRecusa: (
    detail: DemoRecusaEventDetail,
    incident: RefusedLoadIncident
  ) => void;
  onInjectedSuspiciousDevolucao: (dev: Devolucao) => void;
  onOpenTriageForIncident: (incident: RefusedLoadIncident) => void;
  onNotifyError?: (message: string) => void;
}

export const DemoControlBar: React.FC<DemoControlBarProps> = ({
  onSimulatedRecusa,
  onInjectedSuspiciousDevolucao,
  onOpenTriageForIncident,
  onNotifyError,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [simulatingRecusa, setSimulatingRecusa] = useState(false);
  const [injectingDevolucao, setInjectingDevolucao] = useState(false);
  const [driverPhoneDetail, setDriverPhoneDetail] =
    useState<DemoRecusaEventDetail | null>(null);

  useEffect(() => {
    const onRecusaEvent = (evt: Event) => {
      const custom = evt as CustomEvent<DemoRecusaEventDetail>;
      if (custom.detail) {
        setDriverPhoneDetail(custom.detail);
      }
    };
    carbonEventBus.addEventListener('DEMO_RECUSA_DOCA', onRecusaEvent);
    return () =>
      carbonEventBus.removeEventListener('DEMO_RECUSA_DOCA', onRecusaEvent);
  }, []);

  const triggerDemoRecusaDoca = async () => {
    if (simulatingRecusa) return;
    setSimulatingRecusa(true);
    try {
      const nfCampinas = NOTAS_SAIDA_MOCK[0];
      const detail = await registrarRecusaDoca({
        nfSaidaChave: nfCampinas.chave,
        nfSaidaNumero: nfCampinas.numero,
        clienteCod: nfCampinas.clienteCod,
        clienteNome: nfCampinas.clienteNome,
        itens: [
          {
            cProd: 'ITM-0810',
            xProd: 'Morango Fresco Bandeja 250g (Caixa 12 un)',
            ncm: '0810.10.00',
            qtdEnviadaKg: 800,
            qtdKg: 126,
            valorUnitBrl: 16.5,
          },
        ],
        motivo: 'DOCK_DELAY',
        observacao:
          'ALERTA TELEMETRIA DOCA CAMPINAS: 42 CXS (126 KG) DE MORANGO RECUSADAS POR FILA DE 3H50 — TEMP BAU 11.8C.',
        tempC: 11.8,
        horasDecorridas: 3.8,
        docaLat: nfCampinas.docaLat,
        docaLng: nfCampinas.docaLng,
        docaCidade: nfCampinas.cidadeUf,
        distanciaKm: nfCampinas.distanciaRotaKm,
      });

      onSimulatedRecusa(detail, detail.incident);
      setDriverPhoneDetail(detail);
    } catch (err) {
      onNotifyError?.(
        `Falha ao simular recusa (${getApiSourceMode()}): ${formatApiErrorMessage(err)}`
      );
    } finally {
      setSimulatingRecusa(false);
    }
  };

  const triggerInjectSuspicious = async () => {
    if (injectingDevolucao) return;
    setInjectingDevolucao(true);
    try {
      const nova = await injetarDevolucaoSuspeita();
      onInjectedSuspiciousDevolucao(nova);
    } finally {
      setInjectingDevolucao(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        void triggerDemoRecusaDoca();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [simulatingRecusa]);

  return (
    <>
      {/* Barra Flutuante Recolhível do Modo Demo (<= 2 cliques, sem bloquear conteúdo) */}
      <div className="fixed bottom-4 right-4 z-[750] flex flex-col items-end gap-2">
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-2.5 shadow-elevated flex flex-col gap-2 w-60"
            >
              <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-100 dark:border-slate-800">
                <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                  Ações de Demonstração
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Ctrl+Shift+D
                </span>
              </div>

              <Button
                variant="primary"
                size="sm"
                disabled={simulatingRecusa}
                onClick={() => void triggerDemoRecusaDoca()}
                className="w-full justify-start text-xs"
              >
                <Zap className="h-3.5 w-3.5" />
                {simulatingRecusa
                  ? 'Transmitindo Evento...'
                  : 'Simular recusa na doca'}
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={injectingDevolucao}
                onClick={() => void triggerInjectSuspicious()}
                className="w-full justify-start text-xs"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-crimson-600 dark:text-red-400" />
                {injectingDevolucao
                  ? 'Injetando...'
                  : 'Injetar devolução suspeita'}
              </Button>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3.5 h-9 shadow-elevated text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-mono text-[11px] font-semibold">Demo</span>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>
      </div>

      {/* Mockup de Celular do Motorista (Acionado pelo Evento SSE ou local) */}
      <AnimatePresence>
        {driverPhoneDetail && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-16 right-4 z-[800] w-[320px] rounded-[24px] border-2 border-slate-800 bg-slate-950 p-3 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-800 text-[10px] font-mono text-slate-400">
              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                <Smartphone className="h-3 w-3" />
                App Motorista • VUC Refrigerado
              </span>
              <button
                type="button"
                onClick={() => setDriverPhoneDetail(null)}
                className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Fechar celular do motorista"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-2.5 rounded-2xl bg-slate-900 border border-slate-800 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <Badge variant="emerald" className="text-[10px]">
                  Ordem de Desvio em Rota
                </Badge>
                <span className="font-mono text-[10px] text-amber-400 inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {driverPhoneDetail.receptorRecomendado.tempoEstimadoMinutos}{' '}
                  min
                </span>
              </div>

              <div className="rounded-xl bg-emerald-950/70 border border-emerald-700/70 p-3 text-xs leading-relaxed text-emerald-100 font-medium">
                &quot;Descarregue{' '}
                <strong className="text-white">
                  {driverPhoneDetail.caixasEstimadas} cx de{' '}
                  {driverPhoneDetail.incident.productName
                    .split(' ')[0]
                    .toLowerCase()}
                </strong>{' '}
                no{' '}
                <strong className="text-emerald-300">
                  {driverPhoneDetail.receptorRecomendado.nome}
                </strong>{' '}
                —{' '}
                <strong className="text-white">
                  {driverPhoneDetail.receptorRecomendado.tempoEstimadoMinutos}{' '}
                  min
                </strong>{' '}
                — desconto sugerido de{' '}
                <strong className="text-emerald-300">
                  {driverPhoneDetail.descontoSugeridoPct}%
                </strong>
                .&quot;
              </div>

              <div className="text-[11px] text-slate-300 space-y-1 font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">NF Saída:</span>
                  <span>#{driverPhoneDetail.incident.nfeNumber}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Peso / Valor:</span>
                  <span>
                    {driverPhoneDetail.incident.refusedWeightKg} kg •{' '}
                    {formatCurrency(driverPhoneDetail.incident.loadValueBrl)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Distância:</span>
                  <span>
                    {driverPhoneDetail.receptorRecomendado.distanciaKm} km
                  </span>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 text-xs h-8"
                  onClick={() => {
                    const inc = driverPhoneDetail.incident;
                    setDriverPhoneDetail(null);
                    onOpenTriageForIncident(inc);
                  }}
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Confirmar Triagem
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-8 bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                  onClick={() => setDriverPhoneDetail(null)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Ciente
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
