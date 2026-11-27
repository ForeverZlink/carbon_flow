export interface NatureImpactPreview {
  reductionPercent: number;
  treesPreserved: number;
  mealsSaved: number;
  emptyTripsAvoided: number;
  visibleTreeCount: number;
}

export interface MascotReaction {
  mood: 'encouraging' | 'excited' | 'celebrating';
  headline: string;
  speech: string;
}

const BASELINE_ANNUAL_TREES = 11_200;
const BASELINE_ANNUAL_MEALS = 148_000;
const BASELINE_ANNUAL_EMPTY_TRIPS = 740;

export function clampNatureReduction(value: number): number {
  if (!Number.isFinite(value)) return 25;
  return Math.min(60, Math.max(10, Math.round(value)));
}

export function calculateNatureImpact(reductionPercent: number): NatureImpactPreview {
  const clamped = clampNatureReduction(reductionPercent);
  const ratio = clamped / 100;

  const treesPreserved = Math.round(BASELINE_ANNUAL_TREES * ratio);
  const mealsSaved = Math.round(BASELINE_ANNUAL_MEALS * ratio);
  const emptyTripsAvoided = Math.round(BASELINE_ANNUAL_EMPTY_TRIPS * ratio);

  const normalized = (clamped - 10) / 50;
  const visibleTreeCount = Math.min(11, Math.max(3, Math.round(3 + normalized * 8)));

  return {
    reductionPercent: clamped,
    treesPreserved,
    mealsSaved,
    emptyTripsAvoided,
    visibleTreeCount,
  };
}

export function getMascotReaction(reductionPercent: number): MascotReaction {
  const clamped = clampNatureReduction(reductionPercent);
  if (clamped < 25) {
    return {
      mood: 'encouraging',
      headline: 'Rocco: Já dá pra sentir a diferença.',
      speech: 'Puxa essa barra pra cima — ainda tem muito diesel queimando à toa na estrada.',
    };
  }
  if (clamped < 45) {
    return {
      mood: 'excited',
      headline: 'Rocco: Agora sim estamos falando!',
      speech: 'Dezenas de milhares de refeições salvas e a mata fechando de novo no horizonte.',
    };
  }
  return {
    mood: 'celebrating',
    headline: 'Rocco: Missão cumprida, banca!',
    speech: 'Floresta fechada, comida no destino certo e zero caminhão rodando vazio. É isso.',
  };
}

export function formatPtBrNumber(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}
