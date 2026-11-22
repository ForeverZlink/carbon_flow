import React from 'react';
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { RefusedLoadIncident } from '@/types/carbon';
import { getAiClassificationLabel } from '@/components/TriageModal';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';

interface CriticalIncidentsQueueProps {
  incidents: RefusedLoadIncident[];
  onOpenTriage: (incident: RefusedLoadIncident) => void;
  onOpenManualModal: () => void;
}

export const CriticalIncidentsQueue: React.FC<CriticalIncidentsQueueProps> = ({
  incidents,
  onOpenTriage,
  onOpenManualModal,
}) => {
  const pendingCount = incidents.filter((i) => i.status === 'PENDING').length;

  return (
    <Card className="p-6 border-slate-200/70 shadow-none bg-white space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Fila de Auditoria de Cargas Críticas e Devoluções na Doca
            </h3>
            <Badge variant={pendingCount > 0 ? 'amber' : 'emerald'}>
              {pendingCount > 0
                ? `${pendingCount} aguardando triagem`
                : 'Todas mitigadas'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Diagnóstico automático da tag <code className="font-mono">&lt;infCpl&gt;</code> via IA e triagem de escoamento para evitar aterro e frete morto
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={onOpenManualModal}>
          + Simular / Registrar Recusa
        </Button>
      </div>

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
              className={`rounded-xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                isMitigated
                  ? 'border-emerald-300 bg-emerald-50/30'
                  : 'border-slate-200/80 bg-white hover:border-slate-300'
              }`}
            >
              <div className="space-y-2.5">
                {/* Top Row: Client, NFe & Status */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        NF {inc.nfeNumber}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="text-xs font-bold text-slate-900">
                        {inc.clientName}
                      </span>
                      {inc.source === 'MANUAL_DOCK' && (
                        <Badge variant="amber" className="text-[10px]">
                          Doca Manual
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {inc.productName} (NCM {inc.ncm}) •{' '}
                      <strong className="font-mono text-slate-800">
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

                {/* Discreet Box showing infCpl + AI Diagnosis Badge */}
                <div className="rounded-lg bg-slate-50 border border-slate-200/70 p-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                      Diagnóstico IA (&lt;infCpl&gt;)
                    </span>
                    <Badge variant="sage" className="text-[10px]">
                      <Sparkles className="h-2.5 w-2.5 text-emerald-700" />
                      {getAiClassificationLabel(inc.aiClassification)} •{' '}
                      {inc.suggestedUsabilityPercent}% aproveitável
                    </Badge>
                  </div>
                  <p className="font-mono text-[11px] text-slate-600 line-clamp-2 break-words">
                    "{inc.infCplRaw}"
                  </p>
                </div>
              </div>

              {/* Footer: Impact numbers & Resolver Destino button */}
              <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                {isMitigated && inc.resolution ? (
                  <div className="text-xs font-mono">
                    <span className="font-semibold text-emerald-800">
                      +{formatCurrency(inc.resolution.savedBrl)} salvos
                    </span>
                    <span className="mx-1.5 text-slate-300">•</span>
                    <span className="font-semibold text-emerald-700">
                      -{formatNumber(inc.resolution.savedCo2eKg, 1)} kgCO2e
                    </span>
                  </div>
                ) : (
                  <div className="text-xs font-mono">
                    <span className="font-semibold text-crimson-600">
                      Risco: {formatCurrency(inc.loadValueBrl + inc.deadFreightBrl)}
                    </span>
                    <span className="mx-1.5 text-slate-300">•</span>
                    <span className="text-slate-600">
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
    </Card>
  );
};

