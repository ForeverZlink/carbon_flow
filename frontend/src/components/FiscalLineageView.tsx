import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  GitFork,
  FileText,
  Truck,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Scale,
  FileWarning,
  Download,
  Search,
  X,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Move,
  Eye,
} from 'lucide-react';
import jsPDF from 'jspdf';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
} from '@/components/ui/primitives';
import {
  AuditDiscrepancyFlag,
  AuditItemEntityDto,
  Cte57EntityDto,
  DisposalDestination,
  Nfe55EntityDto,
  FiscalLineageBlock,
} from '@/types/efEntities';
import {
  Devolucao,
  SeveridadeFalha,
} from '@/types/carbon';
import {
  EMISSION_FACTORS_SEED,
  FISCAL_LINEAGE_BLOCKS,
} from '@/mocks/efChainDataset';
import {
  listarDevolucoes,
  obterResumoAuditoria,
  ResumoAuditoriaIntegridade,
  carbonEventBus,
  listarLineageBlocks,
  atualizarDestinoAuditItem,
} from '@/api/carbonApi';
import { mascararChaveNfe } from '@/lib/chaveNfe';
import { formatCurrency, formatInteger, formatNumber } from '@/lib/utils';

type SelectedNodeForDrawer =
  | { kind: 'PARENT_NFE'; data: Nfe55EntityDto; block: FiscalLineageBlock }
  | { kind: 'RETURN_NFE'; data: Nfe55EntityDto; block: FiscalLineageBlock }
  | { kind: 'CTE_57'; data: Cte57EntityDto; block: FiscalLineageBlock }
  | { kind: 'AUDIT_SUMMARY'; block: FiscalLineageBlock }
  | { kind: 'AUDIT_ITEM'; data: AuditItemEntityDto; block: FiscalLineageBlock }
  | { kind: 'DEVOLUCAO_R12'; data: Devolucao };

const DISCREPANCY_BADGE_MAP: Record<
  AuditDiscrepancyFlag,
  { label: string; variant: 'emerald' | 'amber' | 'crimson' | 'slate' }
> = {
  None: { label: 'Conciliado', variant: 'emerald' },
  QuantityExceeded: {
    label: 'Qtd > Vendida',
    variant: 'crimson',
  },
  UnitPriceDivergence: {
    label: 'Preço Divergente',
    variant: 'crimson',
  },
  UnitMismatchNormalized: {
    label: 'CX → KG',
    variant: 'amber',
  },
  CfopIncoherent: {
    label: 'CFOP Incoerente',
    variant: 'amber',
  },
  LateReturnWindow: {
    label: 'Prazo Tardio',
    variant: 'amber',
  },
  MissingCteEvidence: {
    label: 'Sem CT-e',
    variant: 'slate',
  },
};

const REGRAS_FILTRO = [
  'ALL',
  'R01',
  'R02',
  'R03',
  'R04',
  'R05',
  'R06',
  'R07',
  'R08',
  'R09',
  'R10',
  'R11',
  'R12',
] as const;

interface NodePosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Calcula o ponto exato na borda de um retângulo (card) na direção do outro card,
 * para que a seta preta toque perfeitamente a borda do card como no desenho.
 */
function getRectBorderPoint(
  source: NodePosition,
  target: NodePosition
): { x: number; y: number } {
  const sx = source.x + source.width / 2;
  const sy = source.y + source.height / 2;
  const tx = target.x + target.width / 2;
  const ty = target.y + target.height / 2;

  const dx = tx - sx;
  const dy = ty - sy;

  if (dx === 0 && dy === 0) {
    return { x: sx, y: sy };
  }

  const hw = source.width / 2 + 4;
  const hh = source.height / 2 + 4;

  const scaleX = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
  const scale = Math.min(scaleX, scaleY);

  return {
    x: sx + dx * scale,
    y: sy + dy * scale,
  };
}

export interface FiscalLineageViewProps {
  supplierFilterId?: string | null;
  onClearSupplierFilter?: () => void;
}

const SUPPLIER_ID_TO_CLIENT_COD: Record<string, string> = {
  'cli-campinas-01': 'CLI-00104',
  'cli-ribeirao-02': 'CLI-00219',
  'cli-santos-03': 'CLI-00385',
  'cli-sjc-04': 'CLI-00412',
};

