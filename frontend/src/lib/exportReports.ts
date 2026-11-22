import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  FiscalAuditRecord,
  KpiSummaryData,
  SupplierNode,
  WhatIfScenario,
} from '@/types/carbon';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';
import { HEADQUARTERS_PLANT } from '@/data/mockCarbonData';

export function exportAuditWorkbookXLSX(
  records: FiscalAuditRecord[],
  suppliers: SupplierNode[],
  kpis: KpiSummaryData,
  activeScenarios: WhatIfScenario[]
) {
  const wb = XLSX.utils.book_new();

  // Aba 1: Sumário Executivo (Custo Climático e Financeiro da Rejeição Logística)
  const summaryRows = [
    ['CARBONENGINE — AUDITORIA FISCAL E CLIMÁTICA DE DEVOLUÇÃO DE PERECÍVEIS (FLV)'],
    ['Distribuidor Auditado:', HEADQUARTERS_PLANT.razaoSocial],
    ['CNPJ Matriz:', HEADQUARTERS_PLANT.cnpj],
    ['Central de Distribuição:', `${HEADQUARTERS_PLANT.nome} (IBGE: ${HEADQUARTERS_PLANT.ibge})`],
    ['Data de Extração:', new Date().toLocaleString('pt-BR')],
    ['Metodologia Científica:', 'FAO Food Loss + IPCC Cat. 5 (Metano Aterro) + GHG Protocol Brasil (CT-e)'],
    [],
    ['INDICADOR CONSOLIDADO DO LOTE', 'VALOR APURADO', 'UNIDADE', 'DETALHAMENTO'],
    ['Impacto Climático Total da Quebra', kpis.emissoesTotaisTon, 't CO2e', 'Alimento Perdido + Metano Aterro + Frete Morto'],
    ['Pegada do Alimento Descartado + Aterro', kpis.intensidadeComprasTon, 't CO2e', `${formatNumber(kpis.percentualCompras, 1)}% do impacto total`],
    ['Pegada do Frete Morto (Ida e Volta CT-e)', kpis.pegadaLogisticaTon, 't CO2e', `${formatNumber(kpis.percentualLogistica, 1)}% do impacto total`],
    ['Prejuízo Financeiro Total (CMV + Frete Morto)', kpis.prejuizoTotalBRL, 'BRL (R$)', `${formatNumber(kpis.toneladasAlimentoPerdido, 1)} t de FLV perdidas`],
    ['Índice Médio de Devolução (% Dev)', kpis.taxaDevolucaoMediaPct, '%', 'Cruzamento finNFe=1 <-> finNFe=4'],
    ['Notas de Venda Analisadas (finNFe=1)', kpis.totalNfeCount, 'documentos', 'Capítulos NCM 07 e 08'],
    ['Notas de Devolução Cruzadas (finNFe=4)', kpis.totalCteCount, 'documentos', '100% vinculadas via tag <refNFe>'],
    ['Recuperação Financeira Simulada (Prevenção + 15km)', kpis.economiaFreteBRL, 'BRL (R$)', `-${kpis.economiaProjetadaTon} t CO2e evitadas`],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 46 }, { wch: 22 }, { wch: 16 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, '01_Sumario_Quebra_FLV');

  // Aba 2: Raio-X Devoluções (Join NF-e Venda <-> NF-e Devolução)
  const auditMatrix = records.map((r) => ({
    'Chave NF-e Devolução (finNFe=4)': r.chaveAcesso,
    'Chave NF-e Venda Original (<refNFe>)': r.chaveNfeOriginalRef,
    'Nº Doc Devolução': r.numeroDoc,
    'Nº NF Venda Original': r.numeroNfeVendaOriginal,
    'CFOP': r.cfop,
    'Código Cliente': r.codigoCliente,
    'Razão Social Cliente': r.emitenteRazaoSocial,
    'Código do Item': r.itemCode,
    'Código NCM': r.ncmCodigo,
    'Descrição Perecível': r.insumoDescricao,
    'Peso Devolvido (kg)': r.pesoKg,
    '% Dev na Nota': `${r.taxaDevNotaPct}%`,
    'Motivo Extraído via IA (<infCpl>)': r.motivoQuebraExtraidoIa,
    'Texto Original <infCpl>': r.textoInfCplOriginal,
    'CO2e Alimento + Aterro (kg)': r.co2eAlimentoAterroKg,
    'CO2e Frete Morto (kg)': r.co2eFreteMortoKg,
    'CO2e Total da Quebra (kg)': r.co2eEmitidoKg,
    'Prejuízo Contábil (R$)': r.valorNotaBRL,
  }));

  const wsAudit = XLSX.utils.json_to_sheet(auditMatrix);
  XLSX.utils.book_append_sheet(wb, wsAudit, '02_RaioX_Devolucoes_NFref');

  // Aba 3: Matriz de Clientes, % Dev e Destinos de Escoamento 15km
  const supplierMatrix = suppliers.map((s) => ({
    'Código Cliente': s.codigoCliente,
    'Cliente / Rede Varejista': s.razaoSocial,
    'Município / UF': `${s.cidade} - ${s.uf}`,
    'Código do Item': s.itemCode,
    'NCM': s.ncm,
    'Taxa de Devolução (% Dev)': `${s.taxaDevolucaoPct}%`,
    'Motivo Crônico Detectado': s.motivoPrincipalQuebra,
    'Volume Perdido (t)': s.pesoTotalTon,
    'CO2e Alimento + Aterro (t)': s.emissaoComprasTon,
    'CO2e Frete Morto (t)': s.emissaoFreteTon,
    'CO2e Total (t)': s.emissaoTotalTon,
    'Prejuízo Total (R$)': s.custoFreteTrimestralBRL,
    'Comprador Secundário (Raio 15 km)': s.hubEscoamento15km.nome,
    'Distância da Doca (km)': s.hubEscoamento15km.distanciaDaLojaKm,
  }));

  const wsSuppliers = XLSX.utils.json_to_sheet(supplierMatrix);
  XLSX.utils.book_append_sheet(wb, wsSuppliers, '03_Matriz_Rotas_Raio15km');

  const fileName = `CarbonEngine_Auditoria_FLV_Devolucoes_Q1_2026.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function exportOfficialReportPDF(
  records: FiscalAuditRecord[],
  suppliers: SupplierNode[],
  kpis: KpiSummaryData,
  activeScenarios: WhatIfScenario[]
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 34, 210, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('CARBONENGINE — LAUDO DE QUEBRA E REJEIÇÃO LOGÍSTICA (FLV)', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(209, 250, 229);
  doc.text(
    'Cruzamento Fiscal NF-e Venda (finNFe=1) <-> NF-e Devolução (finNFe=4 via <refNFe>) + CT-e Frete Morto',
    14,
    21
  );
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Padrão FAO Food Loss • IPCC Cat. 5 (Metano Aterro) • IFRS S2 / CVM 193 | Emitido em ${new Date().toLocaleDateString('pt-BR')}`,
    14,
    28
  );

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `1. Matriz de Rotas, Índice de Devolução (% Dev) e Custo da Quebra — ${HEADQUARTERS_PLANT.razaoSocial}`,
    14,
    45
  );

  autoTable(doc, {
    startY: 49,
    head: [['Código Cliente / Rede', 'Cidade', '% Dev', 'Código do Item / NCM', 'Alimento+Aterro', 'Frete Morto', 'Prejuízo (R$)', 'Total CO2e']],
    body: suppliers.map((s) => [
      `${s.codigoCliente} - ${s.nomeFantasia.slice(0, 22)}`,
      `${s.cidade}/${s.uf}`,
      `${s.taxaDevolucaoPct}%`,
      `${s.itemCode} (${s.ncm})`,
      `${formatNumber(s.emissaoComprasTon, 1)} t`,
      `${formatNumber(s.emissaoFreteTon, 1)} t`,
      formatCurrency(s.custoFreteTrimestralBRL),
      `${formatNumber(s.emissaoTotalTon, 1)} t`,
    ]),
    styles: { fontSize: 7.2, cellPadding: 2 },
    headStyles: { fillColor: [4, 120, 87], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const afterSuppliersY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Amostra de Notas Fiscais de Devolução Auditadas (finNFe=4 <-> <refNFe>)', 14, afterSuppliersY);

  autoTable(doc, {
    startY: afterSuppliersY + 3,
    head: [['NF Dev / Ref Venda', 'Cód. Cliente', 'Cód. Item', 'Quebra (kg)', '% Dev', 'Motivo Extraído IA (<infCpl>)', 'Prejuízo (R$)', 'CO2e (kg)']],
    body: records.map((r) => [
      `${r.numeroDoc} -> ${r.numeroNfeVendaOriginal}`,
      r.codigoCliente,
      r.itemCode,
      `${formatInteger(r.pesoKg)} kg`,
      `${r.taxaDevNotaPct}%`,
      r.motivoQuebraExtraidoIa.slice(0, 28),
      formatCurrency(r.valorNotaBRL),
      formatNumber(r.co2eEmitidoKg, 1),
    ]),
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [241, 245, 249] },
    margin: { left: 14, right: 14 },
  });

  const afterRecordsY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  doc.setFillColor(230, 244, 234);
  doc.setDrawColor(5, 150, 105);
  doc.roundedRect(14, afterRecordsY, 182, 28, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 78, 59);
  doc.text(
    `SUMÁRIO DE MITIGAÇÃO (${activeScenarios.length} regras ativas): -${formatNumber(kpis.economiaProjetadaTon, 1)} t CO2e | Recuperação: ${formatCurrency(kpis.economiaFreteBRL)}`,
    18,
    afterRecordsY + 8
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  const complianceText =
    'Atestamos que o cálculo do Custo Climático e Financeiro da Rejeição Logística soma a pegada produtiva agrícola (FAO), as emissões evitadas de metano (CH4) em aterro sanitário (Escopo 3 Cat. 5) e a queima de diesel do frete morto de ida e volta (CT-e Mod. 57), em conformidade com o padrão IFRS S2 e Resolução CVM nº 193.';
  doc.text(doc.splitTextToSize(complianceText, 174), 18, afterRecordsY + 14);

  const pdfFileName = `Laudo_Oficial_FLV_CarbonEngine_IFRS_S2.pdf`;
  doc.save(pdfFileName);
  return pdfFileName;
}
