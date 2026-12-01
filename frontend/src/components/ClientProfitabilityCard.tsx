import React, { useMemo } from 'react';
import {
  FileDown,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Building2,
} from 'lucide-react';
import jsPDF from 'jspdf';
import { Badge, Button, Card, Skeleton, StatePanel } from '@/components/ui/primitives';
import { FiscalLineageBlock } from '@/types/efEntities';
import { formatCurrency, formatNumber } from '@/lib/utils';

interface ClientProfitabilityCardProps {
  blocks: FiscalLineageBlock[];
  loading?: boolean;
  onInspectClientAudit?: () => void;
}

interface ClientSummaryRow {
  key: string;
  nome: string;
  cnpj: string;
  cidadeUf: string;
  totalVendidoBrl: number;
  totalDevolvidoBrl: number;
  totalFreteRetornoBrl: number;
  totalDivergenciaBrl: number;
  perdaTotalBrl: number;
  perdaPct: number | null;
  totalCo2eKg: number;
  notasVendaCount: number;
  notasDevolucaoCount: number;
  scoreMedio: number;
  status: 'RENEGOCIAR' | 'ATENCAO' | 'SAUDAVEL';
  blocks: FiscalLineageBlock[];
}

function generateClientDossierPdf(row: ClientSummaryRow) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Cabeçalho
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('DOSSIE EXECUTIVO DE RENTABILIDADE & RENEGOCIACAO', 14, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `CarbonEngine • Gerado em ${new Date().toLocaleString('pt-BR')} • Baseado em XMLs fiscais (NF-e 55 e CT-e 57)`,
    14,
    21
  );

  let y = 38;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(row.nome, 14, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `CNPJ/CPF: ${row.cnpj || 'Não informado'}  |  Cidade/UF: ${row.cidadeUf}  |  Classificação: ${
      row.status === 'RENEGOCIAR'
        ? 'RENEGOCIAR CONTRATO'
        : row.status === 'ATENCAO'
        ? 'ATENÇÃO COMERCIAL'
        : 'SAUDÁVEL'
    }`,
    14,
    y
  );

  // Quadro Financeiro
  y += 8;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, y, 182, 30, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('VENDIDO (NF-e)', 18, y + 7);
  doc.text('DEVOLVIDO + FRETE', 64, y + 7);
  doc.text('COM DIVERGENCIA', 114, y + 7);
  doc.text('CARBONO DESPERD.', 158, y + 7);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrency(row.totalVendidoBrl), 18, y + 16);
  doc.setTextColor(185, 28, 28);
  doc.text(formatCurrency(row.perdaTotalBrl), 64, y + 16);
  doc.text(formatCurrency(row.totalDivergenciaBrl), 114, y + 16);
  doc.setTextColor(5, 150, 105);
  doc.text(`${formatNumber(row.totalCo2eKg, 1)} kg CO2e`, 158, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const perdaLabel =
    row.perdaPct !== null
      ? `Taxa de Perda Real: ${formatNumber(row.perdaPct, 1)}%`
      : 'Sem NF-e de venda vinculada para %';
  doc.text(
    `${perdaLabel}  •  ${row.notasVendaCount} venda(s)  •  ${row.notasDevolucaoCount} devolução(ões)  •  Confiabilidade média: ${row.scoreMedio}/100`,
    18,
    y + 25
  );

  // Notas e Evidências
  y += 40;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('EVIDENCIAS FISCAIS CONSOLIDADAS (NOTAS E DIVERGENCIAS)', 14, y);
  y += 6;

  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);

  const lines: string[] = [];
  row.blocks.forEach((b, idx) => {
    const isMissing =
      b.parentSaleNfe.id === '00000000-0000-0000-0000-000000000000';
    lines.push(
      `${idx + 1}. ${
        isMissing
          ? 'NF-e de Venda nao importada'
          : `NF-e Venda #${b.parentSaleNfe.nNF}`
      } | ${b.returnNfes.length} devolucao(oes) | Perda: ${formatCurrency(
        b.auditDocument.totalFinancialLossBrl
      )} | Score: ${b.auditDocument.integrityScore}/100`
    );
    b.auditDocument.items.slice(0, 4).forEach((it) => {
      lines.push(
        `   - Dev #${it.returnNfeNumber} | ${it.productDescription.slice(
          0,
          36
        )} | Dev: ${formatCurrency(it.returnedTotalValue)} | Alertas: ${it.discrepancyFlags.join(
          ', '
        )}`
      );
    });
  });

  const wrapped = doc.splitTextToSize(lines.join('\n'), 182);
  doc.text(wrapped.slice(0, 42), 14, y);

  // Rodapé de Recomendação
  doc.setFillColor(241, 245, 249);
  doc.rect(14, 262, 182, 22, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('RECOMENDACAO COMERCIAL:', 18, 269);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const recText =
    row.status === 'RENEGOCIAR'
      ? 'Cliente com perda ou divergencia fiscal acima do limite saudavel. Recomenda-se revisao de clausula de devolucao, trava de preco unitario e cobranca de frete de retorno.'
      : row.status === 'ATENCAO'
      ? 'Monitorar recorrencia de devolucoes e validar motivos registrados nas notas antes de conceder novos descontos comerciais.'
      : 'Operacao dentro da faixa saudavel de devolucao e confiabilidade fiscal.';
  doc.text(doc.splitTextToSize(recText, 174), 18, 275);

  const safeName = row.nome.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 28);
  doc.save(`Dossie_Cliente_${safeName}.pdf`);
}

export const ClientProfitabilityCard: React.FC<
  ClientProfitabilityCardProps
> = ({ blocks, loading = false, onInspectClientAudit }) => {
  const rows = useMemo<ClientSummaryRow[]>(() => {
    const map = new Map<
      string,
      {
        nome: string;
        cnpj: string;
        cidadeUf: string;
        totalVendidoBrl: number;
        totalDevolvidoBrl: number;
        totalFreteRetornoBrl: number;
        totalDivergenciaBrl: number;
        totalCo2eKg: number;
        notasVendaCount: number;
        notasDevolucaoCount: number;
        scores: number[];
        blocks: FiscalLineageBlock[];
      }
    >();

    for (const blk of blocks) {
      const isPlaceholderParent =
        blk.parentSaleNfe.id === '00000000-0000-0000-0000-000000000000';
      const clientActor = !isPlaceholderParent
        ? blk.parentSaleNfe.dest
        : blk.returnNfes[0]?.emit ?? blk.parentSaleNfe.dest;

      const cnpj = (clientActor?.cnpjCpf || '').replace(/\D/g, '');
      const nome =
        clientActor?.xNome && clientActor.xNome !== 'Não informado'
          ? clientActor.xNome
          : blk.auditDocument.destinationMunName || 'Cliente sem identificação';
      const cidadeUf = clientActor?.xMun
        ? `${clientActor.xMun}/${clientActor.uf || ''}`.replace(/\/$/, '')
        : blk.auditDocument.destinationMunName || '—';

      const key = cnpj || nome.toLowerCase();
      const existing = map.get(key) ?? {
        nome,
        cnpj,
        cidadeUf,
        totalVendidoBrl: 0,
        totalDevolvidoBrl: 0,
        totalFreteRetornoBrl: 0,
        totalDivergenciaBrl: 0,
        totalCo2eKg: 0,
        notasVendaCount: 0,
        notasDevolucaoCount: 0,
        scores: [],
        blocks: [],
      };

      const soldFromNfe = blk.parentSaleNfe.itens.reduce(
        (s, it) => s + it.vProd,
        0
      );
      const soldFromAudit = blk.auditDocument.items.reduce(
        (s, it) => s + it.soldTotalValue,
        0
      );
      const returnedFromNfe = blk.returnNfes.reduce(
        (s, r) => s + r.itens.reduce((a, it) => a + it.vProd, 0),
        0
      );
      const returnedFromAudit = blk.auditDocument.items.reduce(
        (s, it) => s + it.returnedTotalValue,
        0
      );
      const freightBrl = blk.freightCtes.reduce((s, c) => s + c.vTPrest, 0);

      existing.totalVendidoBrl += soldFromNfe > 0 ? soldFromNfe : soldFromAudit;
      existing.totalDevolvidoBrl +=
        returnedFromNfe > 0 ? returnedFromNfe : returnedFromAudit;
      existing.totalFreteRetornoBrl += freightBrl;
      existing.totalDivergenciaBrl += blk.auditDocument.unbackedReturnValueBrl;
      existing.totalCo2eKg += blk.auditDocument.totalCo2eKg;
      if (!isPlaceholderParent) existing.notasVendaCount += 1;
      existing.notasDevolucaoCount += blk.returnNfes.length;
      existing.scores.push(blk.auditDocument.integrityScore);
      existing.blocks.push(blk);

      map.set(key, existing);
    }

    return Array.from(map.entries())
      .map(([key, item]): ClientSummaryRow => {
        const perdaTotalBrl =
          item.totalDevolvidoBrl + item.totalFreteRetornoBrl;
        const perdaPct =
          item.totalVendidoBrl > 0
            ? (perdaTotalBrl / item.totalVendidoBrl) * 100
            : null;
        const scoreMedio =
          item.scores.length > 0
            ? Math.round(
                item.scores.reduce((a, b) => a + b, 0) / item.scores.length
              )
            : 100;

        const status: ClientSummaryRow['status'] =
          (perdaPct !== null && perdaPct >= 12) ||
          item.totalDivergenciaBrl > 0 ||
          scoreMedio < 70
            ? 'RENEGOCIAR'
            : (perdaPct !== null && perdaPct >= 5) ||
              item.notasDevolucaoCount > 0
            ? 'ATENCAO'
            : 'SAUDAVEL';

        return {
          key,
          nome: item.nome,
          cnpj: item.cnpj,
          cidadeUf: item.cidadeUf,
          totalVendidoBrl: item.totalVendidoBrl,
          totalDevolvidoBrl: item.totalDevolvidoBrl,
          totalFreteRetornoBrl: item.totalFreteRetornoBrl,
          totalDivergenciaBrl: item.totalDivergenciaBrl,
          perdaTotalBrl,
          perdaPct,
          totalCo2eKg: item.totalCo2eKg,
          notasVendaCount: item.notasVendaCount,
          notasDevolucaoCount: item.notasDevolucaoCount,
          scoreMedio,
          status,
          blocks: item.blocks,
        };
      })
      .sort(
        (a, b) =>
          b.perdaTotalBrl - a.perdaTotalBrl ||
          b.totalDivergenciaBrl - a.totalDivergenciaBrl ||
          b.totalVendidoBrl - a.totalVendidoBrl
      );
  }, [blocks]);

  const renegociarCount = rows.filter((r) => r.status === 'RENEGOCIAR').length;

  return (
    <Card className="overflow-hidden">
      <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              Raio-X de Rentabilidade por Cliente
            </h3>
            {renegociarCount > 0 && (
              <Badge variant="crimson" className="text-[10px]">
                {renegociarCount} cliente(s) para renegociar
              </Badge>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Compare o valor vendido com devoluções, frete de retorno e
            divergências para identificar clientes que corroem a margem.
          </p>
        </div>

        {onInspectClientAudit && (
          <Button variant="outline" size="sm" onClick={onInspectClientAudit}>
            Conferir Notas
          </Button>
        )}
      </div>

      {loading ? (
        <div className="p-5 space-y-3">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
            >
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-3.5 w-48 max-w-full" />
                <Skeleton className="h-2.5 w-32" />
              </div>
              <Skeleton className="h-4 w-20 hidden sm:block" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="p-6">
          <StatePanel
            variant="empty"
            title="Nenhum cliente consolidado ainda"
            description="Importe um lote de XMLs para ver o ranking financeiro por cliente."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Cliente / Cidade</th>
                <th className="py-3 px-3 text-right">Vendido</th>
                <th className="py-3 px-3 text-right">Devolvido + Frete</th>
                <th className="py-3 px-3 text-right">Divergência</th>
                <th className="py-3 px-3 text-right">% Perda</th>
                <th className="py-3 px-3">Ação Comercial</th>
                <th className="py-3 px-4 text-right">Dossiê</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.slice(0, 8).map((row) => (
                <tr
                  key={row.key}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3 px-4 max-w-[240px]">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {row.nome}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {row.cidadeUf} • {row.notasVendaCount} venda(s) •{' '}
                      {row.notasDevolucaoCount} dev.
                    </div>
                  </td>

                  <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {row.totalVendidoBrl > 0
                      ? formatCurrency(row.totalVendidoBrl)
                      : '—'}
                  </td>

                  <td className="py-3 px-3 text-right font-mono font-semibold text-crimson-700 dark:text-red-400 whitespace-nowrap">
                    {formatCurrency(row.perdaTotalBrl)}
                  </td>

                  <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                    <span
                      className={
                        row.totalDivergenciaBrl > 0
                          ? 'font-bold text-crimson-600 dark:text-red-400'
                          : 'text-slate-400'
                      }
                    >
                      {formatCurrency(row.totalDivergenciaBrl)}
                    </span>
                  </td>

                  <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                    {row.perdaPct !== null ? (
                      <span
                        className={
                          row.perdaPct >= 12
                            ? 'font-bold text-crimson-600 dark:text-red-400'
                            : row.perdaPct >= 5
                            ? 'font-semibold text-amber-600 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {formatNumber(row.perdaPct, 1)}%
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[11px]">
                        Sem venda
                      </span>
                    )}
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    {row.status === 'RENEGOCIAR' ? (
                      <Badge variant="crimson" className="text-[10px]">
                        <TrendingDown className="h-3 w-3" />
                        Renegociar Contrato
                      </Badge>
                    ) : row.status === 'ATENCAO' ? (
                      <Badge variant="amber" className="text-[10px]">
                        <AlertTriangle className="h-3 w-3" />
                        Atenção
                      </Badge>
                    ) : (
                      <Badge variant="emerald" className="text-[10px]">
                        <CheckCircle2 className="h-3 w-3" />
                        Saudável
                      </Badge>
                    )}
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => generateClientDossierPdf(row)}
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Dossiê PDF
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
