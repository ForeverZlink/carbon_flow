/**
 * Modelo termodinâmico de vida útil de alimentos perecíveis baseado em Q10 = 2.
 * A cada +10 °C acima da temperatura de referência, a velocidade de degradação dobra
 * (a vida útil cai pela metade).
 */

export interface CalculoVidaUtilInput {
  vidaUtilBaseHoras: number;
  tempReferenciaC: number;
  tempAtualC: number;
  horasDecorridas: number;
  q10?: number;
}

export interface CalculoVidaUtilOutput {
  vidaUtilAjustadaHoras: number;
  horasRestantes: number;
  minutosRestantesTotal: number;
  percentualRestante: number;
  fatorAceleracaoQ10: number;
  formatado: string;
  critico: boolean; // < 1h restante
  alerta: boolean; // < 3h restantes
  expirado: boolean; // <= 0
}

export function calcularVidaUtilRestante(
  input: CalculoVidaUtilInput
): CalculoVidaUtilOutput {
  const q10 = input.q10 ?? 2;
  const deltaTemp = input.tempAtualC - input.tempReferenciaC;

  // Fator Q10: 2 ^ ((T_atual - T_ref) / 10)
  const fatorAceleracaoQ10 = Math.pow(q10, deltaTemp / 10);

  const vidaUtilAjustadaHoras = Math.max(
    0.1,
    input.vidaUtilBaseHoras / fatorAceleracaoQ10
  );

  const horasRestantes = Math.max(
    0,
    vidaUtilAjustadaHoras - Math.max(0, input.horasDecorridas)
  );

  const minutosRestantesTotal = Math.round(horasRestantes * 60);
  const horasInteiras = Math.floor(minutosRestantesTotal / 60);
  const minutosResto = minutosRestantesTotal % 60;

  const percentualRestante = Math.min(
    100,
    Math.max(0, (horasRestantes / vidaUtilAjustadaHoras) * 100)
  );

  const expirado = minutosRestantesTotal <= 0;
  const critico = !expirado && horasRestantes < 1;
  const alerta = !expirado && !critico && horasRestantes < 3;

  const formatado = expirado
    ? '0h00 restantes (expirado)'
    : `${horasInteiras}h${String(minutosResto).padStart(2, '0')} restantes`;

  return {
    vidaUtilAjustadaHoras: Number(vidaUtilAjustadaHoras.toFixed(2)),
    horasRestantes: Number(horasRestantes.toFixed(2)),
    minutosRestantesTotal,
    percentualRestante: Number(percentualRestante.toFixed(1)),
    fatorAceleracaoQ10: Number(fatorAceleracaoQ10.toFixed(2)),
    formatado,
    critico,
    alerta,
    expirado,
  };
}

