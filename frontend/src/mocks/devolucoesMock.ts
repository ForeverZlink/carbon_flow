import {
  Devolucao,
  Falha,
  NotaFiscalSaidaMock,
  PesosScoreIntegridade,
} from '@/types/carbon';
import {
  gerarChaveNfe44,
  gerarChaveNfeComDvInvalido,
} from '@/lib/chaveNfe';
import {
  calcularScoreIntegridade,
  classificarStatusDevolucao,
  PESOS_SCORE_PADRAO,
} from '@/lib/score';

export const CNPJ_DISTRIBUIDOR_MATRIZ = '48921094000172'; // GreenHarvest CD São Paulo

interface ClienteSeed {
  cod: string;
  nome: string;
  cnpj: string;
  cidadeUf: string;
  uf: string;
  cUF: string;
  docaLat: number;
  docaLng: number;
  distanciaRotaKm: number;
}

const CLIENTES_SEED: ClienteSeed[] = [
  {
    cod: 'CLI-00104',
    nome: 'Supermercados Bandeirantes Campinas S.A.',
    cnpj: '61412890000148',
    cidadeUf: 'Campinas - SP',
    uf: 'SP',
    cUF: '35',
    docaLat: -22.9099,
    docaLng: -47.0626,
    distanciaRotaKm: 98,
  },
  {
    cod: 'CLI-00219',
    nome: 'Rede HortiSul Atacadista Ribeirão Ltda',
    cnpj: '19283746000115',
    cidadeUf: 'Ribeirão Preto - SP',
    uf: 'SP',
    cUF: '35',
    docaLat: -21.1704,
    docaLng: -47.8103,
    distanciaRotaKm: 314,
  },
  {
    cod: 'CLI-00385',
    nome: 'Hipermercados Litoral Sul Baixada S.A.',
    cnpj: '08712904000192',
    cidadeUf: 'Santos - SP',
    uf: 'SP',
    cUF: '35',
    docaLat: -23.9618,
    docaLng: -46.3322,
    distanciaRotaKm: 78,
  },
  {
    cod: 'CLI-00412',
    nome: 'Atacadão Vale do Paraíba Distribuidora Ltda',
    cnpj: '33891204000155',
    cidadeUf: 'São José dos Campos - SP',
    uf: 'SP',
    cUF: '35',
    docaLat: -23.1896,
    docaLng: -45.8841,
    distanciaRotaKm: 94,
  },
  {
    cod: 'CLI-00509',
    nome: 'Central Sul de Minas Supermercados S.A.',
    cnpj: '24719820000161',
    cidadeUf: 'Pouso Alegre - MG',
    uf: 'MG',
    cUF: '31',
    docaLat: -22.2308,
    docaLng: -45.9364,
    distanciaRotaKm: 204,
  },
];

interface ItemSeed {
  cProd: string;
  xProd: string;
  ncm: string;
  uCom: string;
  precoBaseKg: number;
  tempIdealC: number;
}

const ITENS_SEED: ItemSeed[] = [
  {
    cProd: 'ITM-0810',
    xProd: 'Morango Fresco Bandeja 250g (Caixa 12 un)',
    ncm: '0810.10.00',
    uCom: 'KG',
    precoBaseKg: 16.5,
    tempIdealC: 4,
  },
  {
    cProd: 'ITM-0705',
    xProd: 'Mix Alface Americana & Rúcula Hidropônica Lavada',
    ncm: '0705.11.00',
    uCom: 'KG',
    precoBaseKg: 8.2,
    tempIdealC: 4,
  },
  {
    cProd: 'ITM-0702',
    xProd: 'Tomate Italiano / Carmem Selecionado (Cx 20kg)',
    ncm: '0702.00.00',
    uCom: 'KG',
    precoBaseKg: 6.4,
    tempIdealC: 10,
  },
  {
    cProd: 'ITM-0201',
    xProd: 'Carne Bovina Resfriada Alcatra / Contrafilé Vácuo',
    ncm: '0201.30.00',
    uCom: 'KG',
    precoBaseKg: 38.0,
    tempIdealC: 2,
  },
  {
    cProd: 'ITM-0406',
    xProd: 'Queijo Mussarela Peça Refrigerada 4kg',
    ncm: '0406.10.10',
    uCom: 'KG',
    precoBaseKg: 31.5,
    tempIdealC: 4,
  },
];

