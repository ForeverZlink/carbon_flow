export type OperationScaleId = 'regional' | 'nacional' | 'enterprise';

export interface OperationScalePreset {
  id: OperationScaleId;
  label: string;
  subtitle: string;
  monthlyDocsAudited: number;
  annualReturnExposureBrl: number;
  annualDeadFreightKm: number;
  annualScope3BaselineTons: number;
}

export const OPERATION_SCALES: Record<OperationScaleId, OperationScalePreset> = {
  regional: {
    id: 'regional',
    label: 'Distribuidor Regional',
    subtitle: '1 a 2 CDs · ~4.500 NF-e/mês',
    monthlyDocsAudited: 4_500,
    annualReturnExposureBrl: 2_400_000,
    annualDeadFreightKm: 168_000,
    annualScope3BaselineTons: 310,
  },
  nacional: {
    id: 'nacional',
    label: 'Indústria / Operador Nacional',
    subtitle: '4 a 8 CDs · ~18.000 NF-e/mês',
    monthlyDocsAudited: 18_000,
    annualReturnExposureBrl: 9_600_000,
    annualDeadFreightKm: 640_000,
    annualScope3BaselineTons: 1_180,
  },
  enterprise: {
    id: 'enterprise',
    label: 'Atacado / FMCG Enterprise',
    subtitle: 'Malha multi-estado · +60.000 NF-e/mês',
    monthlyDocsAudited: 65_000,
    annualReturnExposureBrl: 34_000_000,
    annualDeadFreightKm: 2_150_000,
    annualScope3BaselineTons: 3_950,
  },
};

export interface EnterpriseRoiProjection {
  scale: OperationScalePreset;
  efficiencyPercent: number;
  annualMarginRecoveredBrl: number;
  glosaBlockedBrl: number;
  freightAndAssetSavedBrl: number;
  deadFreightKmAvoided: number;
  dieselLitersSaved: number;
  scope3TonsAvoided: number;
  auditHoursSavedPerYear: number;
}

export function clampNatureReduction(value: number): number {
  if (!Number.isFinite(value)) return 30;
  return Math.min(60, Math.max(10, Math.round(value)));
}

export function calculateEnterpriseRoi(
  scaleId: OperationScaleId,
  efficiencyPercent: number
): EnterpriseRoiProjection {
  const scale = OPERATION_SCALES[scaleId] ?? OPERATION_SCALES.nacional;
  const clamped = clampNatureReduction(efficiencyPercent);
  const ratio = clamped / 100;

  const annualMarginRecoveredBrl = Math.round(scale.annualReturnExposureBrl * ratio);
  const glosaBlockedBrl = Math.round(annualMarginRecoveredBrl * 0.42);
  const freightAndAssetSavedBrl = annualMarginRecoveredBrl - glosaBlockedBrl;

  const deadFreightKmAvoided = Math.round(scale.annualDeadFreightKm * ratio);
  const dieselLitersSaved = Math.round(deadFreightKmAvoided * 0.34);
  const scope3TonsAvoided = Math.round(scale.annualScope3BaselineTons * ratio);
  const auditHoursSavedPerYear = Math.round((scale.monthlyDocsAudited * 12 * 0.035));

  return {
    scale,
    efficiencyPercent: clamped,
    annualMarginRecoveredBrl,
    glosaBlockedBrl,
    freightAndAssetSavedBrl,
    deadFreightKmAvoided,
    dieselLitersSaved,
    scope3TonsAvoided,
    auditHoursSavedPerYear,
  };
}

export function formatPtBrNumber(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatPtBrCurrencyCompact(value: number): string {
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return `R$ ${millions.toLocaleString('pt-BR', {
      minimumFractionDigits: millions >= 10 ? 1 : 2,
      maximumFractionDigits: millions >= 10 ? 1 : 2,
    })} mi`;
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}
