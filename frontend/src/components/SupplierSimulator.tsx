import React from 'react';
import {
  ArrowRight,
  TrendingDown,
  RotateCcw,
} from 'lucide-react';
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
    <Card className="p-6 border-slate-200/70 shadow-none flex flex-col justify-between h-full bg-white">
      <div className="space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Motor em Dois Tempos: Prevenção + Triagem em Rota (15 km)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ative as ações para bloquear quebras crônicas antes da saída do caminhão (Tempo 1) ou escoar cargas recusadas na doca para compradores a até 15 km (Tempo 2).
            </p>
          </div>

          {activeScenarioIds.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetScenarios}
              className="text-xs text-slate-500 shrink-0"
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
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-slate-200/70 bg-slate-50/70'
          }`}
        >
          {activeScenarios.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <TrendingDown className="h-4 w-4 text-emerald-700" />
                <span>Impacto Imediato na Margem e no Clima</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                Abatimento projetado de{' '}
                <strong className="font-mono text-emerald-800">
                  {formatNumber(totalSavedCo2, 1)} t CO2e (-{formatNumber(totalPctReduction, 0)}% da quebra)
                </strong>{' '}
                e recuperação financeira de{' '}
                <strong className="font-mono text-emerald-800">
                  {formatCurrency(totalSavedBRL)}
                </strong>{' '}
                (alimento salvo + frete morto evitado).
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Nenhuma regra ativa. Clique ao lado para simular o escoamento no raio de 15 km em Campinas.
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
                className={`cursor-pointer rounded-xl border p-4 transition-all ${
                  isChecked
                    ? 'border-emerald-600 bg-white shadow-sm'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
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
                    <h4 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                      {scen.titulo}
                    </h4>
                    <p className="text-xs text-slate-500">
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

                {/* Clean Comparison Footer */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600 font-mono">
                    <span className="text-slate-400 line-through">
                      Retorno {scen.fornecedorAtualDistanciaKm} km
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="font-semibold text-emerald-700">
                      Desvio {scen.fornecedorNovo.distanciaKm} km ({scen.fornecedorNovo.taxaDevolucaoPct}% Dev)
                    </span>
                  </div>

                  <div className="flex items-center gap-3 font-mono">
                    <span className="font-semibold text-emerald-700">
                      -{formatNumber(scen.reducaoCo2eTon, 1)} t CO2e
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="font-semibold text-slate-800">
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