/**
 * Notas Fiscais de Saída (finNFe=1) com chaves válidas de 44 dígitos (DV módulo 11)
 * para uso imediato no formulário "Registrar recusa na doca" e no Modo Demo.
 */
export const NOTAS_SAIDA_MOCK: NotaFiscalSaidaMock[] = [
  {
    chave: gerarChaveNfe44({
      cUF: '35',
      aamm: '2603',
      cnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
      nNF: 118420,
      cNF: 41209831,
    }),
    numero: '000.118.420',
    serie: '001',
    dhEmi: '2026-03-27T05:15:00-03:00',
    clienteCod: 'CLI-00104',
    clienteNome: 'Supermercados Bandeirantes Campinas S.A.',
    clienteCnpj: '61412890000148',
    cidadeUf: 'Campinas - SP',
    docaLat: -22.9099,
    docaLng: -47.0626,
    distanciaRotaKm: 98,
    itens: [
      {
        cProd: 'ITM-0810',
        xProd: 'Morango Fresco Bandeja 250g (Caixa 12 un)',
        ncm: '0810.10.00',
        qtdEnviadaKg: 800,
        valorUnitBrl: 16.5,
        tempIdealC: 4,
      },
      {
        cProd: 'ITM-0702',
        xProd: 'Tomate Italiano / Carmem Selecionado (Cx 20kg)',
        ncm: '0702.00.00',
        qtdEnviadaKg: 1200,
        valorUnitBrl: 6.4,
        tempIdealC: 10,
      },
    ],
  },
  {
    chave: gerarChaveNfe44({
      cUF: '35',
      aamm: '2603',
      cnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
      nNF: 118590,
      cNF: 52318942,
    }),
    numero: '000.118.590',
    serie: '001',
    dhEmi: '2026-03-27T04:40:00-03:00',
    clienteCod: 'CLI-00219',
    clienteNome: 'Rede HortiSul Atacadista Ribeirão Ltda',
    clienteCnpj: '19283746000115',
    cidadeUf: 'Ribeirão Preto - SP',
    docaLat: -21.1704,
    docaLng: -47.8103,
    distanciaRotaKm: 314,
    itens: [
      {
        cProd: 'ITM-0705',
        xProd: 'Mix Alface Americana & Rúcula Hidropônica Lavada',
        ncm: '0705.11.00',
        qtdEnviadaKg: 950,
        valorUnitBrl: 8.2,
        tempIdealC: 4,
      },
      {
        cProd: 'ITM-0406',
        xProd: 'Queijo Mussarela Peça Refrigerada 4kg',
        ncm: '0406.10.10',
        qtdEnviadaKg: 600,
        valorUnitBrl: 31.5,
        tempIdealC: 4,
      },
    ],
  },
  {
    chave: gerarChaveNfe44({
      cUF: '35',
      aamm: '2603',
      cnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
      nNF: 118715,
      cNF: 63429053,
    }),
    numero: '000.118.715',
    serie: '001',
    dhEmi: '2026-03-27T06:10:00-03:00',
    clienteCod: 'CLI-00385',
    clienteNome: 'Hipermercados Litoral Sul Baixada S.A.',
    clienteCnpj: '08712904000192',
    cidadeUf: 'Santos - SP',
    docaLat: -23.9618,
    docaLng: -46.3322,
    distanciaRotaKm: 78,
    itens: [
      {
        cProd: 'ITM-0201',
        xProd: 'Carne Bovina Resfriada Alcatra / Contrafilé Vácuo',
        ncm: '0201.30.00',
        qtdEnviadaKg: 500,
        valorUnitBrl: 38.0,
        tempIdealC: 2,
      },
      {
        cProd: 'ITM-0702',
        xProd: 'Tomate Italiano / Carmem Selecionado (Cx 20kg)',
        ncm: '0702.00.00',
        qtdEnviadaKg: 1500,
        valorUnitBrl: 6.4,
        tempIdealC: 10,
      },
    ],
  },
];

