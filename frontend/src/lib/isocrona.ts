import { Receptor, ReceptorAlcancavel } from '@/types/carbon';

export interface IsocronaResult {
  centro: [number, number];
  minutos: number;
  velocidadeMediaKmh: number;
  raioMedioKm: number;
  poligono: [number, number][];
  rotulo: string;
}

/**
 * Adapter de Isócrona por tempo de rota.
 * Contrato pronto para futura troca por chamada OSRM / Valhalla (/isochrone).
 * No front-end sem backend, gera um polígono determinístico que simula a malha viária
 * em torno da doca com base na janela de tempo e velocidade média parametrizável.
 */
export function getIsocrona(
  lat: number,
  lng: number,
  minutos: number,
  velocidadeMediaKmh = 38
): IsocronaResult {
  const minutosSeguros = Math.max(5, Math.min(240, minutos));
  // Fator de sinuosidade viária urbana/periurbana (~0.78 do deslocamento linear)
  const alcanceLinearKm = (minutosSeguros / 60) * velocidadeMediaKmh * 0.78;
  const raioMedioKm = Math.max(1.5, Number(alcanceLinearKm.toFixed(2)));

  const numVertices = 24;
  const poligono: [number, number][] = [];

  // Modulação angular determinística para simular eixos rodoviários (ex: Anhanguera/Bandeirantes)
  const seed = Math.abs(Math.round(lat * 1000 + lng * 1000));

  for (let i = 0; i < numVertices; i++) {
    const angulo = (2 * Math.PI * i) / numVertices;
    const deformacaoEixo =
      1 +
      0.18 * Math.cos(2 * angulo + (seed % 7)) +
      0.09 * Math.sin(3 * angulo);

    const distKm = raioMedioKm * deformacaoEixo;
    const dLat = distKm / 111.32;
    const dLng = distKm / (111.32 * Math.cos((lat * Math.PI) / 180));

    poligono.push([
      Number((lat + dLat * Math.sin(angulo)).toFixed(5)),
      Number((lng + dLng * Math.cos(angulo)).toFixed(5)),
    ]);
  }

  return {
    centro: [lat, lng],
    minutos: minutosSeguros,
    velocidadeMediaKmh,
    raioMedioKm,
    poligono,
    rotulo: `isócrona simulada (${minutosSeguros} min • ${velocidadeMediaKmh} km/h)`,
  };
}

/**
 * Distância Haversine em km multiplicada por fator de rota viária (1.28x).
 */
export function calcularDistanciaViariaKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const linearKm = R * c;
  return Number((linearKm * 1.28).toFixed(1));
}

export function filtrarReceptoresPorIsocrona(
  docaLat: number,
  docaLng: number,
  receptores: Receptor[],
  minutosJanela: number,
  velocidadeMediaKmh = 38
): ReceptorAlcancavel[] {
  return receptores
    .map((rec) => {
      const distanciaKm = calcularDistanciaViariaKm(
        docaLat,
        docaLng,
        rec.lat,
        rec.lng
      );
      const tempoEstimadoMinutos = Math.max(
        3,
        Math.round((distanciaKm / velocidadeMediaKmh) * 60)
      );
      const dentroDaJanela = tempoEstimadoMinutos <= minutosJanela;

      return {
        ...rec,
        distanciaKm,
        tempoEstimadoMinutos,
        dentroDaJanela,
      };
    })
    .sort((a, b) => a.tempoEstimadoMinutos - b.tempoEstimadoMinutos);
}

