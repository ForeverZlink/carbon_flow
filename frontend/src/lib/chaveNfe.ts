/**
 * Utilitário para geração, validação e formatação de chaves de acesso NF-e (44 dígitos)
 * Algoritmo oficial SEFAZ: Módulo 11 com pesos cíclicos de 2 a 9 da direita para a esquerda.
 */

export function calcularDvModulo11(chave43: string): number {
  const limpo = chave43.replace(/\D/g, '');
  if (limpo.length !== 43) {
    throw new Error(`Chave base deve conter exatamente 43 dígitos numéricos (recebido: ${limpo.length}).`);
  }

  let soma = 0;
  let peso = 2;

  for (let i = 42; i >= 0; i--) {
    const digito = Number(limpo[i]);
    soma += digito * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }

  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export interface GerarChaveNfeParams {
  cUF?: string; // 2 dígitos (ex: '35' SP)
  aamm?: string; // 4 dígitos (ex: '2603')
  cnpj?: string; // 14 dígitos
  mod?: string; // 2 dígitos ('55' NF-e)
  serie?: number; // 3 dígitos
  nNF: number; // 9 dígitos
  tpEmis?: number; // 1 dígito ('1' normal)
  cNF?: number; // 8 dígitos código numérico determinístico
}

export function gerarChaveNfe44(params: GerarChaveNfeParams): string {
  const cUF = (params.cUF ?? '35').padStart(2, '0').slice(0, 2);
  const aamm = (params.aamm ?? '2603').padStart(4, '0').slice(0, 4);
  const cnpj = (params.cnpj ?? '48921094000172').replace(/\D/g, '').padStart(14, '0').slice(0, 14);
  const mod = (params.mod ?? '55').padStart(2, '0').slice(0, 2);
  const serie = String(params.serie ?? 1).padStart(3, '0').slice(0, 3);
  const nNF = String(params.nNF).padStart(9, '0').slice(0, 9);
  const tpEmis = String(params.tpEmis ?? 1).slice(0, 1);
  const cNF = String(params.cNF ?? (10000000 + ((params.nNF * 7919) % 89999999)))
    .padStart(8, '0')
    .slice(0, 8);

  const chave43 = `${cUF}${aamm}${cnpj}${mod}${serie}${nNF}${tpEmis}${cNF}`;
  const dv = calcularDvModulo11(chave43);
  return `${chave43}${dv}`;
}

export function gerarChaveNfeComDvInvalido(params: GerarChaveNfeParams): string {
  const valida = gerarChaveNfe44(params);
  const chave43 = valida.slice(0, 43);
  const dvCorreto = Number(valida[43]);
  const dvErrado = (dvCorreto + 1) % 10;
  return `${chave43}${dvErrado}`;
}

export interface ResultadoValidacaoChave {
  valida: boolean;
  motivo?: string;
  dvEsperado?: number;
  dvEncontrado?: number;
  cnpjEmitente?: string;
  ufCodigo?: string;
}

export function validarChaveNfe44(chave: string): ResultadoValidacaoChave {
  const limpo = chave.replace(/\D/g, '');
  if (!limpo) {
    return { valida: false, motivo: 'Chave de acesso ausente ou vazia.' };
  }
  if (limpo.length !== 44) {
    return {
      valida: false,
      motivo: `Tamanho inválido: esperado 44 dígitos, encontrado ${limpo.length}.`,
    };
  }

  const chave43 = limpo.slice(0, 43);
  const dvEncontrado = Number(limpo[43]);
  const dvEsperado = calcularDvModulo11(chave43);

  if (dvEncontrado !== dvEsperado) {
    return {
      valida: false,
      motivo: `Dígito verificador (DV módulo 11) inválido: encontrado ${dvEncontrado}, esperado ${dvEsperado}.`,
      dvEsperado,
      dvEncontrado,
      cnpjEmitente: limpo.slice(6, 20),
      ufCodigo: limpo.slice(0, 2),
    };
  }

  return {
    valida: true,
    dvEsperado,
    dvEncontrado,
    cnpjEmitente: limpo.slice(6, 20),
    ufCodigo: limpo.slice(0, 2),
  };
}

export function mascararChaveNfe(chave: string): string {
  const limpo = chave.replace(/\D/g, '');
  if (limpo.length < 16) return chave || '—';
  return `${limpo.slice(0, 6)}...${limpo.slice(-8)}`;
}