function montarXmlDevolucao(params: {
  chaveDev: string;
  refNFe: string;
  nNF: string;
  dhEmi: string;
  emitCnpj: string;
  emitNome: string;
  emitUf: string;
  destCnpj: string;
  destNome: string;
  destUf: string;
  cfop: string;
  cProd: string;
  xProd: string;
  ncm: string;
  uCom: string;
  qCom: number;
  vUnCom: number;
  vProd: number;
  infCpl: string;
}): string {
  return `<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">
  <NFe>
    <infNFe Id="NFe${params.chaveDev}" versao="4.00">
      <ide>
        <cUF>${params.emitUf === 'MG' ? '31' : '35'}</cUF>
        <natOp>DEVOLUCAO DE COMPRA PARA COMERCIALIZACAO</natOp>
        <mod>55</mod>
        <serie>1</serie>
        <nNF>${params.nNF}</nNF>
        <dhEmi>${params.dhEmi}</dhEmi>
        <tpNF>1</tpNF>
        <finNFe>4</finNFe>
        <NFref>
          <refNFe>${params.refNFe}</refNFe>
        </NFref>
      </ide>
      <emit>
        <CNPJ>${params.emitCnpj}</CNPJ>
        <xNome>${params.emitNome}</xNome>
        <enderEmit><UF>${params.emitUf}</UF></enderEmit>
      </emit>
      <dest>
        <CNPJ>${params.destCnpj}</CNPJ>
        <xNome>${params.destNome}</xNome>
        <enderDest><UF>${params.destUf}</UF></enderDest>
      </dest>
      <det nItem="1">
        <prod>
          <cProd>${params.cProd}</cProd>
          <xProd>${params.xProd}</xProd>
          <NCM>${params.ncm.replace(/\D/g, '')}</NCM>
          <CFOP>${params.cfop}</CFOP>
          <uCom>${params.uCom}</uCom>
          <qCom>${params.qCom.toFixed(2)}</qCom>
          <vUnCom>${params.vUnCom.toFixed(2)}</vUnCom>
          <vProd>${params.vProd.toFixed(2)}</vProd>
        </prod>
      </det>
      <infAdic>
        <infCpl>${params.infCpl}</infCpl>
      </infAdic>
    </infNFe>
  </NFe>
</nfeProc>`;
}

/**
 * Gera de forma 100% determinística 60 NF-es de devolução (finNFe=4):
 * - 40 com falhas plantadas cobrindo as 12 regras (R01 a R12)
 * - 20 limpas (status OK, score 100)
 */
