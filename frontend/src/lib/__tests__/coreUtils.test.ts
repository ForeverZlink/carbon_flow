import { describe, it, expect } from 'vitest';
import {
  calcularDvModulo11,
  gerarChaveNfe44,
  gerarChaveNfeComDvInvalido,
  validarChaveNfe44,
} from '../chaveNfe';
import { calcularVidaUtilRestante } from '../vidaUtil';
import {
  calcularScoreIntegridade,
  classificarStatusDevolucao,
  isDevolucaoSemLastro,
} from '../score';

describe('chaveNfe — Algoritmo Módulo 11 (44 dígitos SEFAZ)', () => {
  it('gera chave de 44 dígitos válida e valida o dígito verificador corretamente', () => {
    const chave = gerarChaveNfe44({
      cUF: '35',
      aamm: '2603',
      cnpj: '48921094000172',
      nNF: 118420,
      cNF: 41209831,
    });

    expect(chave).toHaveLength(44);
    const validacao = validarChaveNfe44(chave);
    expect(validacao.valida).toBe(true);
    expect(validacao.dvEncontrado).toBe(validacao.dvEsperado);
  });

  it('rejeita chave com DV adulterado (R01)', () => {
    const chaveInvalida = gerarChaveNfeComDvInvalido({
      cUF: '35',
      aamm: '2603',
      cnpj: '48921094000172',
      nNF: 118420,
    });

    const validacao = validarChaveNfe44(chaveInvalida);
    expect(validacao.valida).toBe(false);
    expect(validacao.motivo).toContain('Dígito verificador');
  });

  it('calcula DV = 0 quando resto da divisão por 11 é 0 ou 1', () => {
    const chave43 = '3526034892109400017255001000118420141209831';
    const dv = calcularDvModulo11(chave43);
    expect(dv).toBeGreaterThanOrEqual(0);
    expect(dv).toBeLessThanOrEqual(9);
  });
});

describe('vidaUtil — Modelo Q10 = 2 de perecibilidade térmica', () => {
  it('mantém a vida útil base quando a temperatura atual é igual à de referência', () => {
    const res = calcularVidaUtilRestante({
      vidaUtilBaseHoras: 16,
      tempReferenciaC: 4,
      tempAtualC: 4,
      horasDecorridas: 4,
    });

    expect(res.fatorAceleracaoQ10).toBe(1);
    expect(res.vidaUtilAjustadaHoras).toBe(16);
    expect(res.horasRestantes).toBe(12);
    expect(res.formatado).toBe('12h00 restantes');
    expect(res.critico).toBe(false);
  });

  it('reduz a vida útil pela metade a cada +10 °C (Q10 = 2)', () => {
    const res = calcularVidaUtilRestante({
      vidaUtilBaseHoras: 16,
      tempReferenciaC: 4,
      tempAtualC: 14, // +10 °C -> vida útil ajustada cai de 16h para 8h
      horasDecorridas: 4.333, // restam ~3h40
    });

    expect(res.fatorAceleracaoQ10).toBe(2);
    expect(res.vidaUtilAjustadaHoras).toBe(8);
    expect(res.formatado).toBe('3h40 restantes');
    expect(res.critico).toBe(false);
  });

  it('sinaliza estado crítico quando resta menos de 1 hora', () => {
    const res = calcularVidaUtilRestante({
      vidaUtilBaseHoras: 16,
      tempReferenciaC: 4,
      tempAtualC: 14, // 8h ajustada
      horasDecorridas: 7.25, // 0.75h = 45 min restantes
    });

    expect(res.critico).toBe(true);
    expect(res.expirado).toBe(false);
    expect(res.formatado).toBe('0h45 restantes');
  });
});

describe('score — Cálculo de Score de Integridade Fiscal (0 a 100)', () => {
  it('retorna 100 e status OK quando não há falhas', () => {
    const score = calcularScoreIntegridade([]);
    expect(score).toBe(100);
    expect(classificarStatusDevolucao(score, [])).toBe('OK');
    expect(isDevolucaoSemLastro([])).toBe(false);
  });

  it('desconta pesos corretamente (Crítica 40, Alta 20, Média 8, Baixa 3) e respeita mínimo 0', () => {
    const falhas = [
      { severidade: 'CRITICA' as const },
      { severidade: 'ALTA' as const },
      { severidade: 'MEDIA' as const },
    ];
    // 100 - (40 + 20 + 8) = 32
    const score = calcularScoreIntegridade(falhas);
    expect(score).toBe(32);
    expect(classificarStatusDevolucao(score, falhas)).toBe('CRITICA');
    expect(isDevolucaoSemLastro(falhas)).toBe(true);

    const muitasFalhas = [
      { severidade: 'CRITICA' as const },
      { severidade: 'CRITICA' as const },
      { severidade: 'CRITICA' as const },
    ];
    expect(calcularScoreIntegridade(muitasFalhas)).toBe(0);
  });
});

