import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Store,
  HeartHandshake,
  Sprout,
  Trash2,
  MapPin,
  Clock,
  Tag,
} from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
} from '@/components/ui/primitives';
import {
  RefusedLoadIncident,
  TriageDestination,
  TriageResolution,
  AiIncidentClassification,
  ReceptorAlcancavel,
} from '@/types/carbon';
import { obterParametrosSincrono } from '@/api/carbonApi';
import { RECEPTORES_MOCK } from '@/mocks/receptoresMock';
import { filtrarReceptoresPorIsocrona } from '@/lib/isocrona';
import { calcularVidaUtilRestante } from '@/lib/vidaUtil';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';

export function getAiClassificationLabel(
  classification: AiIncidentClassification
): string {
  switch (classification) {
    case 'DOCK_DELAY':
      return 'Atraso na doca';
    case 'PHYSICAL_DAMAGE':
      return 'Avaria física na caixa';
    case 'COLD_CHAIN_BREAK':
      return 'Quebra de temperatura';
    case 'COMMERCIAL_ERROR':
      return 'Erro comercial / pedido';
  }
}

interface TriageModalProps {
  incident: RefusedLoadIncident | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmResolution: (resolution: TriageResolution) => void;
}

const DESTINATION_CARDS: {
  id: TriageDestination;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ElementType;
}[] = [
  {
    id: 'REDIRECT_DISCOUNT',
    title: 'Redirecionar com Desconto',
    subtitle:
      'Revenda imediata a comprador alcançável na isócrona; recupera valor e evita 100% do metano.',
    badge: 'Recupera até 70% R$',
    icon: Store,
  },
  {
    id: 'FOOD_BANK_DONATION',
    title: 'Doar para Banco de Alimentos',
    subtitle:
      'Abate 100% do metano em aterro e preserva a função nutricional com Termo de Doação (Lei 14.016).',
    badge: 'Impacto Social + 100% Clima',
    icon: HeartHandshake,
  },
  {
    id: 'COMPOSTING',
    title: 'Compostagem Industrial',
    subtitle:
      'Quando impróprio para consumo humano; abate 85% do metano de aterro sanitário com MTR/CDF.',
    badge: 'Abate 85% Metano (CH4)',
    icon: Sprout,
  },
  {
    id: 'LANDFILL',
    title: 'Descarte em Aterro Sanitário',
    subtitle:
      'Cenário base sem mitigação; perda total da mercadoria, frete morto e emissão integral de metano.',
    badge: 'Sem Abatimento (0%)',
    icon: Trash2,
  },
];

