import {
  Falha,
  PesosScoreIntegridade,
  StatusIntegridadeDevolucao,
} from '@/types/carbon';

export const PESOS_SCORE_PADRAO: PesosScoreIntegridade = {
  CRITICA: 40,
  ALTA: 20,
  MEDIA: 8,
  BAIXA: 3,
};

/**
 * Calcula o score de integridade fiscal de uma NF-e de devolução (0 a 100).
 * Fórmula: 100 - soma(penalidade por falha), mínimo 0.
 */
export function calcularScoreIntegridade(
  falhas: Pick<Falha, 'severidade'>[],
  pesos: PesosScoreIntegridade = PESOS_SCORE_PADRAO
): number {
  const penalidadeTotal = falhas.reduce((acc, f) => {
    const peso = pesos[f.severidade] ?? 0;
    return acc + peso;
  }, 0);

  return Math.max(0, 100 - penalidadeTotal);
}

export function classificarStatusDevolucao(
  score: number,
  falhas: Pick<Falha, 'severidade'>[]
): StatusIntegridadeDevolucao {
  const temCritica = falhas.some((f) => f.severidade === 'CRITICA');
  if (temCritica || score < 50) {
    return 'CRITICA';
  }
  if (falhas.length > 0 || score < 90) {
    return 'SUSPEITA';
  }
  return 'OK';
}

/**
 * Verifica se a devolução entra no KPI "R$ devolvido sem lastro"
 * (soma do valor das devoluções com pelo menos uma falha Crítica ou Alta).
 */
export function isDevolucaoSemLastro(
  falhas: Pick<Falha, 'severidade'>[]
): boolean {
  return falhas.some(
    (f) => f.severidade === 'CRITICA' || f.severidade === 'ALTA'
  );
}