export function gerarDevolucoesSeed(
  pesos: PesosScoreIntegridade = PESOS_SCORE_PADRAO
): Devolucao[] {
  const lista: Devolucao[] = [];

  for (let idx = 0; idx < 60; idx++) {
    const nNFDev = 45800 + idx + 1;
    const nNFRef = 118000 + ((idx * 17) % 900);
    const cliente = CLIENTES_SEED[idx % CLIENTES_SEED.length];
    const item = ITENS_SEED[idx % ITENS_SEED.length];

    const diaMes = String(1 + (idx % 27)).padStart(2, '0');
    const hora = String(7 + (idx % 11)).padStart(2, '0');
    const dhEmi = `2026-03-${diaMes}T${hora}:24:00-03:00`;

    const chaveDev = gerarChaveNfe44({
      cUF: cliente.cUF,
      aamm: '2603',
      cnpj: cliente.cnpj,
      nNF: nNFDev,
    });

    let refNFe = gerarChaveNfe44({
      cUF: '35',
      aamm: '2603',
      cnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
      nNF: nNFRef,
    });

    const qtdVendidaOriginalKg = 400 + ((idx * 65) % 800);
    let qtdDevolvidaKg = Math.round(qtdVendidaOriginalKg * (0.15 + ((idx % 4) * 0.08)));
    let vUnCom = item.precoBaseKg;
    let cfop = cliente.uf === 'SP' ? '5202' : '6202';
    let emitCnpj = cliente.cnpj;
    let destCnpj = CNPJ_DISTRIBUIDOR_MATRIZ;
    let cProdXml = item.cProd;
    let infCpl = `DEVOLUCAO PARCIAL REF NF ${nNFRef} (${cliente.cod}) - ${qtdDevolvidaKg} KG RECUSADOS NA DOCA POR ATRASO JANELA DESCARGA. TEMP BAU ${item.tempIdealC + 1}C.`;

    const falhas: Falha[] = [];

    // Primeiros 40 registros contêm falhas plantadas determinísticas; últimos 20 são limpos
    if (idx < 40) {
      const PadraoFalha = idx % 12;

      switch (PadraoFalha) {
        case 0: {
          // R01: REFNFE_AUSENTE_OU_DV_INVALIDO (Crítica) + R11
          refNFe = gerarChaveNfeComDvInvalido({
            cUF: '35',
            aamm: '2603',
            cnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
            nNF: nNFRef,
          });
          const chaveCorreta = gerarChaveNfe44({
            cUF: '35',
            aamm: '2603',
            cnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
            nNF: nNFRef,
          });
          falhas.push({
            regra: 'R01 REFNFE_AUSENTE_OU_DV_INVALIDO',
            severidade: 'CRITICA',
            descricao:
              'Chave referenciada em <refNFe> apresenta dígito verificador (DV módulo 11) inválido.',
            xpath: '/nfeProc/NFe/infNFe/ide/NFref/refNFe',
            encontrado: `${refNFe} (DV=${refNFe[43]})`,
            esperado: `${chaveCorreta} (DV=${chaveCorreta[43]})`,
          });
          break;
        }

        case 1: {
          // R02: REFNFE_NAO_PERTENCE (Crítica)
          const cnpjTerceiro = '77901234000188';
          refNFe = gerarChaveNfe44({
            cUF: '35',
            aamm: '2603',
            cnpj: cnpjTerceiro,
            nNF: nNFRef,
          });
          falhas.push({
            regra: 'R02 REFNFE_NAO_PERTENCE',
            severidade: 'CRITICA',
            descricao:
              'CNPJ embutido na chave <refNFe> (posições 7–20) não pertence ao distribuidor destinatário da devolução.',
            xpath: '/nfeProc/NFe/infNFe/ide/NFref/refNFe',
            encontrado: `CNPJ na chave: ${cnpjTerceiro}`,
            esperado: `CNPJ Matriz: ${CNPJ_DISTRIBUIDOR_MATRIZ}`,
          });
          break;
        }

        case 2: {
          // R03: PARTES_INVERTIDAS (Crítica)
          emitCnpj = CNPJ_DISTRIBUIDOR_MATRIZ;
          destCnpj = cliente.cnpj;
          falhas.push({
            regra: 'R03 PARTES_INVERTIDAS',
            severidade: 'CRITICA',
            descricao:
              'CNPJ do emitente da NF-e de devolução coincide com o próprio distribuidor em operação declarada como devolução de cliente.',
            xpath: '/nfeProc/NFe/infNFe/emit/CNPJ',
            encontrado: emitCnpj,
            esperado: cliente.cnpj,
          });
          break;
        }

        case 3: {
          // R04: QTD_DEVOLVIDA_EXCEDE_VENDIDA (Crítica) + R12
          qtdDevolvidaKg = qtdVendidaOriginalKg + 180;
          infCpl = `DEVOLUCAO TOTAL + SALDO ANTERIOR REF NF ${nNFRef} - PESO APURADO ${qtdDevolvidaKg} KG.`;
          falhas.push({
            regra: 'R04 QTD_DEVOLVIDA_EXCEDE_VENDIDA',
            severidade: 'CRITICA',
            descricao:
              'Soma da quantidade devolvida para o par (refNFe + cProd) supera a quantidade total faturada na NF-e de saída original.',
            xpath: '/nfeProc/NFe/infNFe/det[@nItem="1"]/prod/qCom',
            encontrado: `${qtdDevolvidaKg.toFixed(2)} KG`,
            esperado: `<= ${qtdVendidaOriginalKg.toFixed(2)} KG (vendido na NF ${nNFRef})`,
          });
          falhas.push({
            regra: 'R12 SEM_EVIDENCIA_LOGISTICA',
            severidade: 'BAIXA',
            descricao:
              'Não foi localizado evento 210240 (Operação não Realizada) nem CT-e de retorno vinculado à chave.',
            xpath: '/nfeProc/NFe/infNFe/ide/NFref',
            encontrado: 'Sem protocolo CT-e / MDF-e de retorno',
            esperado: 'Evento SEFAZ 210240 ou CT-e Mod. 57 referenciado',
          });
          break;
        }

        case 4: {
          // R05: FINALIDADE_CFOP_INCOERENTE (Alta)
          cfop = cliente.uf === 'SP' ? '6202' : '5202';
          falhas.push({
            regra: 'R05 FINALIDADE_CFOP_INCOERENTE',
            severidade: 'ALTA',
            descricao:
              'CFOP utilizado incompatível com as UFs de emitente e destinatário para nota com finNFe=4.',
            xpath: '/nfeProc/NFe/infNFe/det[@nItem="1"]/prod/CFOP',
            encontrado: `CFOP ${cfop} (Emit: ${cliente.uf} → Dest: SP)`,
            esperado: `CFOP ${cliente.uf === 'SP' ? '5202' : '6202'}`,
          });
          break;
        }

        case 5: {
          // R06: PRECO_DIVERGENTE (Alta)
          vUnCom = Number((item.precoBaseKg * 1.32).toFixed(2));
          falhas.push({
            regra: 'R06 PRECO_DIVERGENTE',
            severidade: 'ALTA',
            descricao:
              'Valor unitário (vUnCom) creditado na devolução é 32% superior ao preço unitário faturado na NF-e de saída.',
            xpath: '/nfeProc/NFe/infNFe/det[@nItem="1"]/prod/vUnCom',
            encontrado: `R$ ${vUnCom.toFixed(2)} / KG`,
            esperado: `R$ ${item.precoBaseKg.toFixed(2)} / KG (NF Venda ${nNFRef})`,
          });
          break;
        }

        case 6: {
          // R07: DEVOLUCAO_DUPLICADA (Alta)
          const nfAnteriorDup = nNFDev - 12;
          falhas.push({
            regra: 'R07 DEVOLUCAO_DUPLICADA',
            severidade: 'ALTA',
            descricao:
              'Mesma combinação de refNFe, item (cProd) e quantidade já consta em outra NF-e de devolução autorizada no lote.',
            xpath: '/nfeProc/NFe/infNFe/ide/NFref/refNFe',
            encontrado: `Duplicidade detectada com NF Dev Nº ${nfAnteriorDup} (${qtdDevolvidaKg} KG)`,
            esperado: 'Lançamento único por lote/ocorrência de doca',
          });
          break;
        }

        case 7: {
          // R08: TEXTO_X_ESTRUTURA (Alta)
          const qtdTexto = Math.round(qtdDevolvidaKg * 0.45);
          infCpl = `OCORRENCIA DOCA: RECUSADOS APENAS ${qtdTexto} KG POR TEMPERATURA BAU A 14.5C (ACIMA DO LIMITE DE ${item.tempIdealC}C).`;
          falhas.push({
            regra: 'R08 TEXTO_X_ESTRUTURA',
            severidade: 'ALTA',
            descricao:
              'Divergência entre a quantidade narrada pelo conferente em <infCpl> e a quantidade faturada na tag estruturada <qCom>, com registro de excursão térmica severa.',
            xpath: '/nfeProc/NFe/infNFe/infAdic/infCpl',
            encontrado: `<infCpl> cita ${qtdTexto} KG (14.5°C) vs <qCom> ${qtdDevolvidaKg} KG`,
            esperado: `Consistência entre <infCpl> e <qCom> (${qtdTexto} KG)`,
          });
          break;
        }

        case 8: {
          // R09: PRAZO_SUSPEITO (Média)
          infCpl = `DEVOLUCAO APOS 9 DIAS DO RECEBIMENTO REF NF ${nNFRef} - PERDA DE FRESCOR EM GONDOLA.`;
          falhas.push({
            regra: 'R09 PRAZO_SUSPEITO',
            severidade: 'MEDIA',
            descricao:
              'Devolução emitida 216 horas (9 dias) após a entrega de perecível de ciclo curto, fora da janela contratual de recusa em doca (24h).',
            xpath: '/nfeProc/NFe/infNFe/ide/dhEmi',
            encontrado: '+216h após emissão da NF-e de saída',
            esperado: '<= 24h para perecíveis FLV/Resfriados',
          });
          break;
        }

        case 9: {
          // R10: ITEM_DIVERGENTE (Média)
          cProdXml = `${item.cProd}-ALT99`;
          falhas.push({
            regra: 'R10 ITEM_DIVERGENTE',
            severidade: 'MEDIA',
            descricao:
              'Código do item (cProd) na nota de devolução não consta entre os itens faturados na NF-e de saída referenciada.',
            xpath: '/nfeProc/NFe/infNFe/det[@nItem="1"]/prod/cProd',
            encontrado: cProdXml,
            esperado: item.cProd,
          });
          break;
        }

        case 10: {
          // R11: MOTIVO_VAGO (Média) + R12: SEM_EVIDENCIA_LOGISTICA (Baixa)
          infCpl = 'DEVOLUCAO DE MERCADORIA CONFORME ACORDO.';
          falhas.push({
            regra: 'R11 MOTIVO_VAGO',
            severidade: 'MEDIA',
            descricao:
              'Campo <infCpl> não especifica laudo técnico, temperatura aferida nem motivo operacional auditável para descarte/recusa.',
            xpath: '/nfeProc/NFe/infNFe/infAdic/infCpl',
            encontrado: `"${infCpl}"`,
            esperado: 'Motivo técnico estruturado (ex: temperatura, atraso doca, avaria)',
          });
          falhas.push({
            regra: 'R12 SEM_EVIDENCIA_LOGISTICA',
            severidade: 'BAIXA',
            descricao:
              'Ausência de registro de canhoto eletrônico ou evento 210240 na SEFAZ.',
            xpath: '/nfeProc/NFe/infNFe/ide/NFref',
            encontrado: 'Sem evento 210240',
            esperado: 'Manifestação do destinatário ou CT-e de retorno',
          });
          break;
        }

        case 11: {
          // Combinação R06 (Alta) + R08 (Alta)
          vUnCom = Number((item.precoBaseKg * 1.25).toFixed(2));
          infCpl = `RECUSA PARCIAL DOCA: DIVERGENCIA DE PEDIDO E TEMPERATURA 11.8C.`;
          falhas.push({
            regra: 'R06 PRECO_DIVERGENTE',
            severidade: 'ALTA',
            descricao:
              'Preço unitário na devolução excede em 25% o valor praticado na NF-e original.',
            xpath: '/nfeProc/NFe/infNFe/det[@nItem="1"]/prod/vUnCom',
            encontrado: `R$ ${vUnCom.toFixed(2)}`,
            esperado: `R$ ${item.precoBaseKg.toFixed(2)}`,
          });
          falhas.push({
            regra: 'R08 TEXTO_X_ESTRUTURA',
            severidade: 'ALTA',
            descricao:
              'Observação em <infCpl> relata recusa parcial sem especificar a fração descartada vs. aproveitável.',
            xpath: '/nfeProc/NFe/infNFe/infAdic/infCpl',
            encontrado: `"${infCpl}"`,
            esperado: 'Quantificação exata de caixas/kg avariados',
          });
          break;
        }
      }
    }

    const valorTotal = Number((qtdDevolvidaKg * vUnCom).toFixed(2));
    const score = calcularScoreIntegridade(falhas, pesos);
    const status = classificarStatusDevolucao(score, falhas);

    const xml = montarXmlDevolucao({
      chaveDev,
      refNFe,
      nNF: String(nNFDev),
      dhEmi,
      emitCnpj,
      emitNome: cliente.nome,
      emitUf: cliente.uf,
      destCnpj,
      destNome: 'GREENHARVEST DISTRIBUIDORA DE PERECIVEIS S.A.',
      destUf: 'SP',
      cfop,
      cProd: cProdXml,
      xProd: item.xProd,
      ncm: item.ncm,
      uCom: item.uCom,
      qCom: qtdDevolvidaKg,
      vUnCom,
      vProd: valorTotal,
      infCpl,
    });

    lista.push({
      id: `dev-seed-${String(idx + 1).padStart(3, '0')}`,
      numeroNfe: `000.0${nNFDev}`,
      chaveDevolucao: chaveDev,
      refNFe,
      clienteCod: cliente.cod,
      clienteNome: cliente.nome,
      clienteCnpj: cliente.cnpj,
      cidadeUf: cliente.cidadeUf,
      cfop,
      ncm: item.ncm,
      itemCod: cProdXml,
      itemNome: item.xProd,
      qtdDevolvidaKg,
      qtdVendidaOriginalKg,
      valor: valorTotal,
      dhEmi,
      infCpl,
      xml,
      score,
      status,
      falhas,
    });
  }

  return lista;
}

