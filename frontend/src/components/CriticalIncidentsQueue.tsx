import React from 'react';
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Clock,
  PlusCircle,
} from 'lucide-react';
import { Badge, Button, Card, Skeleton, StatePanel } from '@/components/ui/primitives';
import { RefusedLoadIncident } from '@/types/carbon';
import { getAiClassificationLabel } from '@/components/TriageModal';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';

interface CriticalIncidentsQueueProps {
  incidents: RefusedLoadIncident[];
  loading?: boolean;
  onOpenTriage: (incident: RefusedLoadIncident) => void;
  onOpenManualModal: () => void;
}

export const CriticalIncidentsQueue: React.FC<CriticalIncidentsQueueProps> = ({
  incidents,
  loading = false,
  onOpenTriage,
  onOpenManualModal,
}) => {
  const pendingCount = incidents.filter((i) => i.status === 'PENDING').length;

  return (
    <Card className="p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Cargas Críticas e Devoluções na Doca
            </h3>
            {!loading && incidents.length > 0 && (
              <Badge variant={pendingCount > 0 ? 'amber' : 'emerald'}>
                {pendingCount > 0
                  ? `${pendingCount} pendente(s)`
                  : 'Todas mitigadas'}
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Diagnóstico da tag <code className="font-mono">&lt;infCpl&gt;</code> e
            triagem de escoamento para evitar aterro e frete morto.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={onOpenManualModal}>
          <PlusCircle className="h-3.5 w-3.5 text-emerald-600" />
          Registrar Recusa
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-3.5 w-44" />
                  <Skeleton className="h-3 w-56 max-w-full" />
                </div>
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
              <Skeleton className="h-14 w-full rounded-xl" />
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-28 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <StatePanel
          variant="empty"
          title="Nenhuma carga crítica registrada"
          description="Importe um lote de XMLs ou registre uma recusa na doca para iniciar a triagem."
          action={
            <Button variant="primary" size="sm" onClick={onOpenManualModal}>
              <PlusCircle className="h-3.5 w-3.5" />
              Registrar Recusa
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {incidents.map((inc) => {
            const isMitigated = inc.status === 'MITIGATED';
            const totalCo2eKg =
              inc.emissions.transportCo2eKg +
              inc.emissions.productionCo2eKg +
              inc.emissions.landfillMethaneCo2eKg;

            return (
              <div
                key={inc.id}
                className={`rounded-2xl border p-4 transition-all flex flex-col justify-between gap-3.5 ${
                  isMitigated
                    ? 'border-emerald-300/90 dark:border-emerald-800/80 bg-emerald-50/30 dark:bg-emerald-950/20'
                    : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-subtle'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          NF {inc.nfeNumber}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">•</span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {inc.clientName}
                        </span>
                        {inc.source === 'MANUAL_DOCK' && (
                          <Badge variant="amber" className="text-[10px]">
                            Doca
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {inc.productName} (NCM {inc.ncm}) •{' '}
                        <strong className="font-mono text-slate-800 dark:text-slate-200">
                          {formatInteger(inc.refusedWeightKg)} kg
                        </strong>
                      </p>
                    </div>

                    {isMitigated ? (
                      <Badge variant="emerald" className="shrink-0">
                        <CheckCircle2 className="h-3 w-3" />
                        Mitigado
                      </Badge>
                    ) : (
                      <Badge variant="crimson" className="shrink-0">
                        <Clock className="h-3 w-3" />
                        Pendente
                      </Badge>
                    )}
                  </div>

                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Diagnóstico IA (&lt;infCpl&gt;)
                      </span>
                      <Badge variant="sage" className="text-[10px]">
                        <Sparkles className="h-2.5 w-2.5 text-emerald-700 dark:text-emerald-400" />
                        {getAiClassificationLabel(inc.aiClassification)} •{' '}
                        {inc.suggestedUsabilityPercent}%
                      </Badge>
                    </div>
                    <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 break-words">
                      &quot;{inc.infCplRaw}&quot;
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  {isMitigated && inc.resolution ? (
                    <div className="text-xs font-mono">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                        +{formatCurrency(inc.resolution.savedBrl)}
                      </span>
                      <span className="mx-1.5 text-slate-300 dark:text-slate-700">•</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        -{formatNumber(inc.resolution.savedCo2eKg, 1)} kgCO2e
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs font-mono">
                      <span className="font-semibold text-crimson-600 dark:text-red-400">
                        {formatCurrency(inc.loadValueBrl + inc.deadFreightBrl)}
                      </span>
                      <span className="mx-1.5 text-slate-300 dark:text-slate-700">•</span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {formatNumber(totalCo2eKg, 1)} kgCO2e
                      </span>
                    </div>
                  )}

                  <Button
                    variant={isMitigated ? 'outline' : 'primary'}
                    size="sm"
                    onClick={() => onOpenTriage(inc)}
                  >
                    {isMitigated ? 'Revisar Destino' : 'Resolver Destino'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
