import React from 'react';
import { ArrowRight, TrendingDown, RotateCcw } from 'lucide-react';
import { Badge, Button, Card, Switch } from '@/components/ui/primitives';
import { WhatIfScenario } from '@/types/carbon';
import { formatCurrency, formatNumber } from '@/lib/utils';

interface SupplierSimulatorProps {
  scenarios: WhatIfScenario[];
  activeScenarioIds: string[];
  onToggleScenario: (scenarioId: string) => void;
  onResetScenarios: () => void;
}

export const SupplierSimulator: React.FC<SupplierSimulatorProps> = ({
  scenarios,
  activeScenarioIds,
  onToggleScenario,
  onResetScenarios,
}) => {
  const activeScenarios = scenarios.filter((s) =>
    activeScenarioIds.includes(s.id)
  );

  const totalSavedCo2 = activeScenarios.reduce(
    (acc, s) => acc + s.reducaoCo2eTon,
    0
  );
  const totalSavedBRL = activeScenarios.reduce(
    (acc, s) => acc + s.economiaFreteBRL,
    0
  );
  const totalPctReduction = activeScenarios.reduce(
    (acc, s) => acc + s.reducaoPercentualLote,
    0
  );

  return (
    <Card className="p-6 flex flex-col justify-between h-full">
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Motor em Dois Tempos: Prevenção + Rota (15 km)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Ative regras preventivas antes da saída (Tempo 1) ou redirecione
              cargas recusadas na doca (Tempo 2).
            </p>
          </div>

          {activeScenarioIds.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetScenarios}
              className="text-xs shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Limpar
            </Button>
          )}
        </div>

        {/* Clean Impact Box */}
        <div
          className={`rounded-xl border p-4 transition-colors ${
            activeScenarios.length > 0
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/35'
              : 'border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60'
          }`}
        >
          {activeScenarios.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <TrendingDown className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <span>Impacto Projetado</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                Abatimento de{' '}
                <strong className="font-mono text-emerald-800 dark:text-emerald-400">
                  {formatNumber(totalSavedCo2, 1)} t CO2e (-
                  {formatNumber(totalPctReduction, 0)}%)
                </strong>{' '}
                e recuperação financeira de{' '}
                <strong className="font-mono text-emerald-800 dark:text-emerald-400">
                  {formatCurrency(totalSavedBRL)}
                </strong>
                .
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span>
                Nenhuma regra ativa. Simule o escoamento no raio de 15 km.
              </span>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onToggleScenario('scen-steel-campinas')}
                className="shrink-0"
              >
                Simular Escoamento 15km
              </Button>
            </div>
          )}
        </div>

        {/* Scenario List */}
        <div className="space-y-3">
          {scenarios.map((scen) => {
            const isChecked = activeScenarioIds.includes(scen.id);
            const isTempo2 = scen.tempoMotor.includes('Tempo 2');
            return (
              <div
                key={scen.id}
                onClick={() => onToggleScenario(scen.id)}
                className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                  isChecked
                    ? 'border-emerald-600 bg-emerald-50/20 dark:bg-emerald-950/20'
                    : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <Badge
                      variant={isTempo2 ? 'sage' : 'slate'}
                      className="text-[10px]"
                    >
                      {scen.tempoMotor}
                    </Badge>
                    <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {scen.titulo}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {scen.detalheTecnico}
                    </p>
                  </div>

                  <div onClick={(e) => e.stopPropagation()} className="pt-0.5">
                    <Switch
                      checked={isChecked}
                      onCheckedChange={() => onToggleScenario(scen.id)}
                      aria-label={scen.titulo}
                    />
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400 font-mono">
                    <span className="text-slate-400 line-through">
                      Retorno {scen.fornecedorAtualDistanciaKm} km
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Desvio {scen.fornecedorNovo.distanciaKm} km (
                      {scen.fornecedorNovo.taxaDevolucaoPct}% Dev)
                    </span>
                  </div>

                  <div className="flex items-center gap-3 font-mono">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      -{formatNumber(scen.reducaoCo2eTon, 1)} t CO2e
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">•</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      +{formatCurrency(scen.economiaFreteBRL)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
};