/**
 * Cria uma nova devolução altamente suspeita (score baixo, múltiplas falhas críticas/altas)
 * para o botão do Modo Demo "Injetar devolução suspeita".
 */
export function criarDevolucaoSuspeitaDemo(
  sequencia: number,
  pesos: PesosScoreIntegridade = PESOS_SCORE_PADRAO
): Devolucao {
  const nNFDev = 49900 + sequencia;
  const nNFRef = 118420;
  const chaveDev = gerarChaveNfe44({
    cUF: '35',
    aamm: '2603',
    cnpj: '61412890000148',
    nNF: nNFDev,
  });
  const refNFeInvalida = gerarChaveNfeComDvInvalido({
    cUF: '35',
    aamm: '2603',
    cnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
    nNF: nNFRef,
  });
  const refNFeCorreta = gerarChaveNfe44({
    cUF: '35',
    aamm: '2603',
    cnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
    nNF: nNFRef,
  });

  const falhas: Falha[] = [
    {
      regra: 'R04 QTD_DEVOLVIDA_EXCEDE_VENDIDA',
      severidade: 'CRITICA',
      descricao:
        'Quantidade devolvida (1.150,00 KG) excede o saldo faturado na NF-e de saída original (800,00 KG).',
      xpath: '/nfeProc/NFe/infNFe/det[@nItem="1"]/prod/qCom',
      encontrado: '1150.00 KG',
      esperado: '<= 800.00 KG (NF Venda 118420)',
    },
    {
      regra: 'R01 REFNFE_AUSENTE_OU_DV_INVALIDO',
      severidade: 'CRITICA',
      descricao:
        'Dígito verificador (módulo 11) da chave <refNFe> inválido.',
      xpath: '/nfeProc/NFe/infNFe/ide/NFref/refNFe',
      encontrado: `${refNFeInvalida} (DV=${refNFeInvalida[43]})`,
      esperado: `${refNFeCorreta} (DV=${refNFeCorreta[43]})`,
    },
    {
      regra: 'R06 PRECO_DIVERGENTE',
      severidade: 'ALTA',
      descricao:
        'Valor unitário creditado (R$ 21,90/kg) superior ao valor de venda original (R$ 16,50/kg).',
      xpath: '/nfeProc/NFe/infNFe/det[@nItem="1"]/prod/vUnCom',
      encontrado: 'R$ 21.90 / KG',
      esperado: 'R$ 16.50 / KG',
    },
  ];

  const qtdDevolvidaKg = 1150;
  const vUnCom = 21.9;
  const valor = Number((qtdDevolvidaKg * vUnCom).toFixed(2));
  const infCpl =
    'DEVOLUCAO INTEGRAL DE LOTE MORANGO REF NF 118420 - AVARIA RECLAMADA APOS DESCARGA.';

  const score = calcularScoreIntegridade(falhas, pesos);
  const status = classificarStatusDevolucao(score, falhas);

  const xml = montarXmlDevolucao({
    chaveDev,
    refNFe: refNFeInvalida,
    nNF: String(nNFDev),
    dhEmi: new Date().toISOString(),
    emitCnpj: '61412890000148',
    emitNome: 'Supermercados Bandeirantes Campinas S.A.',
    emitUf: 'SP',
    destCnpj: CNPJ_DISTRIBUIDOR_MATRIZ,
    destNome: 'GREENHARVEST DISTRIBUIDORA DE PERECIVEIS S.A.',
    destUf: 'SP',
    cfop: '5202',
    cProd: 'ITM-0810',
    xProd: 'Morango Fresco Bandeja 250g (Caixa 12 un)',
    ncm: '0810.10.00',
    uCom: 'KG',
    qCom: qtdDevolvidaKg,
    vUnCom,
    vProd: valor,
    infCpl,
  });

  return {
    id: `dev-demo-susp-${Date.now()}`,
    numeroNfe: `000.0${nNFDev}`,
    chaveDevolucao: chaveDev,
    refNFe: refNFeInvalida,
    clienteCod: 'CLI-00104',
    clienteNome: 'Supermercados Bandeirantes Campinas S.A.',
    clienteCnpj: '61412890000148',
    cidadeUf: 'Campinas - SP',
    cfop: '5202',
    ncm: '0810.10.00',
    itemCod: 'ITM-0810',
    itemNome: 'Morango Fresco Bandeja 250g (Caixa 12 un)',
    qtdDevolvidaKg,
    qtdVendidaOriginalKg: 800,
    valor,
    dhEmi: new Date().toISOString(),
    infCpl,
    xml,
    score,
    status,
    falhas,
  };
}

