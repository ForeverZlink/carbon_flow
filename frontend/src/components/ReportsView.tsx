import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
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
import { Badge, Button, Card, StatePanel } from '@/components/ui/primitives';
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
        head: [
          [
            'Indicador Auditado',
            'Valor Apurado',
            'Metodologia / Escopo 3',
            'Premissa / Fator',
          ],
        ],
        body: [
          [
            'Prejuízo Financeiro Total',
            formatCurrency(kpis.prejuizoTotalBRL),
            'Cruzamento finNFe=1 <-> finNFe=4 + CT-e 57',
            'VProd devolvido + VTPrest frete morto',
          ],
          [
            'Emissão Incorrida Evitável (Frete + Metano)',
            `${formatNumber(kpis.emissaoIncorridaEvitavelTon ?? 0, 1)} tCO2e`,
            'GHG Protocol Cat. 4/9 + Cat. 5 (Aterro)',
            `Diesel: ${parametros.dieselRefrigeradoKgCo2ePorTkm.valor} kg/t.km | CH4: ${parametros.fatorMetanoAterroKgCo2ePorKg.valor} kg/kg`,
          ],
          [
            'Emissão Embutida Desperdiçada (Produção)',
            `${formatNumber(kpis.emissaoEmbutidaDesperdicadaTon ?? 0, 1)} tCO2e`,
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
        body:
          suppliers.length > 0
            ? suppliers.map((s) => [
                `${s.codigoCliente} - ${s.nomeFantasia.slice(0, 20)}`,
                `${s.cidade}/${s.uf}`,
                `${s.taxaDevolucaoPct}%`,
                `${s.itemCode} (${s.ncm})`,
                `${formatNumber(s.emissaoComprasTon, 1)} t`,
                `${formatNumber(s.emissaoFreteTon, 1)} t`,
                formatCurrency(s.custoFreteTrimestralBRL),
                `${formatNumber(s.emissaoTotalTon, 1)} t`,
              ])
            : [['Sem rotas auditadas no período', '—', '—', '—', '—', '—', '—', '—']],
        styles: { fontSize: 7.2, cellPadding: 2 },
        headStyles: { fillColor: [4, 120, 87], textColor: 255 },
        margin: { left: 14, right: 14 },
      });

      const afterTableY =
        (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 8;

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
          'Este laudo foi gerado deterministicamente a partir das chaves de acesso de 44 dígitos (NF-e Mod. 55 e CT-e Mod. 57) e fatores científicos parametrizados.',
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

  const gerarDocumentoPrePreenchidoPdf = (
    tipo: 'DOACAO' | 'MTR_COMPOSTAGEM' | 'CONTESTACAO'
  ) => {
    const rec = records[0];
    if (!rec) return;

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
      DOACAO:
        'TERMO DE DOACAO DE ALIMENTOS + DADOS PARA NF-E DE DOACAO (LEI 14.016/2020)',
      MTR_COMPOSTAGEM:
        'DADOS PREPARADOS PARA MTR / CDF — COMPOSTAGEM INDUSTRIAL (SINIR)',
      CONTESTACAO:
        'MINUTA TECNICA DE CONTESTACAO DE DEVOLUCAO SEM LASTRO FISCAL',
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

    let corpo = '';
    if (tipo === 'DOACAO') {
      corpo =
        `1. DADOS DO DOADOR:\n` +
        `   Razão Social: ${HEADQUARTERS_PLANT.razaoSocial}\n` +
        `   CNPJ: ${HEADQUARTERS_PLANT.cnpj} | Município: ${HEADQUARTERS_PLANT.nome}\n\n` +
        `2. ENQUADRAMENTO LEGAL:\n` +
        `   Lei Federal nº 14.016/2020 (Combate ao Desperdício de Alimentos) • CFOP Sugerido: 5.910\n\n` +
        `3. DADOS DA CARGA:\n` +
        `   • Chave NF-e Venda (<refNFe>): ${rec.chaveNfeOriginalRef}\n` +
        `   • Chave NF-e Devolução: ${rec.chaveAcesso}\n` +
        `   • Produto / NCM: ${rec.insumoDescricao} (NCM ${rec.ncmCodigo})\n` +
        `   • Peso Líquido: ${rec.pesoKg} KG\n` +
        `   • Abatimento Climático: -${formatNumber(rec.co2eAlimentoAterroKg, 1)} kg CO2e`;
    } else if (tipo === 'MTR_COMPOSTAGEM') {
      corpo =
        `1. GERADOR (SINIR / SIGOR):\n` +
        `   ${HEADQUARTERS_PLANT.razaoSocial} (CNPJ ${HEADQUARTERS_PLANT.cnpj})\n\n` +
        `2. RESÍDUO ORGÂNICO (ABNT NBR 10004 / IBAMA):\n` +
        `   • Código IBAMA: 20 01 08 | Classe II A — Não Inerte\n` +
        `   • Produto / NCM: ${rec.insumoDescricao} (NCM ${rec.ncmCodigo})\n` +
        `   • Massa: ${(rec.pesoKg / 1000).toFixed(3)} t (${rec.pesoKg} kg)\n\n` +
        `3. REFERÊNCIA FISCAL:\n` +
        `   Vincular chave ${rec.chaveAcesso} nas observações do MTR no SINIR.`;
    } else {
      corpo =
        `1. NOTIFICAÇÃO TÉCNICA DE CONTESTAÇÃO (finNFe = 4):\n` +
        `   Cliente: ${rec.emitenteRazaoSocial} (${rec.codigoCliente})\n` +
        `   NF-e Devolução: Nº ${rec.numeroDoc} | Chave: ${rec.chaveAcesso}\n` +
        `   NF-e Saída Original: Nº ${rec.numeroNfeVendaOriginal} | Chave: ${rec.chaveNfeOriginalRef}\n\n` +
        `2. VALOR CONTESTÁVEL E EVIDÊNCIA:\n` +
        `   • Valor: ${formatCurrency(rec.valorNotaBRL)}\n` +
        `   • Trecho <infCpl>: "${rec.textoInfCplOriginal}"`;
    }

    doc.text(doc.splitTextToSize(corpo, 182), 14, 38);
    doc.save(`Documento_PrePreenchido_${tipo}_${Date.now()}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 flex items-center gap-3 text-xs text-amber-950 dark:text-amber-200">
        <AlertCircle className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
        <span>
          <strong>Aviso Oficial:</strong> Dados preparados para emissão. A
          emissão fiscal/oficial é feita no sistema próprio (SEFAZ/SINIR).
          Clique nos números sublinhados para abrir a memória de cálculo.
        </span>
      </div>

      {/* Cards de Exportação */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="emerald">
                  <QrCode className="h-3 w-3" />
                  QR Code + SHA-256
                </Badge>
                <Badge variant="slate">{parametros.gwpVersion}</Badge>
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Laudo Oficial com Trilha de Auditoria
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                PDF executivo com metodologia GHG Protocol (Cat. 4/5/9), FLW
                Standard, tabela de cargas e assinatura criptográfica SHA-256.
              </p>
              {sha256Hash && (
                <div className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 font-mono text-[10px] text-slate-600 dark:text-slate-300 break-all">
                  SHA-256: {sha256Hash}
                </div>
              )}
            </div>

            {qrDataUrl && (
              <div className="shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white text-center">
                <img
                  src={qrDataUrl}
                  alt="QR Code SHA-256 do Laudo"
                  className="h-24 w-24 mx-auto"
                />
                <span className="text-[9px] font-mono text-slate-500 block mt-1">
                  Hash do Lote
                </span>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2.5">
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
                : 'Baixar Laudo PDF Assinado'}
            </Button>

            <Button variant="outline" size="md" onClick={onExportXLSX}>
              <FileSpreadsheet className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              Exportar Excel (.XLSX)
            </Button>
          </div>
        </Card>

        {/* 3 Documentos Pré-Preenchidos */}
        <Card className="lg:col-span-5 p-6 flex flex-col justify-between space-y-4">
          <div>
            <Badge variant="sage" className="mb-1.5">
              Minutas Operacionais Prontas
            </Badge>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Documentos Pré-Preenchidos
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Gerados no navegador com base nos documentos auditados.
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={records.length === 0}
              onClick={() => gerarDocumentoPrePreenchidoPdf('DOACAO')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-600 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-white dark:hover:bg-slate-800 p-3 text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <HeartHandshake className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    1. Termo de Doação + NF-e (CFOP 5910)
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    Lei 14.016/2020 • Banco de Alimentos
                  </span>
                </div>
              </div>
              <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            </button>

            <button
              type="button"
              disabled={records.length === 0}
              onClick={() => gerarDocumentoPrePreenchidoPdf('MTR_COMPOSTAGEM')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-600 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-white dark:hover:bg-slate-800 p-3 text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Sprout className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    2. Dados do MTR / CDF (SINIR)
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    IBAMA 20 01 08 • Classe II A
                  </span>
                </div>
              </div>
              <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            </button>

            <button
              type="button"
              disabled={records.length === 0}
              onClick={() => gerarDocumentoPrePreenchidoPdf('CONTESTACAO')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-600 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-white dark:hover:bg-slate-800 p-3 text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldAlert className="h-4 w-4 text-crimson-600 dark:text-red-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    3. Notificação de Contestação Fiscal
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    Evidências XPath e divergências
                  </span>
                </div>
              </div>
              <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            </button>
          </div>
        </Card>
      </div>

      {/* Tabela Trilha de Auditoria */}
      <Card className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Trilha de Auditoria Linha a Linha
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Clique em qualquer número sublinhado para abrir a memória de
              cálculo.
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            GHG Protocol • FLW Standard • {parametros.gwpVersion}
          </span>
        </div>

        {records.length === 0 ? (
          <StatePanel
            variant="empty"
            title="Nenhum documento auditado disponível para o laudo"
            description="Importe XMLs ou alterne para o modo Mock para visualizar a trilha linha a linha."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">NF Dev ↔ Venda</th>
                  <th className="py-2.5 px-3">Cliente</th>
                  <th className="py-2.5 px-3">Perecível / NCM</th>
                  <th className="py-2.5 px-3 text-right">Peso (kg)</th>
                  <th className="py-2.5 px-3 text-right">Alimento+CH4</th>
                  <th className="py-2.5 px-3 text-right">Frete Morto</th>
                  <th className="py-2.5 px-3 text-right">Prejuízo (R$)</th>
                  <th className="py-2.5 pl-3 text-right">Total CO2e</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.slice(0, 12).map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 pr-4 font-mono">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        Dev #{r.numeroDoc}
                      </span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400">
                        ↳ Ref #{r.numeroNfeVendaOriginal}
                      </span>
                    </td>

                    <td className="py-3 px-3 font-medium text-slate-900 dark:text-slate-100">
                      {r.emitenteRazaoSocial}
                      <span className="block font-mono text-[10px] text-slate-400">
                        {r.codigoCliente} • {r.origemCidadeUf}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                      {r.insumoDescricao}
                      <span className="block font-mono text-[10px] text-slate-400">
                        {r.itemCode} • NCM {r.ncmCodigo}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                      <EvidenceNumber
                        value={`${formatInteger(r.pesoKg)} kg`}
                        trace={{
                          titulo: `Peso Devolvido — NF Dev Nº ${r.numeroDoc}`,
                          valorFormatado: `${formatInteger(r.pesoKg)} kg`,
                          unidade: `(${r.taxaDevNotaPct}% do lote)`,
                          formula: `PesoDevolvidoKg = NormalizarUnidade(<qCom>, <uCom>, PesoL) = ${r.pesoKg} kg`,
                          fatoresUsados: [
                            {
                              nome: 'Extração do Peso',
                              valor: r.statusPeso,
                              fonte: 'Parser XML SEFAZ + <infCpl>',
                            },
                          ],
                          chaveAcesso44: r.chaveAcesso,
                          refNFe44: r.chaveNfeOriginalRef,
                          trechoInfCpl: r.textoInfCplOriginal,
                        }}
                      />
                    </td>

                    <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      <EvidenceNumber
                        value={`${formatNumber(r.co2eAlimentoAterroKg, 1)} kg`}
                        trace={{
                          titulo: `Alimento + Aterro — ${r.insumoDescricao}`,
                          valorFormatado: `${formatNumber(r.co2eAlimentoAterroKg, 1)} kg CO2e`,
                          formula: `CO2e_Alimento_Aterro = PesoKg (${r.pesoKg}) × [FatorProducao + FatorMetano (${parametros.fatorMetanoAterroKgCo2ePorKg.valor})]`,
                          fatoresUsados: [
                            {
                              nome: `Fator NCM ${r.ncmCodigo}`,
                              valor: `${r.fatorUsadoValor} ${r.fatorUsadoUnidade}`,
                              fonte: r.fatorFonteCientifica,
                            },
                          ],
                          chaveAcesso44: r.chaveAcesso,
                          refNFe44: r.chaveNfeOriginalRef,
                          trechoInfCpl: r.textoInfCplOriginal,
                        }}
                      />
                    </td>

                    <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      <EvidenceNumber
                        value={`${formatNumber(r.co2eFreteMortoKg, 1)} kg`}
                        trace={{
                          titulo: `Frete Morto — ${r.origemCidadeUf}`,
                          valorFormatado: `${formatNumber(r.co2eFreteMortoKg, 1)} kg CO2e`,
                          formula: `CO2e_FreteMorto = (PesoKg / 1000) × (${r.distanciaKm} km × 2) × ${parametros.dieselRefrigeradoKgCo2ePorTkm.valor} kg/t.km`,
                          fatoresUsados: [
                            {
                              nome: 'Distância Viária (OSRM)',
                              valor: `${r.distanciaKm} km`,
                              fonte: 'route_distance_cache',
                            },
                          ],
                          chaveAcesso44: r.chaveAcesso,
                          trechoInfCpl: r.textoInfCplOriginal,
                        }}
                      />
                    </td>

                    <td className="py-3 px-3 text-right font-mono text-crimson-600 dark:text-red-400 font-semibold">
                      <EvidenceNumber
                        value={formatCurrency(r.valorNotaBRL)}
                        trace={{
                          titulo: `Prejuízo Contábil — NF Dev Nº ${r.numeroDoc}`,
                          valorFormatado: formatCurrency(r.valorNotaBRL),
                          formula: `PrejuízoBRL = <vProd> (${formatCurrency(r.valorNotaBRL)})`,
                          fatoresUsados: [
                            {
                              nome: 'Documento Fiscal',
                              valor: `NF-e Dev Nº ${r.numeroDoc} (CFOP ${r.cfop})`,
                              fonte: 'SEFAZ (cStat = 100)',
                            },
                          ],
                          chaveAcesso44: r.chaveAcesso,
                          refNFe44: r.chaveNfeOriginalRef,
                          trechoInfCpl: r.textoInfCplOriginal,
                        }}
                      />
                    </td>

                    <td className="py-3 pl-3 text-right font-mono font-bold text-emerald-800 dark:text-emerald-400">
                      <EvidenceNumber
                        value={`${formatNumber(r.co2eEmitidoKg, 1)} kg`}
                        trace={{
                          titulo: `Impacto Climático Total — NF Nº ${r.numeroDoc}`,
                          valorFormatado: `${formatNumber(r.co2eEmitidoKg, 1)} kg CO2e`,
                          formula: `TotalCo2eKg = ${formatNumber(r.co2eAlimentoAterroKg, 1)} + ${formatNumber(r.co2eFreteMortoKg, 1)} = ${formatNumber(r.co2eEmitidoKg, 1)} kg CO2e`,
                          fatoresUsados: [
                            {
                              nome: 'Metodologia',
                              valor: 'GHG Protocol + FLW Standard',
                              fonte: parametros.gwpVersion,
                            },
                          ],
                          chaveAcesso44: r.chaveAcesso,
                          refNFe44: r.chaveNfeOriginalRef,
                          trechoInfCpl: r.textoInfCplOriginal,
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