export const TriageModal: React.FC<TriageModalProps> = ({
  incident,
  open,
  onOpenChange,
  onConfirmResolution,
}) => {
  const [usabilityPercent, setUsabilityPercent] = useState<number>(90);
  const [destination, setDestination] =
    useState<TriageDestination>('REDIRECT_DISCOUNT');
  const [targetLocationId, setTargetLocationId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const parametros = obterParametrosSincrono();

  const fatorNcm = useMemo(() => {
    if (!incident) return parametros.fatoresNcm[0];
    return (
      parametros.fatoresNcm.find((f) =>
        incident.ncm.replace(/\D/g, '').startsWith(f.ncm.replace(/\D/g, '').slice(0, 4))
      ) ?? parametros.fatoresNcm[0]
    );
  }, [incident, parametros]);

  const vidaUtil = useMemo(() => {
    return calcularVidaUtilRestante({
      vidaUtilBaseHoras: fatorNcm.vidaUtilBaseHoras,
      tempReferenciaC: fatorNcm.tempReferenciaC,
      tempAtualC: incident?.tempC ?? fatorNcm.tempReferenciaC + 6,
      horasDecorridas: incident?.elapsedHours ?? 3.2,
    });
  }, [fatorNcm, incident]);

  // Filtra receptores alcançáveis dentro da isócrona de vida útil restante
  const receptoresAlcancaveis: ReceptorAlcancavel[] = useMemo(() => {
    if (!incident) return [];
    const lat = incident.docaLat ?? -22.9099;
    const lng = incident.docaLng ?? -47.0626;
    const todos = filtrarReceptoresPorIsocrona(
      lat,
      lng,
      RECEPTORES_MOCK,
      Math.max(25, vidaUtil.minutosRestantesTotal),
      parametros.velocidadeMediaUrbanaKmh.valor
    );

    if (destination === 'REDIRECT_DISCOUNT') {
      return todos.filter(
        (r) =>
          (r.tipo === 'ATACAREJO' || r.tipo === 'COZINHA') && r.dentroDaJanela
      );
    }
    if (destination === 'FOOD_BANK_DONATION') {
      return todos.filter(
        (r) => r.tipo === 'BANCO_ALIMENTOS' && r.dentroDaJanela
      );
    }
    if (destination === 'COMPOSTING') {
      return todos.filter((r) => r.tipo === 'COMPOSTAGEM');
    }
    return [];
  }, [incident, destination, vidaUtil.minutosRestantesTotal, parametros]);

  useEffect(() => {
    if (incident) {
      setUsabilityPercent(
        incident.resolution?.usabilityPercent ??
          incident.suggestedUsabilityPercent
      );
      setDestination(
        incident.resolution?.destination ?? 'REDIRECT_DISCOUNT'
      );
    }
  }, [incident]);

  useEffect(() => {
    if (receptoresAlcancaveis.length > 0) {
      setTargetLocationId(receptoresAlcancaveis[0].id);
    } else {
      setTargetLocationId('');
    }
  }, [receptoresAlcancaveis]);

  // Cálculo de Preço Sugerido ancorado no Valor de Referência (Parâmetro) × Aproveitamento
  const calculations = useMemo(() => {
    if (!incident) {
      return {
        savedBrl: 0,
        savedCo2eKg: 0,
        savedCo2eRangeKg: [0, 0] as [number, number],
        precoSugeridoKgBrl: 0,
        descontoSugeridoPct: 0,
      };
    }

    const ratio = Math.max(0, Math.min(100, usabilityPercent)) / 100;
    const {
      productionCo2eKg,
      landfillMethaneCo2eKg,
      transportCo2eKg,
    } = incident.emissions;

    const fatorRecuperacaoRevenda =
      parametros.recuperacaoDestinoPct.REDIRECT_DISCOUNT.valorPct / 100;

    // Preço sugerido por kg = Preço de Referência (Parâmetro) * Aproveitamento * Fator Recuperação
    const precoSugeridoKgBrl = Number(
      (
        fatorNcm.precoReferenciaBrlKg *
        ratio *
        fatorRecuperacaoRevenda
      ).toFixed(2)
    );
    const descontoSugeridoPct = Math.round(
      Math.max(
        10,
        (1 - precoSugeridoKgBrl / Math.max(1, fatorNcm.precoReferenciaBrlKg)) *
          100
      )
    );

    let savedBrl = 0;
    let savedCo2eKg = 0;

    switch (destination) {
      case 'REDIRECT_DISCOUNT':
        savedBrl =
          incident.loadValueBrl * fatorRecuperacaoRevenda * ratio +
          incident.deadFreightBrl * 0.55;
        savedCo2eKg =
          (productionCo2eKg + landfillMethaneCo2eKg) * ratio +
          transportCo2eKg * 0.5;
        break;

      case 'FOOD_BANK_DONATION':
        savedBrl = incident.deadFreightBrl * 0.55;
        savedCo2eKg =
          (productionCo2eKg + landfillMethaneCo2eKg) * ratio +
          transportCo2eKg * 0.5;
        break;

      case 'COMPOSTING':
        savedBrl = incident.deadFreightBrl * 0.35;
        savedCo2eKg =
          landfillMethaneCo2eKg *
          (parametros.recuperacaoDestinoPct.COMPOSTING.abateMetanoPct / 100);
        break;

      case 'LANDFILL':
      default:
        savedBrl = 0;
        savedCo2eKg = 0;
        break;
    }

    const minCo2 = Number(
      (savedCo2eKg * (1 - fatorNcm.incertezaMinPct / 100)).toFixed(1)
    );
    const maxCo2 = Number(
      (savedCo2eKg * (1 + fatorNcm.incertezaMaxPct / 100)).toFixed(1)
    );

    return {
      savedBrl: Math.round(savedBrl),
      savedCo2eKg: Number(savedCo2eKg.toFixed(1)),
      savedCo2eRangeKg: [minCo2, maxCo2] as [number, number],
      precoSugeridoKgBrl,
      descontoSugeridoPct,
    };
  }, [incident, usabilityPercent, destination, fatorNcm, parametros]);

  if (!incident) return null;

  const needsRouteSelect =
    destination === 'REDIRECT_DISCOUNT' ||
    destination === 'FOOD_BANK_DONATION' ||
    destination === 'COMPOSTING';

  const handleConfirm = async () => {
    setIsSubmitting(true);
    const selectedLoc = receptoresAlcancaveis.find(
      (l) => l.id === targetLocationId
    );

    const resolution: TriageResolution = {
      incidentId: incident.id,
      destination,
      usabilityPercent,
      targetLocationId: needsRouteSelect ? targetLocationId : 'LANDFILL_DEFAULT',
      targetLocationName: selectedLoc?.nome,
      suggestedPricePerKgBrl: calculations.precoSugeridoKgBrl,
      savedBrl: calculations.savedBrl,
      savedCo2eKg: calculations.savedCo2eKg,
      savedCo2eRangeKg: calculations.savedCo2eRangeKg,
    };

    onConfirmResolution(resolution);
    setIsSubmitting(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <div className="space-y-4 min-w-0 w-full pr-1">
          {/* Header */}
          <div className="space-y-2 border-b border-slate-100 pb-3.5">
            <div className="flex flex-wrap items-center gap-2 pr-6">
              <Badge variant="crimson">NF #{incident.nfeNumber}</Badge>
              <Badge variant="sage">
                <Sparkles className="h-3 w-3 text-emerald-700" />
                {getAiClassificationLabel(incident.aiClassification)} •{' '}
                {incident.suggestedUsabilityPercent}% aproveitável
              </Badge>
              <Badge variant={vidaUtil.critico ? 'crimson' : 'amber'}>
                <Clock className="h-3 w-3" />
                Janela Q10: {vidaUtil.formatado}
              </Badge>
            </div>

            <h3 className="text-base font-bold text-slate-900 break-words">
              Triagem de Destino — {incident.productName} (NCM {incident.ncm})
            </h3>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                Cliente: <strong className="text-slate-900">{incident.clientName}</strong>
              </span>
              <span>
                Peso:{' '}
                <strong className="font-mono text-slate-900">
                  {formatInteger(incident.refusedWeightKg)} kg
                </strong>
              </span>
              <span>
                Mercadoria:{' '}
                <strong className="font-mono text-crimson-600">
                  {formatCurrency(incident.loadValueBrl)}
                </strong>
              </span>
            </div>
          </div>

          {/* 1. Slider de Aproveitamento + Preço Sugerido Ancorado */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="usability-slider"
                className="text-xs font-semibold text-slate-800"
              >
                1. Aproveitamento Físico da Carga (0% a 100%)
              </label>
              <span className="font-mono text-sm font-bold text-emerald-700">
                {usabilityPercent}% ({Math.round((incident.refusedWeightKg * usabilityPercent) / 100)} kg)
              </span>
            </div>

            <input
              id="usability-slider"
              type="range"
              min={0}
              max={100}
              step={5}
              value={usabilityPercent}
              onChange={(e) => setUsabilityPercent(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
            />

            {destination === 'REDIRECT_DISCOUNT' && (
              <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-200/70">
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <Tag className="h-3.5 w-3.5 text-emerald-700" />
                  Preço de referência (Parâmetro NCM):{' '}
                  <strong className="font-mono">
                    {formatCurrency(fatorNcm.precoReferenciaBrlKg)}/kg
                  </strong>
                </span>
                <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Preço Sugerido: {formatCurrency(calculations.precoSugeridoKgBrl)}/kg (-
                  {calculations.descontoSugeridoPct}% desc.)
                </span>
              </div>
            )}
          </div>

          {/* 2. Seletor de Destino (4 cards) */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-800 block">
              2. Selecione o Destino Operacional
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DESTINATION_CARDS.map((card) => {
                const Icon = card.icon;
                const isSelected = destination === card.id;
                return (
                  <div
                    key={card.id}
                    onClick={() => setDestination(card.id)}
                    className={`cursor-pointer rounded-xl border p-3 transition-all flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-slate-800" />
                        <span className="text-xs font-bold text-slate-900">
                          {card.title}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {card.subtitle}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Receptor Filtrado pela Isócrona */}
          {needsRouteSelect && (
            <div className="space-y-1.5">
              <label
                htmlFor="route-target-select"
                className="text-xs font-semibold text-slate-800 flex items-center gap-1.5"
              >
                <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                3. Receptor Alcançável na Isócrona ({receptoresAlcancaveis.length}{' '}
                disponíveis dentro da janela)
              </label>
              <select
                id="route-target-select"
                value={targetLocationId}
                onChange={(e) => setTargetLocationId(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {receptoresAlcancaveis.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.nome} — {loc.tempoEstimadoMinutos} min ({loc.distanciaKm}{' '}
                    km • Cap. {loc.capacidadeRecebimentoKg} kg)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Rodapé com R$ recuperado e kgCO2e evitado + faixa mín-máx */}
          <div className="rounded-xl border border-slate-900 bg-slate-900 text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Recuperação Financeira
                </span>
                <span className="font-mono text-lg font-bold text-emerald-400">
                  +{formatCurrency(calculations.savedBrl)}
                </span>
              </div>

              <div className="h-8 w-px bg-slate-800 hidden sm:block" />

              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  Emissões Evitadas (c/ Faixa Mín–Máx)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-lg font-bold text-white">
                    -{formatNumber(calculations.savedCo2eKg, 1)} kg CO2e
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    ({formatNumber(calculations.savedCo2eRangeKg[0], 0)} –{' '}
                    {formatNumber(calculations.savedCo2eRangeKg[1], 0)} kg)
                  </span>
                </div>
              </div>
            </div>

            <Button
              variant="primary"
              size="md"
              disabled={isSubmitting}
              onClick={handleConfirm}
              className="shrink-0"
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirmar Destino
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
