import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  HeartHandshake,
  Store,
  Copy,
  Check,
  Download,
  MessageCircle,
} from 'lucide-react';
import jsPDF from 'jspdf';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
} from '@/components/ui/primitives';
import { formatCurrency, formatNumber } from '@/lib/utils';

export type LegalDocumentKind =
  | 'CONTESTACAO'
  | 'LEI_14016'
  | 'LIQUIDACAO_RELAMPAGO';

export interface LegalActionPayload {
  kind: LegalDocumentKind;
  title: string;
  subtitle: string;
  badgeText: string;
  financialHighlightLabel: string;
  financialHighlightValue: string;
  climateHighlightLabel: string;
  climateHighlightValue: string;
  documentBody: string;
  whatsappMessage: string;
  fileNamePrefix: string;
}

interface LegalActionModalProps {
  payload: LegalActionPayload | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const LegalActionModal: React.FC<LegalActionModalProps> = ({
  payload,
  open,
  onOpenChange,
}) => {
  const [editableText, setEditableText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (payload) {
      setEditableText(payload.documentBody);
      setCopied(false);
    }
  }, [payload]);

  if (!payload) return null;

  const handleCopy = () => {
    void navigator.clipboard.writeText(editableText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(payload.title.toUpperCase().slice(0, 72), 14, 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(167, 243, 208);
    doc.text(
      `${payload.financialHighlightLabel}: ${payload.financialHighlightValue}  |  ${payload.climateHighlightLabel}: ${payload.climateHighlightValue}`,
      14,
      17.5
    );
    doc.setTextColor(203, 213, 225);
    doc.text(
      'Minuta tecnica gerada pelo CarbonFlow. Emissao fiscal oficial realizada no ERP/SEFAZ do contribuinte.',
      14,
      22.5
    );

    doc.setTextColor(15, 23, 42);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.3);
    const lines = doc.splitTextToSize(editableText, 182);
    doc.text(lines, 14, 35);
    doc.save(`${payload.fileNamePrefix}_${Date.now()}.pdf`);
  };

  const Icon =
    payload.kind === 'CONTESTACAO'
      ? ShieldAlert
      : payload.kind === 'LEI_14016'
      ? HeartHandshake
      : Store;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    payload.whatsappMessage
  )}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <div className="space-y-4 min-w-0 pr-1">
          <div className="space-y-1.5 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-2 pr-6">
              <Badge
                variant={payload.kind === 'CONTESTACAO' ? 'crimson' : 'emerald'}
              >
                <Icon className="h-3 w-3" />
                {payload.badgeText}
              </Badge>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {payload.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {payload.subtitle}
            </p>
          </div>

          {/* Resumo de Impacto Financeiro + Contrafactual Climático */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                {payload.financialHighlightLabel}
              </span>
              <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-100">
                {payload.financialHighlightValue}
              </span>
            </div>

            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/30 p-3">
              <span className="text-[10px] uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">
                {payload.climateHighlightLabel}
              </span>
              <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400">
                {payload.climateHighlightValue}
              </span>
            </div>
          </div>

          <textarea
            value={editableText}
            onChange={(e) => setEditableText(e.target.value)}
            rows={13}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3.5 font-mono text-[11px] text-slate-800 dark:text-slate-200 leading-relaxed focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Enviar em 1 Clique no WhatsApp
            </a>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleCopy}>
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar Texto
                  </>
                )}
              </Button>

              <Button variant="primary" size="sm" onClick={handleDownloadPdf}>
                <Download className="h-3.5 w-3.5" />
                Baixar PDF Oficial
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export function buildLei14016Payload(params: {
  doadorNome: string;
  doadorCnpj: string;
  receptorNome: string;
  receptorEndereco: string;
  receptorTipo: string;
  origemCidade: string;
  produtoDescricao: string;
  ncm: string;
  pesoKg: number;
  valorOriginalBrl: number;
  tempAtualC: number;
  janelaFormatada: string;
  distanciaDesvioKm: number;
  baselineAterroCo2eKg: number;
  freteDesvioCo2eKg: number;
  embeddedFoodCo2eKg: number;
  descontoSugeridoPct?: number;
}): LegalActionPayload {
  const deltaLiquidoEvitadoKg = Math.max(
    0,
    Number((params.baselineAterroCo2eKg - params.freteDesvioCo2eKg).toFixed(1))
  );
  const isDonation =
    params.receptorTipo === 'BANCO_ALIMENTOS' ||
    params.receptorTipo === 'COMPOSTAGEM';

  if (!isDonation) {
    const offPct = params.descontoSugeridoPct ?? 30;
    const valorLiquidoRecuperado = Math.round(
      params.valorOriginalBrl * (1 - offPct / 100)
    );
    const body =
      `PROPOSTA COMERCIAL EXPRESSA — ESCOAMENTO SECUNDÁRIO B2B\n` +
      `====================================================================\n` +
      `Vendedor (CD/Rota): ${params.doadorNome} (CNPJ ${params.doadorCnpj})\n` +
      `Comprador Secundário: ${params.receptorNome}\n` +
      `Local de Entrega: ${params.receptorEndereco} (${params.distanciaDesvioKm} km da doca atual)\n\n` +
      `1. LOTE E CONDIÇÃO TERMODINÂMICA (MODELO Q10 = 2,0):\n` +
      `   • Produto: ${params.produtoDescricao} (NCM ${params.ncm})\n` +
      `   • Peso Líquido: ${params.pesoKg} kg | Temperatura atual: ${params.tempAtualC.toFixed(1)} °C\n` +
      `   • Vida útil estimada restante: ${params.janelaFormatada}\n\n` +
      `2. CONDIÇÃO COMERCIAL DE SALVAMENTO (${offPct}% OFF):\n` +
      `   • Valor original em NF: ${formatCurrency(params.valorOriginalBrl)}\n` +
      `   • Valor líquido p/ liquidação imediata: ${formatCurrency(valorLiquidoRecuperado)}\n` +
      `   • CFOP sugerido na remessa/venda: 5.102 / 5.949\n\n` +
      `3. CONTRAFACTUAL CLIMÁTICO AUDITÁVEL (GHG PROTOCOL):\n` +
      `   • Baseline evitado (Aterro Cat. 5 + Retorno CD): ${formatNumber(params.baselineAterroCo2eKg, 1)} kg CO2e\n` +
      `   • (-) Emissão do frete de desvio (${params.distanciaDesvioKm} km): -${formatNumber(params.freteDesvioCo2eKg, 1)} kg CO2e\n` +
      `   • (=) DELTA LÍQUIDO EVITADO: ${formatNumber(deltaLiquidoEvitadoKg, 1)} kg CO2e\n` +
      `   • Pegada nutricional preservada (Cat. 1 informativo): ${formatNumber(params.embeddedFoodCo2eKg, 1)} kg CO2e`;

    return {
      kind: 'LIQUIDACAO_RELAMPAGO',
      title: `Liquidação Relâmpago B2B (${offPct}% OFF) — ${params.receptorNome}`,
      subtitle:
        'Precificação dinâmica baseada na vida útil restante (Q10) com contrafactual líquido de carbono.',
      badgeText: `Recuperação Comercial • ${offPct}% OFF`,
      financialHighlightLabel: 'Caixa Recuperado Hoje',
      financialHighlightValue: formatCurrency(valorLiquidoRecuperado),
      climateHighlightLabel: 'Delta Líquido Evitado (Aterro − Desvio)',
      climateHighlightValue: `-${formatNumber(deltaLiquidoEvitadoKg, 1)} kg CO2e`,
      documentBody: body,
      whatsappMessage: `Olá, *${params.receptorNome}*! Temos lote imediato próximo a ${params.origemCidade} (${params.distanciaDesvioKm} km): *${params.produtoDescricao}* (${params.pesoKg} kg a ${params.tempAtualC.toFixed(1)}°C • validade estimada ${params.janelaFormatada}) com *${offPct}% OFF* por *${formatCurrency(valorLiquidoRecuperado)}*. Podemos direcionar o caminhão agora?`,
      fileNamePrefix: 'Proposta_Liquidacao_B2B',
    };
  }

  const economiaDescarteAterroBrl = Math.round((params.pesoKg / 1000) * 420 + 180);
  const body =
    `TERMO DE DOAÇÃO SEGURA DE ALIMENTOS — LEI FEDERAL Nº 14.016/2020\n` +
    `====================================================================\n` +
    `1. IDENTIFICAÇÃO DAS PARTES:\n` +
    `   Doador: ${params.doadorNome} (CNPJ ${params.doadorCnpj})\n` +
    `   Entidade Receptora: ${params.receptorNome}\n` +
    `   Endereço de Entrega: ${params.receptorEndereco} (${params.distanciaDesvioKm} km)\n\n` +
    `2. ENQUADRAMENTO JURÍDICO E FISCAL:\n` +
    `   • Amparo Legal: Lei Federal nº 14.016, de 23/06/2020 (Arts. 1º a 3º — Combate ao\n` +
    `     Desperdício de Alimentos e doação de excedentes próprios para consumo humano).\n` +
    `   • Natureza Fiscal Sugerida: CFOP 5.910 / 6.910 (Remessa em bonificação/doação)\n` +
    `     com isenção de ICMS conforme Convênio ICMS 18/2003 / RICMS aplicável.\n\n` +
    `3. LAUDO DE INTEGRIDADE FÍSICA E SANITÁRIA:\n` +
    `   • Alimento: ${params.produtoDescricao} (NCM ${params.ncm})\n` +
    `   • Massa Líquida Doada: ${params.pesoKg} kg (Valor contábil de origem: ${formatCurrency(params.valorOriginalBrl)})\n` +
    `   • Temperatura aferida na carga: ${params.tempAtualC.toFixed(1)} °C | Janela Q10 restante: ${params.janelaFormatada}\n` +
    `   • Declaração: Produto íntegro dentro das condições higiênico-sanitárias, recusado\n` +
    `     exclusivamente por padrão estético/comercial ou janela logística.\n\n` +
    `4. BALANÇO DE CARBONO COM CONTRAFACTUAL (GHG PROTOCOL — SEM DUPLA CONTAGEM):\n` +
    `   • Baseline Evitado (Aterro Sanitário Cat. 5 + Frete Volta): +${formatNumber(params.baselineAterroCo2eKg, 1)} kg CO2e\n` +
    `   • (-) Emissão do Transporte até a Entidade (${params.distanciaDesvioKm} km): -${formatNumber(params.freteDesvioCo2eKg, 1)} kg CO2e\n` +
    `   • (=) DELTA LÍQUIDO DE EMISSÃO EVITADA: ${formatNumber(deltaLiquidoEvitadoKg, 1)} kg CO2e\n` +
    `   • Nota Cat. 1 (Informativo FLW): Preserva a função nutricional de ${formatNumber(params.embeddedFoodCo2eKg, 1)} kg CO2e agrícolas.`;

  return {
    kind: 'LEI_14016',
    title: `Termo de Doação Segura (Lei 14.016/2020) — ${params.receptorNome}`,
    subtitle:
      'Respaldo jurídico ao doador de boa-fé + CFOP 5.910 + cálculo contrafactual descontando o frete do desvio.',
    badgeText: 'Lei Federal 14.016/2020 • CFOP 5.910',
    financialHighlightLabel: 'Custo de Aterro/Retorno Evitado',
    financialHighlightValue: `+${formatCurrency(economiaDescarteAterroBrl)}`,
    climateHighlightLabel: 'Delta Líquido Evitado (Aterro − Desvio)',
    climateHighlightValue: `-${formatNumber(deltaLiquidoEvitadoKg, 1)} kg CO2e`,
    documentBody: body,
    whatsappMessage: `Olá, *${params.receptorNome}*! Temos doação imediata amparada pela *Lei 14.016/2020*: *${params.produtoDescricao}* (${params.pesoKg} kg a ${params.tempAtualC.toFixed(1)}°C • janela útil ${params.janelaFormatada}), a ${params.distanciaDesvioKm} km de vocês. Conseguem receber o caminhão agora?`,
    fileNamePrefix: 'Termo_Doacao_Lei_14016',
  };
}
