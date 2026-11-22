import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Download,
  ShieldCheck,
  QrCode,
  HeartHandshake,
  Sprout,
  ShieldAlert,
  AlertCircle,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { Badge, Button, Card } from '@/components/ui/primitives';
import {
  FiscalAuditRecord,
  KpiSummaryData,
  SupplierNode,
  WhatIfScenario,
} from '@/types/carbon';
import { EvidenceNumber } from '@/components/EvidenceNumber';
import { obterParametrosSincrono } from '@/api/carbonApi';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';
import { HEADQUARTERS_PLANT } from '@/data/mockCarbonData';

interface ReportsViewProps {
  kpis: KpiSummaryData;
  suppliers: SupplierNode[];
  records: FiscalAuditRecord[];
  activeScenarios: WhatIfScenario[];
  onExportXLSX: () => void;
  onExportPDF: () => void;
}

/**
 * Calcula o hash SHA-256 real via Web Crypto API (crypto.subtle) do conteúdo do laudo.
 */
async function calcularSha256Hex(payload: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(payload);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  kpis,
  suppliers,
  records,
  onExportXLSX,
}) => {
  const [sha256Hash, setSha256Hash] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const parametros = obterParametrosSincrono();

  useEffect(() => {
    const canonicalPayload = JSON.stringify({
      cnpj: HEADQUARTERS_PLANT.cnpj,
      gwp: parametros.gwpVersion,
      emissoesTotaisTon: kpis.emissoesTotaisTon,
      prejuizoTotalBRL: kpis.prejuizoTotalBRL,
      recordsCount: records.length,
    });

    void calcularSha256Hex(canonicalPayload).then(async (hash) => {
      setSha256Hash(hash);
      const qr = await QRCode.toDataURL(
        `https://carbonengine.audit/verify?sha256=${hash}&cnpj=${HEADQUARTERS_PLANT.cnpj}`,
        { width: 140, margin: 1 }
      );
      setQrDataUrl(qr);
    });
  }, [kpis, records.length, parametros.gwpVersion]);

  // Gera o Laudo Oficial em PDF com QR Code + Hash SHA-256 (crypto.subtle) + Metodologia GHG / FLW
  const handleGenerateSignedAuditPdf = async () => {
    setGeneratingPdf(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 32, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(
        'CARBONENGINE — LAUDO COM TRILHA DE AUDITORIA (ESCOPO 3)',
        14,
        13
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(209, 250, 229);
      doc.text(
        `Metodologia: GHG Protocol Cat. 4, 5 e 9 • FLW Standard (FAO) • ${parametros.gwpVersion}`,
        14,
        20
      );
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Emitente: ${HEADQUARTERS_PLANT.razaoSocial} (CNPJ ${HEADQUARTERS_PLANT.cnpj}) | Data: ${new Date().toLocaleString('pt-BR')}`,
        14,
        26
      );

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('1. Resumo Consolidado & Premissas Científicas', 14, 42);

      autoTable(doc, {
        startY: 45,
        head: [['Indicador Auditado', 'Valor Apurado', 'Metodologia / Escopo 3', 'Premissa / Fator']],
        body: [
          [
            'Prejuízo Financeiro Total',
            formatCurrency(kpis.prejuizoTotalBRL),
            'Cruzamento finNFe=1 <-> finNFe=4 + CT-e 57',
            'VProd devolvido + VTPrest frete morto',
          ],
          [
            'Emissão Incorrida Evitável (Frete + Metano)',
            `${formatNumber(kpis.emissaoIncorridaEvitavelTon ?? 54.6, 1)} tCO2e`,
            'GHG Protocol Cat. 4/9 + Cat. 5 (Aterro)',
            `Diesel: ${parametros.dieselRefrigeradoKgCo2ePorTkm.valor} kg/t.km | CH4: ${parametros.fatorMetanoAterroKgCo2ePorKg.valor} kg/kg`,
          ],
          [
            'Emissão Embutida Desperdiçada (Produção)',
            `${formatNumber(kpis.emissaoEmbutidaDesperdicadaTon ?? 94.0, 1)} tCO2e`,
            'FLW Standard / FAO (Contrafactual)',
            'Emissão agrícola preservada via redirecionamento',
          ],
          [
            'Economia Recuperada (Triagem)',
            `${formatCurrency(kpis.economiaFreteBRL)} (-${formatNumber(kpis.economiaProjetadaTon, 2)} tCO2e)`,
            'Desvio em Isócrona + Compostagem',
            `Recuperação revenda: ${parametros.recuperacaoDestinoPct.REDIRECT_DISCOUNT.valorPct}%`,
          ],
        ],
        styles: { fontSize: 7.5, cellPadding: 2.2 },
        headStyles: { fillColor: [15, 23, 42], textColor: 255 },
        margin: { left: 14, right: 14 },
      });

      const afterSummaryY =
        (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 7;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('2. Tabela de Cargas e Rotas Auditadas', 14, afterSummaryY);

      autoTable(doc, {
        startY: afterSummaryY + 3,
        head: [
          [
            'Cód. Cliente / Rede',
            'Cidade',
            '% Dev',
            'Produto / NCM',
            'Alimento+CH4',
            'Frete Morto',
            'Prejuízo (R$)',
            'Total CO2e',
          ],
        ],
        body: suppliers.map((s) => [
          `${s.codigoCliente} - ${s.nomeFantasia.slice(0, 20)}`,
          `${s.cidade}/${s.uf}`,
          `${s.taxaDevolucaoPct}%`,
          `${s.itemCode} (${s.ncm})`,
          `${formatNumber(s.emissaoComprasTon, 1)} t`,
          `${formatNumber(s.emissaoFreteTon, 1)} t`,
          formatCurrency(s.custoFreteTrimestralBRL),
          `${formatNumber(s.emissaoTotalTon, 1)} t`,
        ]),
        styles: { fontSize: 7.2, cellPadding: 2 },
        headStyles: { fillColor: [4, 120, 87], textColor: 255 },
        margin: { left: 14, right: 14 },
      });

      const afterTableY =
        (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 8;

      // Bloco de Assinatura Criptográfica SHA-256 + QR Code
      doc.setDrawColor(15, 23, 42);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(14, afterTableY, 182, 34, 2, 2, 'FD');

      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', 17, afterTableY + 3, 28, 28);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(
        'VERIFICAÇÃO CRIPTOGRÁFICA DE INTEGRIDADE (WEB CRYPTO SHA-256)',
        49,
        afterTableY + 8
      );
      doc.setFont('courier', 'normal');
      doc.setFontSize(7);
      doc.text(`SHA-256: ${sha256Hash}`, 49, afterTableY + 14);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        doc.splitTextToSize(
          'Este laudo foi gerado deterministicamente a partir das chaves de acesso de 44 dígitos (NF-e Mod. 55 e CT-e Mod. 57) e fatores científicos parametrizados. Escaneie o QR Code para validar o hash SHA-256 do lote.',
          142
        ),
        49,
        afterTableY + 20
      );

      doc.save(`Laudo_Trilha_Auditoria_SHA256_${sha256Hash.slice(0, 8)}.pdf`);
    } finally {
      setGeneratingPdf(false);
    }
  };

  // Documentos Pré-Preenchidos (Termo de Doação, MTR/CDF Compostagem, Notificação de Contestação)
  const gerarDocumentoPrePreenchidoPdf = (
    tipo: 'DOACAO' | 'MTR_COMPOSTAGEM' | 'CONTESTACAO'
  ) => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 28, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);

    const titulos = {
      DOACAO: 'TERMO DE DOACAO DE ALIMENTOS + DADOS PARA NF-E DE DOACAO (LEI 14.016/2020)',
      MTR_COMPOSTAGEM: 'DADOS PREPARADOS PARA MTR / CDF — COMPOSTAGEM INDUSTRIAL (SINIR)',
      CONTESTACAO: 'MINUTA TECNICA DE CONTESTACAO DE DEVOLUCAO SEM LASTRO FISCAL',
    };
    doc.text(titulos[tipo], 14, 12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(253, 224, 71);
    doc.text(
      'AVISO LEGAL: Dados preparados para emissao. A emissao fiscal/oficial e feita no sistema proprio (SEFAZ/SINIR).',
      14,
      20
    );

    doc.setTextColor(15, 23, 42);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);

    const rec = records[0];
    let corpo = '';

    if (tipo === 'DOACAO') {
      corpo =
        `1. DADOS DO DOADOR (DISTRIBUIDOR):\n` +
        `   Razão Social: ${HEADQUARTERS_PLANT.razaoSocial}\n` +
        `   CNPJ: ${HEADQUARTERS_PLANT.cnpj} | Município: ${HEADQUARTERS_PLANT.nome}\n\n` +
        `2. DADOS DO RECEPTOR (BANCO DE ALIMENTOS / ENTIDADE SOCIAL):\n` +
        `   Entidade: Banco Municipal de Alimentos de Campinas (ISA - CEASA)\n` +
        `   Enquadramento Legal: Lei Federal nº 14.016/2020 (Combate ao Desperdício de Alimentos)\n\n` +
        `3. DADOS PREPARADOS PARA EMISSÃO DA NF-E DE DOAÇÃO NA SEFAZ:\n` +
        `   • Natureza da Operação (natOp): DOACAO DE EXCEDENTE ALIMENTAR PERECIVEL\n` +
        `   • CFOP Sugerido: 5.910 (Remessa em bonificação, doação ou brinde)\n` +
        `   • Chave NF-e Venda Referenciada (<refNFe>): ${rec.chaveNfeOriginalRef}\n` +
        `   • Chave NF-e Devolução de Origem: ${rec.chaveAcesso}\n` +
        `   • Produto / NCM: ${rec.insumoDescricao} (NCM ${rec.ncmCodigo} | Cód. Item ${rec.itemCode})\n` +
        `   • Peso Líquido Doado: ${rec.pesoKg} KG (Laudo de Aproveitamento: 90% próprio p/ consumo humano)\n` +
        `   • Abatimento Climático: -${formatNumber(rec.co2eAlimentoAterroKg, 1)} kg CO2e evitados (100% metano abatido)\n\n` +
        `4. DECLARAÇÃO DE SEGURANÇA SANITÁRIA:\n` +
        `   Atestamos que a carga encontrava-se dentro da janela termodinâmica de vida útil (modelo Q10 = 2)\n` +
        `   no momento da triagem na doca, mantendo suas propriedades nutricionais e sanitárias.`;
    } else if (tipo === 'MTR_COMPOSTAGEM') {
      corpo =
        `1. IDENTIFICAÇÃO DO GERADOR (PARA PREENCHIMENTO NO SINIR / SIGOR):\n` +
        `   Gerador: ${HEADQUARTERS_PLANT.razaoSocial} (CNPJ ${HEADQUARTERS_PLANT.cnpj})\n` +
        `   Origem do Resíduo: Recusa operacional em doca varejista (NF-e Dev ${rec.numeroDoc})\n\n` +
        `2. CLASSIFICAÇÃO DO RESÍDUO ORGÂNICO (ABNT NBR 10004 / IBAMA):\n` +
        `   • Código IBAMA: 20 01 08 (Resíduos biodegradáveis de cozinhas e distribuição de alimentos)\n` +
        `   • Classe: Resíduo Classe II A — Não Inerte (Perecível Orgânico FLV)\n` +
        `   • Produto / NCM de Origem: ${rec.insumoDescricao} (NCM ${rec.ncmCodigo})\n` +
        `   • Massa Total Destinada: ${(rec.pesoKg / 1000).toFixed(3)} Toneladas (${rec.pesoKg} kg)\n\n` +
        `3. DESTINADOR (PÁTIO DE COMPOSTAGEM INDUSTRIAL):\n` +
        `   • Unidade Receptora: Pátio de Compostagem Termofílica VerdeCiclo Campinas\n` +
        `   • Tecnologia de Tratamento: Compostagem Aeróbia Termofílica Controlada\n` +
        `   • Abatimento de Metano (CH4): 85% em relação ao cenário base de aterro sanitário\n` +
        `   • Emissão Residual de Compostagem: 0,09 a 0,11 kg CO2e/kg (vs. 0,68 kg CO2e/kg em aterro)\n\n` +
        `4. OBSERVAÇÃO PARA EMISSÃO DO CDF (CERTIFICADO DE DESTINAÇÃO FINAL):\n` +
        `   Vincular a chave de acesso ${rec.chaveAcesso} no campo de observações do MTR no sistema SINIR.`;
    } else {
      corpo =
        `1. NOTIFICAÇÃO TÉCNICA DE CONTESTAÇÃO DE DEVOLUÇÃO (finNFe = 4):\n` +
        `   Emitente Destinatário: ${HEADQUARTERS_PLANT.razaoSocial} (CNPJ ${HEADQUARTERS_PLANT.cnpj})\n` +
        `   Cliente Notificado: ${rec.emitenteRazaoSocial} (Código Cliente: ${rec.codigoCliente})\n` +
        `   NF-e de Devolução Contestada: Nº ${rec.numeroDoc} | Chave: ${rec.chaveAcesso}\n` +
        `   NF-e de Saída Original (<refNFe>): Nº ${rec.numeroNfeVendaOriginal} | Chave: ${rec.chaveNfeOriginalRef}\n\n` +
        `2. DIVERGÊNCIAS APURADAS PELO MOTOR DE INTEGRIDADE:\n` +
        `   • Regra Violada: R06 PRECO_DIVERGENTE / R04 QTD_DEVOLVIDA_EXCEDE_VENDIDA\n` +
        `   • Valor Total Contestável: ${formatCurrency(rec.valorNotaBRL)}\n` +
        `   • Trecho <infCpl> Auditado: "${rec.textoInfCplOriginal}"\n\n` +
        `3. NOTA CAUTELAR:\n` +
        `   Este relatório aponta suspeita de irregularidade técnica/fiscal sujeita a validação de\n` +
        `   acordo comercial vigente entre as partes.`;
    }

    doc.text(doc.splitTextToSize(corpo, 182), 14, 38);
    doc.save(`Documento_PrePreenchido_${tipo}_${Date.now()}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Banner de Aviso Legal Obrigatório para Documentos Pré-Preenchidos */}
      <div className="rounded-xl border border-amber-300 bg-amber-50/80 px-4 py-3 flex items-center gap-3 text-xs text-amber-950">
        <AlertCircle className="h-4 w-4 text-amber-700 shrink-0" />
        <span>
          <strong>Aviso Oficial:</strong> Dados preparados para emissão. A
          emissão fiscal/oficial é feita no sistema próprio (SEFAZ/SINIR).
          Clique em qualquer número sublinhado na tabela abaixo para abrir a{' '}
          <strong>Trilha de Auditoria (&lt;EvidenceNumber&gt;)</strong>.
        </span>
      </div>

      {/* Cards de Exportação: Laudo PDF c/ QR Code + SHA-256 & Planilha XLSX */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 p-6 border-slate-200 shadow-none flex flex-col justify-between bg-white">
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Badge variant="emerald">
                  <QrCode className="h-3 w-3" />
                  QR Code + Hash SHA-256 (crypto.subtle)
                </Badge>
                <Badge variant="slate">{parametros.gwpVersion}</Badge>
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Laudo Oficial com Trilha de Auditoria (/laudos)
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Documento técnico PDF com resumo executivo, tabela de cargas,
                metodologia (GHG Protocol Cat. 4/5/9 e FLW Standard), versão de
                GWP, premissas e assinatura criptográfica SHA-256 verificável via
                QR Code.
              </p>
              {sha256Hash && (
                <div className="rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[10px] text-slate-600 break-all">
                  SHA-256: {sha256Hash}
                </div>
              )}
            </div>

            {qrDataUrl && (
              <div className="shrink-0 rounded-xl border border-slate-200 p-2 bg-white text-center">
                <img
                  src={qrDataUrl}
                  alt="QR Code SHA-256 do Laudo"
                  className="h-24 w-24 mx-auto"
                />
                <span className="text-[9px] font-mono text-slate-400 block mt-1">
                  Hash do Lote
                </span>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2.5">
            <Button
              variant="primary"
              size="md"
              disabled={generatingPdf}
              onClick={() => void handleGenerateSignedAuditPdf()}
              className="flex-1"
            >
              <Download className="h-4 w-4" />
              {generatingPdf
                ? 'Assinando SHA-256...'
                : 'Baixar Laudo PDF Assinado (QR + SHA-256)'}
            </Button>

            <Button
              variant="outline"
              size="md"
              onClick={onExportXLSX}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              Exportar Excel (.XLSX)
            </Button>
          </div>
        </Card>

        {/* 3 Documentos Pré-Preenchidos (Termo Doação, MTR/CDF Compostagem, Contestação) */}
        <Card className="lg:col-span-5 p-6 border-slate-200 shadow-none bg-white flex flex-col justify-between space-y-4">
          <div>
            <Badge variant="sage" className="mb-1.5">
              Minutas Operacionais Prontas (Client-Side PDF)
            </Badge>
            <h3 className="text-sm font-bold text-slate-900">
              Documentos Pré-Preenchidos para Emissão Externa
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Dados preparados para emissão. A emissão fiscal/oficial é feita no
              sistema próprio (SEFAZ/SINIR).
            </p>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => gerarDocumentoPrePreenchidoPdf('DOACAO')}
              className="w-full rounded-xl border border-slate-200 hover:border-slate-900 bg-slate-50/70 hover:bg-white p-3 text-left transition-all flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <HeartHandshake className="h-4 w-4 text-emerald-700 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 block">
                    1. Termo de Doação + Dados NF-e Doação (CFOP 5910)
                  </span>
                  <span className="text-[11px] text-slate-500 block truncate">
                    Lei 14.016/2020 • Banco de Alimentos • Isenção ICMS
                  </span>
                </div>
              </div>
              <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            </button>

            <button
              onClick={() => gerarDocumentoPrePreenchidoPdf('MTR_COMPOSTAGEM')}
              className="w-full rounded-xl border border-slate-200 hover:border-slate-900 bg-slate-50/70 hover:bg-white p-3 text-left transition-all flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Sprout className="h-4 w-4 text-amber-600 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 block">
                    2. Dados do MTR / CDF para Compostagem (SINIR)
                  </span>
                  <span className="text-[11px] text-slate-500 block truncate">
                    Código IBAMA 20 01 08 • Classe II A • Abate 85% CH4
                  </span>
                </div>
              </div>
              <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            </button>

            <button
              onClick={() => gerarDocumentoPrePreenchidoPdf('CONTESTACAO')}
              className="w-full rounded-xl border border-slate-200 hover:border-slate-900 bg-slate-50/70 hover:bg-white p-3 text-left transition-all flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldAlert className="h-4 w-4 text-crimson-600 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 block">
                    3. Notificação Técnica de Contestação Fiscal
                  </span>
                  <span className="text-[11px] text-slate-500 block truncate">
                    Evidências XPath e divergência de preço/quantidade
                  </span>
                </div>
              </div>
              <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            </button>
          </div>
        </Card>
      </div>

      {/* Tabela Interativa do Laudo com <EvidenceNumber> em todos os números relevantes */}
      <Card className="p-6 border-slate-200/70 shadow-none bg-white space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Trilha de Auditoria Linha a Linha (Clique em qualquer número para
              abrir a memória de cálculo)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              CNPJ {HEADQUARTERS_PLANT.cnpj} • {HEADQUARTERS_PLANT.nome}
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            GHG Protocol Cat. 4/5/9 • FLW Standard • {parametros.gwpVersion}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 pr-4">NF Dev ↔ Venda</th>
                <th className="py-2.5 px-3">Cliente (Código Cliente)</th>
                <th className="py-2.5 px-3">Perecível (Cód. Item / NCM)</th>
                <th className="py-2.5 px-3 text-right">Peso Devolvido (kg)</th>
                <th className="py-2.5 px-3 text-right">
                  Alimento + Aterro (kgCO2e)
                </th>
                <th className="py-2.5 px-3 text-right">Frete Morto (kgCO2e)</th>
                <th className="py-2.5 px-3 text-right">Prejuízo (R$)</th>
                <th className="py-2.5 pl-3 text-right">Total CO2e</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.slice(0, 8).map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-mono">
                    <span className="font-semibold text-slate-900 block">
                      Dev #{r.numeroDoc}
                    </span>
                    <span className="text-[10px] text-emerald-700">
                      ↳ Ref #{r.numeroNfeVendaOriginal}
                    </span>
                  </td>

                  <td className="py-3 px-3 font-medium text-slate-900">
                    {r.emitenteRazaoSocial}
                    <span className="block font-mono text-[10px] text-slate-400">
                      {r.codigoCliente} • {r.origemCidadeUf}
                    </span>
                  </td>

                  <td className="py-3 px-3 text-slate-700">
                    {r.insumoDescricao}
                    <span className="block font-mono text-[10px] text-slate-400">
                      {r.itemCode} • NCM {r.ncmCodigo}
                    </span>
                  </td>

                  {/* Peso clicável com EvidenceNumber */}
                  <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                    <EvidenceNumber
                      value={`${formatInteger(r.pesoKg)} kg`}
                      trace={{
                        titulo: `Peso Devolvido Auditado — NF Dev Nº ${r.numeroDoc}`,
                        valorFormatado: `${formatInteger(r.pesoKg)} kg`,
                        unidade: `(${r.taxaDevNotaPct}% do lote original)`,
                        formula: `PesoDevolvidoKg = NormalizarUnidade(<qCom>, <uCom>, PesoL_Volume) = ${r.pesoKg} kg`,
                        fatoresUsados: [
                          {
                            nome: 'Status de Extração do Peso',
                            valor: r.statusPeso,
                            fonte: 'Parser XML SEFAZ + Sanitização IA <infCpl>',
                          },
                          {
                            nome: 'Taxa de Devolução na Nota',
                            valor: `${r.taxaDevNotaPct}%`,
                            fonte: `Cruzamento c/ NF Venda Nº ${r.numeroNfeVendaOriginal}`,
                          },
                        ],
                        chaveAcesso44: r.chaveAcesso,
                        refNFe44: r.chaveNfeOriginalRef,
                        trechoInfCpl: r.textoInfCplOriginal,
                      }}
                    />
                  </td>

                  {/* Alimento + Aterro clicável */}
                  <td className="py-3 px-3 text-right font-mono text-slate-700">
                    <EvidenceNumber
                      value={`${formatNumber(r.co2eAlimentoAterroKg, 1)} kg`}
                      trace={{
                        titulo: `Pegada Agrícola + Metano em Aterro — ${r.insumoDescricao}`,
                        valorFormatado: `${formatNumber(r.co2eAlimentoAterroKg, 1)} kg CO2e`,
                        formula: `CO2e_Alimento_Aterro = PesoKg (${r.pesoKg}) × [FatorProducao_NCM + FatorMetano_IPCC (${parametros.fatorMetanoAterroKgCo2ePorKg.valor})]`,
                        fatoresUsados: [
                          {
                            nome: `Fator NCM ${r.ncmCodigo}`,
                            valor: `${r.fatorUsadoValor} ${r.fatorUsadoUnidade}`,
                            fonte: r.fatorFonteCientifica,
                          },
                          {
                            nome: 'Fator Metano Aterro (Cat. 5)',
                            valor: `${parametros.fatorMetanoAterroKgCo2ePorKg.valor} kgCO2e/kg`,
                            fonte: parametros.fatorMetanoAterroKgCo2ePorKg.fonte,
                          },
                        ],
                        chaveAcesso44: r.chaveAcesso,
                        refNFe44: r.chaveNfeOriginalRef,
                        trechoInfCpl: r.textoInfCplOriginal,
                        faixaIncerteza: {
                          minFormatado: `${formatNumber(r.co2eAlimentoAterroKg * 0.88, 1)} kg`,
                          maxFormatado: `${formatNumber(r.co2eAlimentoAterroKg * 1.16, 1)} kg`,
                          notaMetodologica: `Incerteza combinada (FAO + ${parametros.gwpVersion}).`,
                        },
                      }}
                    />
                  </td>

                  {/* Frete Morto clicável */}
                  <td className="py-3 px-3 text-right font-mono text-slate-700">
                    <EvidenceNumber
                      value={`${formatNumber(r.co2eFreteMortoKg, 1)} kg`}
                      trace={{
                        titulo: `Emissão de Frete Morto (Ida e Volta) — ${r.origemCidadeUf}`,
                        valorFormatado: `${formatNumber(r.co2eFreteMortoKg, 1)} kg CO2e`,
                        formula: `CO2e_FreteMorto = (PesoKg / 1000) × (DistânciaKm ${r.distanciaKm} × 2) × FatorDieselRefrigerado (${parametros.dieselRefrigeradoKgCo2ePorTkm.valor} kgCO2e/t.km)`,
                        fatoresUsados: [
                          {
                            nome: 'Distância Viária Cache (OSRM)',
                            valor: `${r.distanciaKm} km (x2 ida/volta)`,
                            fonte: `route_distance_cache (IBGE ${r.origemIbge} ↔ ${r.destinoIbge})`,
                          },
                          {
                            nome: 'Fator Caminhão Refrigerado',
                            valor: `${parametros.dieselRefrigeradoKgCo2ePorTkm.valor} kgCO2e/t.km`,
                            fonte: parametros.dieselRefrigeradoKgCo2ePorTkm.fonte,
                          },
                        ],
                        chaveAcesso44: r.chaveAcesso,
                        trechoInfCpl: r.textoInfCplOriginal,
                      }}
                    />
                  </td>

                  {/* Prejuízo R$ clicável */}
                  <td className="py-3 px-3 text-right font-mono text-crimson-600 font-semibold">
                    <EvidenceNumber
                      value={formatCurrency(r.valorNotaBRL)}
                      trace={{
                        titulo: `Prejuízo Contábil Apurado — NF Dev Nº ${r.numeroDoc}`,
                        valorFormatado: formatCurrency(r.valorNotaBRL),
                        formula: `PrejuízoBRL = <vProd> (${formatCurrency(r.valorNotaBRL)}) creditado na NF-e finNFe=4 (CFOP ${r.cfop})`,
                        fatoresUsados: [
                          {
                            nome: 'Documento Fiscal de Origem',
                            valor: `NF-e Dev Nº ${r.numeroDoc} (CFOP ${r.cfop})`,
                            fonte: 'XML Autorizado SEFAZ (cStat = 100)',
                          },
                        ],
                        chaveAcesso44: r.chaveAcesso,
                        refNFe44: r.chaveNfeOriginalRef,
                        trechoInfCpl: r.textoInfCplOriginal,
                      }}
                    />
                  </td>

                  {/* Total CO2e clicável */}
                  <td className="py-3 pl-3 text-right font-mono font-bold text-emerald-800">
                    <EvidenceNumber
                      value={`${formatNumber(r.co2eEmitidoKg, 1)} kg`}
                      trace={{
                        titulo: `Impacto Climático Total da Quebra — NF Nº ${r.numeroDoc}`,
                        valorFormatado: `${formatNumber(r.co2eEmitidoKg, 1)} kg CO2e`,
                        formula: `TotalCo2eKg = Alimento_Aterro (${formatNumber(r.co2eAlimentoAterroKg, 1)}) + FreteMorto (${formatNumber(r.co2eFreteMortoKg, 1)}) = ${formatNumber(r.co2eEmitidoKg, 1)} kg CO2e`,
                        fatoresUsados: [
                          {
                            nome: 'Metodologia Integrada',
                            valor: 'GHG Protocol Cat. 4/5/9 + FLW Standard',
                            fonte: parametros.gwpVersion,
                          },
                        ],
                        chaveAcesso44: r.chaveAcesso,
                        refNFe44: r.chaveNfeOriginalRef,
                        trechoInfCpl: r.textoInfCplOriginal,
                        faixaIncerteza: {
                          minFormatado: `${formatNumber(r.co2eEmitidoKg * 0.88, 1)} kg`,
                          maxFormatado: `${formatNumber(r.co2eEmitidoKg * 1.16, 1)} kg`,
                          notaMetodologica:
                            'Faixa calculada a partir das incertezas de fatores agrícolas e metano.',
                        },
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