export const FiscalLineageView: React.FC<FiscalLineageViewProps> = ({
  supplierFilterId,
  onClearSupplierFilter,
}) => {
  const [subView, setSubView] = useState<'LINEAGE_GRAPH' | 'TABLE_60'>(
    'LINEAGE_GRAPH'
  );
  const [blocks, setBlocks] = useState<FiscalLineageBlock[]>(
    FISCAL_LINEAGE_BLOCKS
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string>(
    FISCAL_LINEAGE_BLOCKS[0].idGuidBlockAudit
  );
  const [drawerNode, setDrawerNode] = useState<SelectedNodeForDrawer | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Estado do Quadro Interativo (Drag & Drop de Cards + Pan & Zoom)
  const [nodePositions, setNodePositions] = useState<
    Record<string, NodePosition>
  >({});
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [isPanningCanvas, setIsPanningCanvas] = useState(false);
  const [canvasPan, setCanvasPan] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [canvasZoom, setCanvasZoom] = useState<number>(1);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerMovedRef = useRef<boolean>(false);

  // Estado da Tabela de 60 Devoluções (Auditor de Integridade R01-R12)
  const [devolucoes, setDevolucoes] = useState<Devolucao[]>([]);
  const [resumoAuditoria, setResumoAuditoria] =
    useState<ResumoAuditoriaIntegridade | null>(null);
  const [loadingTable, setLoadingTable] = useState(false);
  const [sevFilter, setSevFilter] = useState<'ALL' | SeveridadeFalha>('ALL');
  const [regraFilter, setRegraFilter] = useState<string>('ALL');
  const [clienteFilter, setClienteFilter] = useState<string>('ALL');
  const [valorMinFilter, setValorMinFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal de Notificação de Contestação
  const [contestacaoOpen, setContestacaoOpen] = useState(false);
  const [contestacaoTexto, setContestacaoTexto] = useState('');
  const [contestacaoTitulo, setContestacaoTitulo] = useState('');

  const activeBlock = useMemo(
    () =>
      blocks.find((b) => b.idGuidBlockAudit === selectedBlockId) ?? blocks[0],
    [blocks, selectedBlockId]
  );

  // Posições iniciais em leque (exatamente como no seu desenho!)
  const buildDefaultPositions = (
    blk: FiscalLineageBlock
  ): Record<string, NodePosition> => {
    const map: Record<string, NodePosition> = {};

    // Card Pai à esquerda-centro
    map[blk.parentSaleNfe.id] = {
      x: 70,
      y: 135,
      width: 230,
      height: 155,
    };

    // Cards de Devolução espalhados à direita em leque vertical
    blk.returnNfes.forEach((ret, index) => {
      const xOffset = index === 1 ? 660 : 620;
      const yOffset = 35 + index * 165;
      map[ret.id] = {
        x: xOffset,
        y: yOffset,
        width: 230,
        height: 135,
      };
    });

    // Card do CT-e 57 abaixo na diagonal (como o quadrado inferior do desenho)
    blk.freightCtes.forEach((cte, index) => {
      map[cte.id] = {
        x: 270 + index * 250,
        y: 375,
        width: 225,
        height: 130,
      };
    });

    // Card de Resumo da Auditoria (opcional, arrastável no canto direito/inferior)
    map[blk.auditDocument.id] = {
      x: 940,
      y: 190,
      width: 235,
      height: 165,
    };

    return map;
  };

  useEffect(() => {
    setNodePositions(buildDefaultPositions(activeBlock));
    setCanvasPan({ x: 0, y: 0 });
    setCanvasZoom(1);
  }, [activeBlock.idGuidBlockAudit]);

  const handleResetLayout = () => {
    setNodePositions(buildDefaultPositions(activeBlock));
    setCanvasPan({ x: 0, y: 0 });
    setCanvasZoom(1);
  };

  // Handlers de Drag dos Cards e Pan do Quadro
  const handleNodePointerDown = (
    nodeId: string,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.stopPropagation();
    const pos = nodePositions[nodeId];
    if (!pos) return;
    pointerMovedRef.current = false;
    setDraggingNodeId(nodeId);
    dragOffsetRef.current = {
      x: e.clientX / canvasZoom - pos.x,
      y: e.clientY / canvasZoom - pos.y,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsPanningCanvas(true);
    panStartRef.current = {
      x: e.clientX - canvasPan.x,
      y: e.clientY - canvasPan.y,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingNodeId) {
      pointerMovedRef.current = true;
      const newX = Math.max(
        10,
        Math.round(e.clientX / canvasZoom - dragOffsetRef.current.x)
      );
      const newY = Math.max(
        10,
        Math.round(e.clientY / canvasZoom - dragOffsetRef.current.y)
      );
      setNodePositions((prev) => ({
        ...prev,
        [draggingNodeId]: {
          ...prev[draggingNodeId],
          x: newX,
          y: newY,
        },
      }));
    } else if (isPanningCanvas) {
      setCanvasPan({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y,
      });
    }
  };

  const handleCanvasPointerUp = () => {
    setDraggingNodeId(null);
    setIsPanningCanvas(false);
  };

  const parentTotalValue = useMemo(
    () =>
      activeBlock.parentSaleNfe.itens.reduce((acc, i) => acc + i.vProd, 0),
    [activeBlock]
  );

  const parentTotalWeightKg = useMemo(
    () =>
      activeBlock.parentSaleNfe.volumes[0]?.pesoL ??
      activeBlock.parentSaleNfe.itens.reduce((acc, i) => acc + i.qCom, 0),
    [activeBlock]
  );

  const carregarDadosAuditoria = async () => {
    setLoadingTable(true);
    try {
      const [lista, resumo, apiBlocks] = await Promise.all([
        listarDevolucoes({
          severidade: sevFilter,
          regra: regraFilter,
          clienteCod: clienteFilter,
          valorMin: valorMinFilter ? Number(valorMinFilter) : undefined,
          busca: searchQuery,
        }),
        obterResumoAuditoria(),
        listarLineageBlocks(),
      ]);
      setDevolucoes(lista);
      setResumoAuditoria(resumo);
      if (apiBlocks.length > 0) {
        setBlocks(apiBlocks);
        if (!apiBlocks.some((b) => b.idGuidBlockAudit === selectedBlockId)) {
          setSelectedBlockId(apiBlocks[0].idGuidBlockAudit);
        }
      }
    } finally {
      setLoadingTable(false);
    }
  };

  useEffect(() => {
    if (supplierFilterId) {
      const mappedCod = SUPPLIER_ID_TO_CLIENT_COD[supplierFilterId];
      if (mappedCod) {
        setClienteFilter(mappedCod);
        setSubView('TABLE_60');
      }
    }
  }, [supplierFilterId]);

  useEffect(() => {
    void carregarDadosAuditoria();
  }, [sevFilter, regraFilter, clienteFilter, valorMinFilter, searchQuery]);

  useEffect(() => {
    const handler = () => {
      void carregarDadosAuditoria();
    };
    carbonEventBus.addEventListener('DEMO_DEVOLUCAO_SUSPEITA', handler);
    carbonEventBus.addEventListener('PARAMETROS_ATUALIZADOS', handler);
    return () => {
      carbonEventBus.removeEventListener('DEMO_DEVOLUCAO_SUSPEITA', handler);
      carbonEventBus.removeEventListener('PARAMETROS_ATUALIZADOS', handler);
    };
  }, []);

  const handleCopyKey = (key: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    void navigator.clipboard.writeText(key);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleChangeDisposalDestination = (
    itemId: string,
    newDest: DisposalDestination
  ) => {
    void atualizarDestinoAuditItem(itemId, newDest).then((updatedBlock) => {
      if (updatedBlock) {
        setBlocks((prev) =>
          prev.map((b) =>
            b.idGuidBlockAudit === updatedBlock.idGuidBlockAudit
              ? updatedBlock
              : b
          )
        );
      }
    });
    setBlocks((prev) =>
      prev.map((blk) => {
        if (blk.idGuidBlockAudit !== activeBlock.idGuidBlockAudit) return blk;

        const updatedItems = blk.auditDocument.items.map((item) => {
          if (item.id !== itemId) return item;
          const ef =
            EMISSION_FACTORS_SEED.find((f) =>
              item.ncm.startsWith(f.ncmPrefix)
            ) ?? EMISSION_FACTORS_SEED[0];

          let newDisposalCo2e = item.returnedWeightKg * ef.landfillCo2ePerKg;
          if (newDest === 'Composting') {
            newDisposalCo2e = item.returnedWeightKg * ef.compostingCo2ePerKg;
          } else if (
            newDest === 'FoodBankDonation' ||
            newDest === 'DiscountRedirection'
          ) {
            newDisposalCo2e = 0;
          }

          const roundedDisposal = Number(newDisposalCo2e.toFixed(1));
          return {
            ...item,
            disposalDestination: newDest,
            disposalCo2eKg: roundedDisposal,
            totalCo2eKg: Number(
              (
                item.embeddedFoodCo2eKg +
                item.deadFreightCo2eKg +
                roundedDisposal
              ).toFixed(1)
            ),
          };
        });

        const totalDisposalCo2eKg = Number(
          updatedItems
            .reduce((acc, i) => acc + i.disposalCo2eKg, 0)
            .toFixed(1)
        );
        const totalCo2eKg = Number(
          (
            blk.auditDocument.totalEmbeddedFoodCo2eKg +
            blk.auditDocument.totalDeadFreightCo2eKg +
            totalDisposalCo2eKg
          ).toFixed(1)
        );

        return {
          ...blk,
          auditDocument: {
            ...blk.auditDocument,
            totalDisposalCo2eKg,
            totalCo2eKg,
            items: updatedItems,
          },
        };
      })
    );
  };

  const abrirModalContestacaoBloco = (blk: FiscalLineageBlock) => {
    const itensComDivergencia = blk.auditDocument.items.filter((i) =>
      i.discrepancyFlags.some((f) => f !== 'None')
    );
    setContestacaoTitulo(
      `Notificação de Contestação Fiscal — NF-e Saída Nº ${blk.parentSaleNfe.nNF}`
    );
    setContestacaoTexto(
      `NOTIFICAÇÃO TÉCNICA DE DIVERGÊNCIA EM NF-E DE DEVOLUÇÃO (finNFe = 4)\n` +
        `Emitente Destinatário (Distribuidor): ${blk.parentSaleNfe.emit.xNome} (CNPJ ${blk.parentSaleNfe.emit.cnpjCpf})\n` +
        `Cliente Emitente da Devolução: ${blk.parentSaleNfe.dest.xNome} (CNPJ ${blk.parentSaleNfe.dest.cnpjCpf})\n` +
        `NF-e de Saída Original (FinNFe=1): Nº ${blk.parentSaleNfe.nNF} | Chave: ${blk.parentSaleNfe.accessKey}\n\n` +
        `1. SÍNTESE DAS SUSPEITAS DE IRREGULARIDADE / DIVERGÊNCIAS APURADAS:\n` +
        `Foram identificados ${itensComDivergencia.length} item(ns) com divergência entre a NF-e de Saída original e as NF-es de Devolução vinculadas, totalizando ${formatCurrency(blk.auditDocument.unbackedReturnValueBrl)} sem lastro:\n\n` +
        itensComDivergencia
          .map(
            (it, idx) =>
              `   ${idx + 1}) NF-e Devolução Nº ${it.returnNfeNumber} (Chave ${it.returnNfeAccessKey})\n` +
              `      • Produto: ${it.productDescription} (NCM ${it.ncm} | CFOP ${it.cfop})\n` +
              `      • Físico: Vendido ${it.soldQuantity} ${it.soldUnit} (${it.soldWeightKg} kg) × Devolvido ${it.returnedQuantity} ${it.returnedUnit} (${it.returnedWeightKg} kg)\n` +
              `      • Preço Unitário: Venda ${formatCurrency(it.soldUnitPrice)} × Devolução ${formatCurrency(it.returnedUnitPrice)}`
          )
          .join('\n\n') +
        `\n\nNota Cautelar: Algumas divergências podem ser prática comercial prevista em contrato.`
    );
    setContestacaoOpen(true);
  };

  const abrirModalContestacaoDevolucao = (dev: Devolucao) => {
    setContestacaoTitulo(
      `Notificação de Contestação — NF-e Devolução Nº ${dev.numeroNfe}`
    );
    setContestacaoTexto(
      `NOTIFICAÇÃO DE CONTESTAÇÃO DE DEVOLUÇÃO FISCAL (finNFe = 4)\n` +
        `NF-e Contestada: Nº ${dev.numeroNfe} | Chave: ${dev.chaveDevolucao}\n` +
        `Chave Referenciada (<refNFe>): ${dev.refNFe}\n` +
        `Cliente Emitente: ${dev.clienteNome} (${dev.clienteCod} • CNPJ ${dev.clienteCnpj})\n` +
        `Valor da Nota: ${formatCurrency(dev.valor)} | Score de Integridade: ${dev.score}/100\n\n` +
        `EVIDÊNCIAS TÉCNICAS E XPATH:\n` +
        dev.falhas
          .map(
            (f, i) =>
              `${i + 1}. [${f.severidade}] ${f.regra}\n` +
              `   • Descrição: ${f.descricao}\n` +
              `   • XPath XML: ${f.xpath}\n` +
              `   • Encontrado: ${f.encontrado}\n` +
              `   • Esperado: ${f.esperado}`
          )
          .join('\n\n') +
        `\n\nNota Cautelar: Algumas divergências podem ser prática comercial prevista em contrato.`
    );
    setContestacaoOpen(true);
  };

  const baixarContestacaoPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('CARBONENGINE — NOTIFICACAO TECNICA DE CONTESTACAO FISCAL', 14, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      'Dados preparados para emissao. A emissao fiscal/oficial e feita no sistema proprio (SEFAZ/ERP).',
      14,
      18
    );

    doc.setTextColor(15, 23, 42);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    const linhas = doc.splitTextToSize(contestacaoTexto, 182);
    doc.text(linhas, 14, 34);
    doc.save(`Notificacao_Contestacao_${Date.now()}.pdf`);
  };

  // Monta as conexões (setas pretas dinâmicas) entre o Card Pai e cada Card Filho
  const edges = useMemo(() => {
    const parentPos = nodePositions[activeBlock.parentSaleNfe.id];
    if (!parentPos) return [];

    const list: {
      id: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }[] = [];

    // Setas da Nota Pai -> Cada NF-e de Devolução
    activeBlock.returnNfes.forEach((ret) => {
      const targetPos = nodePositions[ret.id];
      if (!targetPos) return;
      const p1 = getRectBorderPoint(parentPos, targetPos);
      const p2 = getRectBorderPoint(targetPos, parentPos);
      list.push({
        id: `edge-parent-${ret.id}`,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
      });

      // Seta discreta das Devoluções -> Card de Auditoria Consolidada
      const auditPos = nodePositions[activeBlock.auditDocument.id];
      if (auditPos) {
        const a1 = getRectBorderPoint(targetPos, auditPos);
        const a2 = getRectBorderPoint(auditPos, targetPos);
        list.push({
          id: `edge-${ret.id}-audit`,
          x1: a1.x,
          y1: a1.y,
          x2: a2.x,
          y2: a2.y,
        });
      }
    });

    // Setas da Nota Pai -> Cada CT-e 57
    activeBlock.freightCtes.forEach((cte) => {
      const targetPos = nodePositions[cte.id];
      if (!targetPos) return;
      const p1 = getRectBorderPoint(parentPos, targetPos);
      const p2 = getRectBorderPoint(targetPos, parentPos);
      list.push({
        id: `edge-parent-${cte.id}`,
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
      });
    });

    return list;
  }, [nodePositions, activeBlock]);

  return (
    <div className="space-y-6">
      {/* Top KPI Strip Minimalist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 border-slate-200 bg-white shadow-none">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>R$ Devolvido sem Lastro</span>
            <ShieldAlert className="h-4 w-4 text-crimson-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-crimson-700">
            {formatCurrency(
              resumoAuditoria?.valorDevolvidoSemLastroBrl ?? 341280.5
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {resumoAuditoria?.devolucoesSemLastroCount ?? 26} notas c/ falha
            Crítica ou Alta
          </p>
        </Card>

        <Card className="p-4 border-slate-200 bg-white shadow-none">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Devoluções Auditadas</span>
            <FileText className="h-4 w-4 text-slate-700" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900">
            {resumoAuditoria?.totalAuditadas ?? 60}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Vinculadas por chave de 44 dígitos
          </p>
        </Card>

        <Card className="p-4 border-slate-200 bg-white shadow-none">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>% com Suspeita</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900">
            {formatNumber(resumoAuditoria?.percentualComSuspeita ?? 66.7, 1)}%
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Sujeito a validação de acordo comercial
          </p>
        </Card>

        <Card className="p-4 border-slate-200 bg-white shadow-none">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Score Médio</span>
            <Scale className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900">
              {resumoAuditoria?.scoreMedio ?? 71}
            </span>
            <span className="text-xs text-slate-400 font-mono">/ 100</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Ponderado por severidade
          </p>
        </Card>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubView('LINEAGE_GRAPH')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              subView === 'LINEAGE_GRAPH'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <GitFork className="h-3.5 w-3.5" />
            Quadro Interativo de Documentos (Arrastável)
          </button>

          <button
            onClick={() => setSubView('TABLE_60')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              subView === 'TABLE_60'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <FileWarning className="h-3.5 w-3.5" />
            Tabela de Integridade ({devolucoes.length} devoluções)
          </button>
        </div>

        {subView === 'LINEAGE_GRAPH' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Nota Pai:</span>
            <select
              value={selectedBlockId}
              onChange={(e) => setSelectedBlockId(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {blocks.map((b) => (
                <option key={b.idGuidBlockAudit} value={b.idGuidBlockAudit}>
                  NF Saída #{b.parentSaleNfe.nNF} •{' '}
                  {b.auditDocument.destinationMunName} ({b.returnNfes.length}{' '}
                  devoluções)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* MODO 1: QUADRO INTERATIVO (CARDS ARRASTÁVEIS + SETAS PRETAS VIVAS)   */}
      {/* ==================================================================== */}
      {subView === 'LINEAGE_GRAPH' && (
        <div className="space-y-5">
          <Card className="overflow-hidden border-slate-300 shadow-none bg-white">
            {/* Barra de Ferramentas Estilo Quadro Branco */}
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-500">
                <Move className="h-3.5 w-3.5 text-slate-700" />
                <span>
                  Arraste qualquer card para reorganizar • Arraste o fundo para
                  mover a tela • Clique no ícone{' '}
                  <Eye className="inline h-3 w-3 text-slate-700" /> para abrir o
                  XML
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {activeBlock.auditDocument.unbackedReturnValueBrl > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => abrirModalContestacaoBloco(activeBlock)}
                    className="h-7 text-[11px] border-slate-900 text-slate-900 mr-2"
                  >
                    Contestação (
                    {formatCurrency(
                      activeBlock.auditDocument.unbackedReturnValueBrl
                    )}
                    )
                  </Button>
                )}

                <button
                  onClick={() =>
                    setCanvasZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))
                  }
                  className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                  title="Diminuir zoom"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-[11px] px-1.5 text-slate-600">
                  {Math.round(canvasZoom * 100)}%
                </span>
                <button
                  onClick={() =>
                    setCanvasZoom((z) => Math.min(1.35, Number((z + 0.1).toFixed(2))))
                  }
                  className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                  title="Aumentar zoom"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={handleResetLayout}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-700 ml-1"
                >
                  <RotateCcw className="h-3 w-3" />
                  Resetar Posições
                </button>
              </div>
            </div>

            {/* Canvas Infinito / Quadro Branco */}
            <div
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerLeave={handleCanvasPointerUp}
              className={`relative w-full h-[550px] overflow-hidden select-none bg-white ${
                isPanningCanvas ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{
                backgroundImage:
                  'radial-gradient(#cbd5e1 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            >
              <div
                className="absolute inset-0 origin-top-left"
                style={{
                  transform: `translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${canvasZoom})`,
                }}
              >
                {/* Camada SVG com as Setas Pretas Sólidas Dinâmicas */}
                <svg className="absolute inset-0 w-[2000px] h-[1200px] pointer-events-none overflow-visible">
                  <defs>
                    <marker
                      id="solid-black-arrow"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6.5"
                      markerHeight="6.5"
                      orient="auto-start-reverse"
                    >
                      <path
                        d="M 0 1.5 L 8.5 5 L 0 8.5 z"
                        fill="#0f172a"
                      />
                    </marker>
                  </defs>

                  {edges.map((edge) => (
                    <line
                      key={edge.id}
                      x1={edge.x1}
                      y1={edge.y1}
                      x2={edge.x2}
                      y2={edge.y2}
                      stroke="#0f172a"
                      strokeWidth="2"
                      markerEnd="url(#solid-black-arrow)"
                    />
                  ))}
                </svg>

                {/* 1. CARD PAI: NFe 55 de Saída (FinNFe = 1) */}
                {nodePositions[activeBlock.parentSaleNfe.id] && (
                  <div
                    onPointerDown={(e) =>
                      handleNodePointerDown(activeBlock.parentSaleNfe.id, e)
                    }
                    style={{
                      left: nodePositions[activeBlock.parentSaleNfe.id].x,
                      top: nodePositions[activeBlock.parentSaleNfe.id].y,
                      width: nodePositions[activeBlock.parentSaleNfe.id].width,
                      height: nodePositions[activeBlock.parentSaleNfe.id].height,
                    }}
                    className="absolute rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-slate-400">
                        Nota Pai (Saída)
                      </span>
                      <button
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() =>
                          setDrawerNode({
                            kind: 'PARENT_NFE',
                            data: activeBlock.parentSaleNfe,
                            block: activeBlock,
                          })
                        }
                        className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-900"
                        title="Inspecionar XML"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        NFe 55 • #{activeBlock.parentSaleNfe.nNF}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {activeBlock.parentSaleNfe.dest.xMun}/
                        {activeBlock.parentSaleNfe.dest.uf}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-600">
                        {formatInteger(parentTotalWeightKg)} kg
                      </span>
                      <span className="font-bold text-slate-900">
                        {formatCurrency(parentTotalValue)}
                      </span>
                    </div>
                  </div>
                )}

                {/* 2. CARDS FILHOS: Cada NFe 55 de Devolução (FinNFe = 4) */}
                {activeBlock.returnNfes.map((retNfe) => {
                  const pos = nodePositions[retNfe.id];
                  if (!pos) return null;
                  const auditItem = activeBlock.auditDocument.items.find(
                    (ai) => ai.returnNfeNumber === retNfe.nNF
                  );
                  const mainFlag =
                    auditItem?.discrepancyFlags.find((f) => f !== 'None') ??
                    'None';
                  const item = retNfe.itens[0];

                  return (
                    <div
                      key={retNfe.id}
                      onPointerDown={(e) => handleNodePointerDown(retNfe.id, e)}
                      style={{
                        left: pos.x,
                        top: pos.y,
                        width: pos.width,
                        height: pos.height,
                      }}
                      className="absolute rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between">
                        <Badge
                          variant={
                            (DISCREPANCY_BADGE_MAP[mainFlag] ??
                              DISCREPANCY_BADGE_MAP.None).variant
                          }
                          className="text-[10px]"
                        >
                          {
                            (DISCREPANCY_BADGE_MAP[mainFlag] ??
                              DISCREPANCY_BADGE_MAP.None).label
                          }
                        </Badge>
                        <button
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() =>
                            setDrawerNode({
                              kind: 'RETURN_NFE',
                              data: retNfe,
                              block: activeBlock,
                            })
                          }
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-900"
                          title="Inspecionar XML da Devolução"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          NFe 55 Dev • #{retNfe.nNF}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item?.cProd} ({item?.qCom} {item?.uCom})
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-400 text-[10px]">
                          finNFe=4
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatCurrency(item?.vProd ?? 0)}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* 3. CARDS FILHOS: CT-e 57 (Frete Morto) */}
                {activeBlock.freightCtes.map((cte) => {
                  const pos = nodePositions[cte.id];
                  if (!pos) return null;

                  return (
                    <div
                      key={cte.id}
                      onPointerDown={(e) => handleNodePointerDown(cte.id, e)}
                      style={{
                        left: pos.x,
                        top: pos.y,
                        width: pos.width,
                        height: pos.height,
                      }}
                      className="absolute rounded-2xl border-2 border-slate-900 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-slate-400 inline-flex items-center gap-1">
                          <Truck className="h-3 w-3 text-slate-700" />
                          Frete Retorno
                        </span>
                        <button
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() =>
                            setDrawerNode({
                              kind: 'CTE_57',
                              data: cte,
                              block: activeBlock,
                            })
                          }
                          className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-900"
                          title="Inspecionar CT-e 57"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          CTe 57 • #{cte.nCT}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {cte.xMunIni} → {cte.xMunFim}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-600">
                          {cte.qCargaKg} kg
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatCurrency(cte.vTPrest)}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* 4. CARD DE AUDITORIA CONSOLIDADA */}
                {nodePositions[activeBlock.auditDocument.id] && (
                  <div
                    onPointerDown={(e) =>
                      handleNodePointerDown(activeBlock.auditDocument.id, e)
                    }
                    style={{
                      left: nodePositions[activeBlock.auditDocument.id].x,
                      top: nodePositions[activeBlock.auditDocument.id].y,
                      width: nodePositions[activeBlock.auditDocument.id].width,
                      height: nodePositions[activeBlock.auditDocument.id].height,
                    }}
                    className="absolute rounded-2xl border-2 border-slate-900 bg-slate-900 text-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                        Auditoria Consolidada
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-emerald-400">
                          Score {activeBlock.auditDocument.integrityScore}
                        </span>
                        <button
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() =>
                            setDrawerNode({
                              kind: 'AUDIT_SUMMARY',
                              block: activeBlock,
                            })
                          }
                          className="p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white"
                          title="Inspecionar AuditEntity & RouteDistanceCache"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-sm font-bold font-mono text-white">
                        {formatCurrency(
                          activeBlock.auditDocument.totalFinancialLossBrl
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-300">
                        {formatInteger(
                          activeBlock.auditDocument.totalReturnedWeightKg
                        )}{' '}
                        kg devolvidos
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-400 text-[10px]">
                        Escopo 3
                      </span>
                      <span className="font-bold text-emerald-400">
                        {formatNumber(activeBlock.auditDocument.totalCo2eKg, 1)}{' '}
                        kg CO2e
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Tabela Enxuta dos Itens do Bloco abaixo do Quadro */}
            <div className="p-4 border-t border-slate-200 bg-white space-y-2">
              <div className="text-xs font-semibold text-slate-900">
                Conciliação dos Itens ({activeBlock.auditDocument.items.length})
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                      <th className="py-2 px-3">NF Dev / Produto</th>
                      <th className="py-2 px-3 text-right">
                        Vendido × Devolvido
                      </th>
                      <th className="py-2 px-3 text-right">
                        Preço Unit. (Venda × Dev)
                      </th>
                      <th className="py-2 px-3">Diagnóstico</th>
                      <th className="py-2 px-3 text-right">CO2e (kg)</th>
                      <th className="py-2 px-3">Destino</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeBlock.auditDocument.items.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() =>
                          setDrawerNode({
                            kind: 'AUDIT_ITEM',
                            data: item,
                            block: activeBlock,
                          })
                        }
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-2 px-3 font-medium text-slate-900">
                          #{item.returnNfeNumber} • {item.productDescription}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {item.soldQuantity} {item.soldUnit} →{' '}
                          <strong>
                            {item.returnedQuantity} {item.returnedUnit}
                          </strong>
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {formatCurrency(item.soldUnitPrice)} →{' '}
                          <strong
                            className={
                              item.unitPriceDifference > 0
                                ? 'text-crimson-600'
                                : 'text-slate-900'
                            }
                          >
                            {formatCurrency(item.returnedUnitPrice)}
                          </strong>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap gap-1">
                            {(Array.isArray(item.discrepancyFlags)
                              ? item.discrepancyFlags
                              : ['None' as const]
                            ).map((fl) => {
                              const badgeMeta =
                                DISCREPANCY_BADGE_MAP[fl] ??
                                DISCREPANCY_BADGE_MAP.None;
                              return (
                                <Badge
                                  key={fl}
                                  variant={badgeMeta.variant}
                                  className="text-[10px]"
                                >
                                  {badgeMeta.label}
                                </Badge>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                          {formatNumber(item.totalCo2eKg, 1)}
                        </td>
                        <td
                          className="py-2 px-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            value={item.disposalDestination}
                            onChange={(e) =>
                              handleChangeDisposalDestination(
                                item.id,
                                e.target.value as DisposalDestination
                              )
                            }
                            className="h-7 rounded border border-slate-300 bg-white px-2 text-[11px] text-slate-800 focus:border-slate-900 focus:outline-none"
                          >
                            <option value="Landfill">Aterro</option>
                            <option value="Composting">Compostagem</option>
                            <option value="FoodBankDonation">Doação</option>
                            <option value="DiscountRedirection">
                              Redirecionamento
                            </option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODO 2: TABELA COMPLETA DE AUDITORIA DE INTEGRIDADE (60 DEVOLUÇÕES)  */}
      {/* ==================================================================== */}
      {subView === 'TABLE_60' && (
        <Card className="overflow-hidden border-slate-200/70 shadow-none bg-white">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar NF devolução, chave refNFe, cliente ou produto..."
                className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {supplierFilterId && (
                <Badge
                  variant="emerald"
                  className="py-1 px-2.5 cursor-pointer"
                  onClick={() => {
                    setClienteFilter('ALL');
                    onClearSupplierFilter?.();
                  }}
                >
                  Filtro do Mapa Ativo ({clienteFilter})
                  <X className="h-3 w-3 ml-1" />
                </Badge>
              )}

              <select
                value={sevFilter}
                onChange={(e) =>
                  setSevFilter(e.target.value as 'ALL' | SeveridadeFalha)
                }
                aria-label="Filtrar por severidade"
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700"
              >
                <option value="ALL">Todas Severidades</option>
                <option value="CRITICA">Crítica (-40 pts)</option>
                <option value="ALTA">Alta (-20 pts)</option>
                <option value="MEDIA">Média (-8 pts)</option>
                <option value="BAIXA">Baixa (-3 pts)</option>
              </select>

              <select
                value={regraFilter}
                onChange={(e) => setRegraFilter(e.target.value)}
                aria-label="Filtrar por regra"
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700"
              >
                {REGRAS_FILTRO.map((r) => (
                  <option key={r} value={r}>
                    {r === 'ALL' ? 'Todas as Regras (R01–R12)' : `Regra ${r}`}
                  </option>
                ))}
              </select>

              <select
                value={clienteFilter}
                onChange={(e) => setClienteFilter(e.target.value)}
                aria-label="Filtrar por cliente"
                className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700"
              >
                <option value="ALL">Todos Clientes</option>
                <option value="CLI-00104">CLI-00104 (Campinas)</option>
                <option value="CLI-00219">CLI-00219 (Ribeirão Preto)</option>
                <option value="CLI-00385">CLI-00385 (Santos)</option>
                <option value="CLI-00412">CLI-00412 (S. J. Campos)</option>
                <option value="CLI-00509">CLI-00509 (Pouso Alegre - MG)</option>
              </select>

              <input
                type="number"
                value={valorMinFilter}
                onChange={(e) => setValorMinFilter(e.target.value)}
                placeholder="Valor mín (R$)"
                className="h-9 w-32 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-3">Cliente (Código Cliente)</th>
                  <th className="py-3 px-3">NF Dev ↔ Ref Venda (&lt;refNFe&gt;)</th>
                  <th className="py-3 px-3">Produto (Código do Item / NCM / CFOP)</th>
                  <th className="py-3 px-3 text-right">Quebra (kg)</th>
                  <th className="py-3 px-3 text-right">Valor (R$)</th>
                  <th className="py-3 px-4">Score de Integridade</th>
                  <th className="py-3 px-4">Status / Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingTable ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Carregando lotes auditados...
                    </td>
                  </tr>
                ) : devolucoes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Nenhuma devolução encontrada para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  devolucoes.map((dev) => (
                    <tr
                      key={dev.id}
                      onClick={() =>
                        setDrawerNode({ kind: 'DEVOLUCAO_R12', data: dev })
                      }
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(dev.dhEmi).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900 truncate max-w-[190px]">
                          {dev.clienteNome}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {dev.clienteCod} • {dev.cidadeUf}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <div className="font-semibold text-slate-900">
                          Dev Nº {dev.numeroNfe}
                        </div>
                        <div className="inline-flex items-center gap-1 text-[10px] text-emerald-700">
                          <span>↳ {mascararChaveNfe(dev.refNFe)}</span>
                          <button
                            onClick={(e) => handleCopyKey(dev.refNFe, e)}
                            className="text-emerald-700 hover:text-emerald-900"
                            title="Copiar refNFe (44 dígitos)"
                          >
                            {copiedKey === dev.refNFe ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-800 truncate max-w-[200px]">
                          {dev.itemNome}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {dev.itemCod} • NCM {dev.ncm} • CFOP {dev.cfop}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                        <span className="font-semibold text-slate-900 block">
                          {formatInteger(dev.qtdDevolvidaKg)} kg
                        </span>
                        <span className="text-[10px] text-slate-400">
                          de {formatInteger(dev.qtdVendidaOriginalKg)} kg
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(dev.valor)}
                      </td>
                      <td className="py-3 px-4 w-40">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                dev.score >= 85
                                  ? 'bg-emerald-600'
                                  : dev.score >= 55
                                  ? 'bg-amber-500'
                                  : 'bg-crimson-600'
                              }`}
                              style={{ width: `${dev.score}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-bold w-7 text-right">
                            {dev.score}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {dev.falhas.length} falha(s)
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              dev.status === 'OK'
                                ? 'emerald'
                                : dev.status === 'SUSPEITA'
                                ? 'amber'
                                : 'crimson'
                            }
                          >
                            {dev.status === 'OK'
                              ? 'OK'
                              : dev.status === 'SUSPEITA'
                              ? 'Suspeita'
                              : 'Crítica'}
                          </Badge>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const targetBlk =
                                blocks.find((b) =>
                                  b.parentSaleNfe.dest.xNome
                                    .toLowerCase()
                                    .includes(
                                      dev.cidadeUf.split(' - ')[0].toLowerCase()
                                    )
                                ) ?? blocks[0];
                              setSelectedBlockId(targetBlk.idGuidBlockAudit);
                              setSubView('LINEAGE_GRAPH');
                            }}
                            className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600"
                            title="Ver esta operação no Quadro Interativo"
                          >
                            <GitFork className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* ==================================================================== */}
      {/* MODAL DE INSPEÇÃO DETALHADA (AO CLICAR NO ÍCONE DE OLHO OU LINHA)     */}
      {/* ==================================================================== */}
      <Dialog
        open={Boolean(drawerNode)}
        onOpenChange={(open) => !open && setDrawerNode(null)}
      >
        <DialogContent className="max-w-2xl">
          {drawerNode && drawerNode.kind === 'DEVOLUCAO_R12' && (
            <div className="space-y-4 min-w-0 pr-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      drawerNode.data.status === 'OK'
                        ? 'emerald'
                        : drawerNode.data.status === 'SUSPEITA'
                        ? 'amber'
                        : 'crimson'
                    }
                  >
                    Status: {drawerNode.data.status} (Score {drawerNode.data.score}/100)
                  </Badge>
                  <span className="font-mono text-xs text-slate-500">
                    NF-e Dev Nº {drawerNode.data.numeroNfe}
                  </span>
                </div>

                {drawerNode.data.falhas.length > 0 && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      const d = drawerNode.data;
                      setDrawerNode(null);
                      abrirModalContestacaoDevolucao(d);
                    }}
                  >
                    Gerar notificação de contestação
                  </Button>
                )}
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {drawerNode.data.clienteNome} ({drawerNode.data.clienteCod})
                </h3>
                <p className="font-mono text-[11px] text-slate-500 break-all mt-1">
                  Chave Devolução: {drawerNode.data.chaveDevolucao}
                </p>
                <p className="font-mono text-[11px] text-emerald-700 break-all">
                  ↳ refNFe: {drawerNode.data.refNFe}
                </p>
              </div>

              {drawerNode.data.falhas.length === 0 ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>
                    Nenhuma inconsistência fiscal detectada. Vínculo &lt;refNFe&gt;,
                    quantidades e preços 100% conciliados.
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <span className="text-xs font-semibold text-slate-800 block">
                    Inconsistências Detectadas (Suspeita de Irregularidade):
                  </span>
                  {drawerNode.data.falhas.map((f, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-slate-900">
                          {f.regra}
                        </span>
                        <Badge
                          variant={
                            f.severidade === 'CRITICA'
                              ? 'crimson'
                              : f.severidade === 'ALTA'
                              ? 'amber'
                              : 'slate'
                          }
                        >
                          {f.severidade}
                        </Badge>
                      </div>
                      <p className="text-slate-600">{f.descricao}</p>
                      <div className="font-mono text-[11px] text-slate-800 bg-white px-2 py-1 rounded border border-slate-200 break-all">
                        XPath: {f.xpath}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                        <div className="rounded bg-crimson-50/70 border border-crimson-200/70 p-2 text-crimson-900 break-all">
                          <strong>Encontrado:</strong> {f.encontrado}
                        </div>
                        <div className="rounded bg-emerald-50/70 border border-emerald-200/70 p-2 text-emerald-900 break-all">
                          <strong>Esperado:</strong> {f.esperado}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] text-slate-200 overflow-x-auto">
                <pre className="whitespace-pre-wrap break-all leading-relaxed">
                  {drawerNode.data.xml}
                </pre>
              </div>
            </div>
          )}

          {drawerNode &&
            (drawerNode.kind === 'PARENT_NFE' ||
              drawerNode.kind === 'RETURN_NFE') && (
              <div className="space-y-4 min-w-0 pr-2">
                <div className="flex items-center justify-between pr-6">
                  <Badge variant="slate">
                    NFe Modelo {drawerNode.data.documentModel} • FinNFe ={' '}
                    {drawerNode.data.finNFe}
                  </Badge>
                  <span className="font-mono text-xs text-slate-500">
                    Nº {drawerNode.data.nNF}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {drawerNode.data.natOp}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-500 break-all mt-1">
                    Chave: {drawerNode.data.accessKey}
                  </p>
                  {drawerNode.data.chavesNFeReferenciadas.length > 0 && (
                    <p className="font-mono text-[11px] text-emerald-700 break-all mt-0.5">
                      Referencia: {drawerNode.data.chavesNFeReferenciadas.join(', ')}
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-400 block text-[11px]">
                        Emitente
                      </span>
                      <span className="font-medium text-slate-900">
                        {drawerNode.data.emit.xNome}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">
                        Destinatário
                      </span>
                      <span className="font-medium text-slate-900">
                        {drawerNode.data.dest.xNome}
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-200/70 font-mono text-[11px] text-slate-600">
                    <strong>Observação (&lt;infCpl&gt;):</strong> "
                    {drawerNode.data.infCpl}"
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] text-slate-200 overflow-x-auto">
                  <pre className="whitespace-pre-wrap break-all leading-relaxed">
                    {drawerNode.data.xmlRaw}
                  </pre>
                </div>
              </div>
            )}

          {drawerNode && drawerNode.kind === 'CTE_57' && (
            <div className="space-y-4 min-w-0 pr-2">
              <Badge variant="slate">CT-e Modelo 57 (Frete de Retorno)</Badge>
              <h3 className="text-sm font-bold text-slate-900">
                CT-e Nº {drawerNode.data.nCT} — {drawerNode.data.emitNome}
              </h3>
              <p className="font-mono text-[11px] text-slate-500 break-all">
                Chave: {drawerNode.data.accessKey}
              </p>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
                <div>
                  <strong>Rota:</strong> {drawerNode.data.xMunIni}/
                  {drawerNode.data.ufIni} → {drawerNode.data.xMunFim}/
                  {drawerNode.data.ufFim}
                </div>
                <div>
                  <strong>Peso Transportado:</strong> {drawerNode.data.qCargaKg}{' '}
                  kg
                </div>
                <div>
                  <strong>Custo do Frete (VTPrest):</strong>{' '}
                  {formatCurrency(drawerNode.data.vTPrest)}
                </div>
              </div>
            </div>
          )}

          {drawerNode && drawerNode.kind === 'AUDIT_ITEM' && (
            <div className="space-y-4 min-w-0 pr-2">
              <Badge variant="slate">Conciliação do Item (audit_items)</Badge>
              <h3 className="text-sm font-bold text-slate-900">
                {drawerNode.data.productDescription} (NCM {drawerNode.data.ncm})
              </h3>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Vendido na Nota Pai
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {drawerNode.data.soldQuantity} {drawerNode.data.soldUnit}{' '}
                      ({formatCurrency(drawerNode.data.soldUnitPrice)}/kg)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Devolvido na Nota #{drawerNode.data.returnNfeNumber}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {drawerNode.data.returnedQuantity}{' '}
                      {drawerNode.data.returnedUnit} (
                      {formatCurrency(drawerNode.data.returnedUnitPrice)}/kg)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {drawerNode && drawerNode.kind === 'AUDIT_SUMMARY' && (
            <div className="space-y-4 min-w-0 pr-2">
              <Badge variant="slate">
                Consolidação (audit_documents + route_distance_cache)
              </Badge>
              <h3 className="text-sm font-bold text-slate-900">
                Bloco {drawerNode.block.idGuidBlockAudit}
              </h3>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-2 font-mono">
                <div>
                  <strong>OriginCep / OriginIbgeCode:</strong>{' '}
                  {drawerNode.block.routeCache.originCep} /{' '}
                  {drawerNode.block.routeCache.originIbgeCode} (
                  {drawerNode.block.routeCache.originLat},{' '}
                  {drawerNode.block.routeCache.originLon})
                </div>
                <div>
                  <strong>DestinationCep / DestinationIbgeCode:</strong>{' '}
                  {drawerNode.block.routeCache.destinationCep} /{' '}
                  {drawerNode.block.routeCache.destinationIbgeCode} (
                  {drawerNode.block.routeCache.destinationLat},{' '}
                  {drawerNode.block.routeCache.destinationLon})
                </div>
                <div>
                  <strong>DistanceKm ({drawerNode.block.routeCache.source}):</strong>{' '}
                  {drawerNode.block.routeCache.distanceKm} km
                </div>
                <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-2">
                  <div>
                    <strong>TotalReturnedWeightKg:</strong>{' '}
                    {drawerNode.block.auditDocument.totalReturnedWeightKg} kg
                  </div>
                  <div>
                    <strong>TotalFinancialLossBrl:</strong>{' '}
                    {formatCurrency(
                      drawerNode.block.auditDocument.totalFinancialLossBrl
                    )}
                  </div>
                  <div>
                    <strong>TotalEmbeddedFoodCo2eKg:</strong>{' '}
                    {drawerNode.block.auditDocument.totalEmbeddedFoodCo2eKg} kg
                  </div>
                  <div>
                    <strong>TotalDeadFreightCo2eKg:</strong>{' '}
                    {drawerNode.block.auditDocument.totalDeadFreightCo2eKg} kg
                  </div>
                  <div>
                    <strong>TotalDisposalCo2eKg:</strong>{' '}
                    {drawerNode.block.auditDocument.totalDisposalCo2eKg} kg
                  </div>
                  <div>
                    <strong>TotalCo2eKg:</strong>{' '}
                    {drawerNode.block.auditDocument.totalCo2eKg} kg
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200 font-sans">
                  <strong>{drawerNode.block.auditDocument.lossReasonCategory}:</strong>{' '}
                  {drawerNode.block.auditDocument.lossReasonSummary}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ==================================================================== */}
      {/* MODAL DE NOTIFICAÇÃO DE CONTESTAÇÃO (EDITÁVEL, COPIÁVEL, PDF)        */}
      {/* ==================================================================== */}
      <Dialog open={contestacaoOpen} onOpenChange={setContestacaoOpen}>
        <DialogContent className="max-w-2xl">
          <div className="space-y-4 min-w-0 pr-2">
            <div>
              <Badge variant="slate" className="mb-1.5">
                Minuta Técnica Pré-Preenchida
              </Badge>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                {contestacaoTitulo}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Dados preparados para emissão. A emissão fiscal/oficial é feita
                no sistema próprio (SEFAZ/ERP).
              </p>
            </div>

            <textarea
              value={contestacaoTexto}
              onChange={(e) => setContestacaoTexto(e.target.value)}
              rows={14}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-[11px] text-slate-800 leading-relaxed focus:bg-white focus:border-slate-900 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleCopyKey(contestacaoTexto)}
              >
                {copiedKey === contestacaoTexto ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Texto Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar Notificação
                  </>
                )}
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={baixarContestacaoPdf}
              >
                <Download className="h-3.5 w-3.5" />
                Baixar PDF de Contestação
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
