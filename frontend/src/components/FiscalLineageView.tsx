import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Loader2,
  ClipboardCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  StatePanel,
} from '@/components/ui/primitives';
import {
  DockCheckinModal,
} from '@/components/DockCheckinModal';
import {
  LegalActionModal,
  LegalActionPayload,
} from '@/components/LegalActionModal';
import {
  NoteAutocomplete,
  AutocompleteOption,
} from '@/components/ui/NoteAutocomplete';
import {
  AuditDiscrepancyFlag,
  AuditItemEntityDto,
  Cte57EntityDto,
  DisposalDestination,
  Nfe55EntityDto,
  FiscalLineageBlock,
} from '@/types/efEntities';
import { Devolucao } from '@/types/carbon';
import {
  listarMatrizDevolucoes,
  ResumoAuditoriaIntegridade,
  SeveridadeFiltroAuditoria,
  carbonEventBus,
  listarLineageBlocks,
  atualizarDestinoAuditItem,
  inspecionarDevolucaoPorId,
  ReturnAuditInspectionResult,
  getApiSourceMode,
  setApiSourceMode,
  formatApiErrorMessage,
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
  QuantityExceeded: { label: 'Qtd > Vendida', variant: 'crimson' },
  UnitPriceDivergence: { label: 'Preço Divergente', variant: 'crimson' },
  UnitMismatchNormalized: { label: 'CX → KG', variant: 'amber' },
  CfopIncoherent: { label: 'CFOP Incoerente', variant: 'amber' },
  LateReturnWindow: { label: 'Prazo Tardio', variant: 'amber' },
  MissingCteEvidence: { label: 'Sem CT-e', variant: 'slate' },
  OrphanItem: { label: 'Item Órfão', variant: 'crimson' },
  BranchDifferent: { label: 'Filial Divergente', variant: 'amber' },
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
  if (dx === 0 && dy === 0) return { x: sx, y: sy };

  const hw = source.width / 2 + 4;
  const hh = source.height / 2 + 4;
  const scaleX = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
  const scale = Math.min(scaleX, scaleY);

  return { x: sx + dx * scale, y: sy + dy * scale };
}

export type BlockDivergenceFilter =
  | 'ALL'
  | 'DIVERGENT'
  | 'GLOSA'
  | 'QTY'
  | 'PRICE'
  | 'ORPHAN'
  | 'OK';

export type ItemTableFilter = 'ALL' | 'DIVERGENT' | 'OK';

function isAuditItemDivergent(item: AuditItemEntityDto): boolean {
  return (
    item.discrepancyFlags.some((f) => f !== 'None') ||
    Math.abs(item.unitPriceDifference) > 0.03
  );
}

function getBlockDivergentItemsCount(blk: FiscalLineageBlock): number {
  return blk.auditDocument.items.filter(isAuditItemDivergent).length;
}

function hasBlockFinancialGlosa(blk: FiscalLineageBlock): boolean {
  if (blk.auditDocument.unbackedReturnValueBrl > 0) return true;
  if (blk.auditDocument.latestDockCheckin?.physicalStatus === 'NO_PHYSICAL_ENTRY') {
    return true;
  }
  return blk.auditDocument.items.some((i) =>
    i.discrepancyFlags.some(
      (f) =>
        f === 'QuantityExceeded' ||
        f === 'UnitPriceDivergence' ||
        f === 'OrphanItem' ||
        f === 'BranchDifferent'
    )
  );
}

function hasBlockAnyDivergence(blk: FiscalLineageBlock): boolean {
  if (hasBlockFinancialGlosa(blk)) return true;
  if (getBlockDivergentItemsCount(blk) > 0) return true;
  if (blk.returnNfes.length > 0 && blk.auditDocument.integrityScore < 100) {
    return true;
  }
  const isMissingParent =
    blk.parentSaleNfe.id === '00000000-0000-0000-0000-000000000000';
  return isMissingParent && blk.returnNfes.length > 0;
}

export interface FiscalLineageViewProps {
  supplierFilterId?: string | null;
  onClearSupplierFilter?: () => void;
  initialOnlyDivergent?: boolean;
  onConsumeInitialOnlyDivergent?: () => void;
  onOpenRescueMapForBlock?: (block: FiscalLineageBlock, tempC: number) => void;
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
  initialOnlyDivergent = false,
  onConsumeInitialOnlyDivergent,
  onOpenRescueMapForBlock,
}) => {
  const [subView, setSubView] = useState<'LINEAGE_GRAPH' | 'TABLE_60'>(
    'LINEAGE_GRAPH'
  );
  const [blocks, setBlocks] = useState<FiscalLineageBlock[]>([]);
  const [selectedBlockId, setSelectedBlockId] = useState<string>('');
  const [drawerNode, setDrawerNode] = useState<SelectedNodeForDrawer | null>(
    null
  );
  const [inspectionDetail, setInspectionDetail] =
    useState<ReturnAuditInspectionResult | null>(null);
  const [loadingInspection, setLoadingInspection] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Canvas Drag & Drop + Pan & Zoom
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

  // Tabela de Integridade (R01-R12) com paginação real
  const [devolucoes, setDevolucoes] = useState<Devolucao[]>([]);
  const [resumoAuditoria, setResumoAuditoria] =
    useState<ResumoAuditoriaIntegridade | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showExtraFilters, setShowExtraFilters] = useState(false);

  const [sevFilter, setSevFilter] = useState<SeveridadeFiltroAuditoria>(() =>
    initialOnlyDivergent ? 'DIVERGENTE' : 'ALL'
  );
  const [blockFilterMode, setBlockFilterMode] =
    useState<BlockDivergenceFilter>(() =>
      initialOnlyDivergent ? 'DIVERGENT' : 'ALL'
    );
  const [itemTableFilter, setItemTableFilter] =
    useState<ItemTableFilter>('ALL');
  const [regraFilter, setRegraFilter] = useState<string>('ALL');
  const [clienteFilter, setClienteFilter] = useState<string>('ALL');
  const [valorMinFilter, setValorMinFilter] = useState<string>('');
  const [valorMaxFilter, setValorMaxFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState(0);

  // Modal de Ação Jurídica/Comercial 1-Clique e Modal de Check-in Físico de Doca
  const [legalActionPayload, setLegalActionPayload] =
    useState<LegalActionPayload | null>(null);
  const [dockCheckinOpen, setDockCheckinOpen] = useState(false);

  useEffect(() => {
    if (initialOnlyDivergent) {
      setBlockFilterMode('DIVERGENT');
      setSevFilter('DIVERGENTE');
      setItemTableFilter('DIVERGENT');
      setPage(1);
      onConsumeInitialOnlyDivergent?.();
    }
  }, [initialOnlyDivergent, onConsumeInitialOnlyDivergent]);

  const divergentBlocksCount = useMemo(
    () => blocks.filter(hasBlockAnyDivergence).length,
    [blocks]
  );

  const glosaBlocksCount = useMemo(
    () => blocks.filter(hasBlockFinancialGlosa).length,
    [blocks]
  );

  const filteredBlocks = useMemo(() => {
    const matches = blocks.filter((blk) => {
      switch (blockFilterMode) {
        case 'DIVERGENT':
          return hasBlockAnyDivergence(blk);
        case 'GLOSA':
          return hasBlockFinancialGlosa(blk);
        case 'QTY':
          return blk.auditDocument.items.some((i) =>
            i.discrepancyFlags.includes('QuantityExceeded')
          );
        case 'PRICE':
          return blk.auditDocument.items.some(
            (i) =>
              i.discrepancyFlags.includes('UnitPriceDivergence') ||
              Math.abs(i.unitPriceDifference) > 0.03
          );
        case 'ORPHAN':
          return (
            (blk.parentSaleNfe.id === '00000000-0000-0000-0000-000000000000' &&
              blk.returnNfes.length > 0) ||
            blk.auditDocument.items.some((i) =>
              i.discrepancyFlags.includes('OrphanItem')
            )
          );
        case 'OK':
          return blk.returnNfes.length > 0 && !hasBlockAnyDivergence(blk);
        default:
          return true;
      }
    });

    if (
      blockFilterMode === 'DIVERGENT' ||
      blockFilterMode === 'GLOSA' ||
      blockFilterMode === 'QTY' ||
      blockFilterMode === 'PRICE' ||
      blockFilterMode === 'ORPHAN'
    ) {
      return [...matches].sort(
        (a, b) =>
          b.auditDocument.unbackedReturnValueBrl -
            a.auditDocument.unbackedReturnValueBrl ||
          getBlockDivergentItemsCount(b) - getBlockDivergentItemsCount(a) ||
          a.auditDocument.integrityScore - b.auditDocument.integrityScore
      );
    }

    return matches;
  }, [blocks, blockFilterMode]);

  useEffect(() => {
    if (filteredBlocks.length === 0) return;
    if (!filteredBlocks.some((b) => b.idGuidBlockAudit === selectedBlockId)) {
      setSelectedBlockId(filteredBlocks[0].idGuidBlockAudit);
    }
  }, [filteredBlocks, selectedBlockId]);

  const activeBlock = useMemo(
    () =>
      filteredBlocks.find((b) => b.idGuidBlockAudit === selectedBlockId) ??
      filteredBlocks[0] ??
      null,
    [filteredBlocks, selectedBlockId]
  );

  const activeBlockIndex = useMemo(() => {
    if (!activeBlock) return -1;
    return filteredBlocks.findIndex(
      (b) => b.idGuidBlockAudit === activeBlock.idGuidBlockAudit
    );
  }, [filteredBlocks, activeBlock]);

  const applyQuickDivergenceMode = (mode: 'ALL' | 'DIVERGENT' | 'GLOSA') => {
    if (mode === 'ALL') {
      setBlockFilterMode('ALL');
      setSevFilter('ALL');
      setItemTableFilter('ALL');
    } else if (mode === 'GLOSA') {
      setBlockFilterMode('GLOSA');
      setSevFilter('SEM_LASTRO');
      setItemTableFilter('DIVERGENT');
    } else {
      setBlockFilterMode('DIVERGENT');
      setSevFilter('DIVERGENTE');
      setItemTableFilter('DIVERGENT');
    }
    setPage(1);
  };

  const buildDefaultPositions = (
    blk: FiscalLineageBlock
  ): Record<string, NodePosition> => {
    const map: Record<string, NodePosition> = {};
    map[blk.parentSaleNfe.id] = { x: 32, y: 155, width: 225, height: 155 };
    blk.returnNfes.forEach((ret, index) => {
      map[ret.id] = {
        x: index === 1 ? 375 : 340,
        y: 35 + index * 165,
        width: 235,
        height: 145,
      };
    });
    blk.freightCtes.forEach((cte, index) => {
      map[cte.id] = {
        x: 240 + index * 245,
        y: 365,
        width: 225,
        height: 135,
      };
    });
    map[blk.auditDocument.id] = { x: 665, y: 155, width: 235, height: 165 };
    return map;
  };

  useEffect(() => {
    if (!activeBlock) return;
    setNodePositions(buildDefaultPositions(activeBlock));
    setCanvasPan({ x: 0, y: 0 });
    setCanvasZoom(1);
  }, [
    activeBlock?.idGuidBlockAudit,
    activeBlock?.parentSaleNfe.id,
    activeBlock?.returnNfes.length,
    activeBlock?.freightCtes.length,
    activeBlock?.auditDocument.id,
  ]);

  const effectiveNodePositions = useMemo(() => {
    if (!activeBlock) return nodePositions;
    return {
      ...buildDefaultPositions(activeBlock),
      ...nodePositions,
    };
  }, [activeBlock, nodePositions]);

  const handleResetLayout = () => {
    if (!activeBlock) return;
    setNodePositions(buildDefaultPositions(activeBlock));
    setCanvasPan({ x: 0, y: 0 });
    setCanvasZoom(1);
  };

  const handleNodePointerDown = (
    nodeId: string,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.stopPropagation();
    const pos = effectiveNodePositions[nodeId];
    if (!pos) return;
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
      const basePos = effectiveNodePositions[draggingNodeId];
      if (!basePos) return;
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
        [draggingNodeId]: { ...basePos, x: newX, y: newY },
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

  const parentTotalValue = useMemo(() => {
    if (!activeBlock) return 0;
    const fromNfeItens = activeBlock.parentSaleNfe.itens.reduce(
      (acc, i) => acc + i.vProd,
      0
    );
    if (fromNfeItens > 0) return fromNfeItens;
    return activeBlock.auditDocument.items.reduce(
      (acc, i) => acc + i.soldTotalValue,
      0
    );
  }, [activeBlock]);

  const parentTotalWeightKg = useMemo(() => {
    if (!activeBlock) return 0;
    const fromVol = activeBlock.parentSaleNfe.volumes.reduce(
      (acc, v) => acc + (v.pesoL || 0),
      0
    );
    if (fromVol > 0) return fromVol;
    const fromNfeItens = activeBlock.parentSaleNfe.itens.reduce(
      (acc, i) => acc + i.qCom,
      0
    );
    if (fromNfeItens > 0) return fromNfeItens;
    return activeBlock.auditDocument.items.reduce(
      (acc, i) => acc + i.soldWeightKg,
      0
    );
  }, [activeBlock]);

  const carregarDadosAuditoria = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const [matrix, apiBlocks] = await Promise.all([
        listarMatrizDevolucoes({
          severidade: sevFilter,
          regra: regraFilter,
          clienteCod: clienteFilter,
          valorMin: valorMinFilter ? Number(valorMinFilter) : undefined,
          valorMax: valorMaxFilter ? Number(valorMaxFilter) : undefined,
          busca: searchQuery,
          page,
          pageSize: 20,
        }),
        listarLineageBlocks(),
      ]);

      setDevolucoes(matrix.items);
      setResumoAuditoria(matrix.resumo);
      setTotalCount(matrix.totalCount);
      setTotalPages(matrix.totalPages);
      setBlocks(apiBlocks);

      if (apiBlocks.length > 0) {
        setSelectedBlockId((prev) =>
          apiBlocks.some((b) => b.idGuidBlockAudit === prev)
            ? prev
            : apiBlocks[0].idGuidBlockAudit
        );
      } else {
        setSelectedBlockId('');
      }
    } catch (err) {
      setLoadError(formatApiErrorMessage(err));
      setDevolucoes([]);
      setBlocks([]);
      setResumoAuditoria(null);
    } finally {
      setLoadingData(false);
    }
  }, [
    sevFilter,
    regraFilter,
    clienteFilter,
    valorMinFilter,
    valorMaxFilter,
    searchQuery,
    page,
  ]);

  useEffect(() => {
    if (supplierFilterId) {
      const mappedCod =
        SUPPLIER_ID_TO_CLIENT_COD[supplierFilterId] ??
        (supplierFilterId.startsWith('api-sup-')
          ? (() => {
              const rawKey = supplierFilterId.replace('api-sup-', '');
              const digits = rawKey.replace(/\D/g, '');
              return digits.length >= 5 ? `CLI-${digits.slice(0, 5)}` : rawKey;
            })()
          : null);
      if (mappedCod) {
        setClienteFilter(mappedCod);
        setPage(1);
        setSubView('TABLE_60');
      }
    }
  }, [supplierFilterId]);

  useEffect(() => {
    void carregarDadosAuditoria();
  }, [carregarDadosAuditoria, reloadNonce]);

  useEffect(() => {
    const handler = () => setReloadNonce((n) => n + 1);
    carbonEventBus.addEventListener('DEMO_DEVOLUCAO_SUSPEITA', handler);
    carbonEventBus.addEventListener('PARAMETROS_ATUALIZADOS', handler);
    carbonEventBus.addEventListener('DATA_SOURCE_CHANGED', handler);
    carbonEventBus.addEventListener('DATA_MUTATED', handler);
    return () => {
      carbonEventBus.removeEventListener('DEMO_DEVOLUCAO_SUSPEITA', handler);
      carbonEventBus.removeEventListener('PARAMETROS_ATUALIZADOS', handler);
      carbonEventBus.removeEventListener('DATA_SOURCE_CHANGED', handler);
      carbonEventBus.removeEventListener('DATA_MUTATED', handler);
    };
  }, []);

  // Carrega inspeção detalhada (GET /api/v1/audits/returns/{id}) ao clicar em uma devolução
  useEffect(() => {
    if (!drawerNode || drawerNode.kind !== 'DEVOLUCAO_R12') {
      setInspectionDetail(null);
      setLoadingInspection(false);
      return;
    }

    let cancelled = false;
    setLoadingInspection(true);
    setInspectionDetail(null);

    void inspecionarDevolucaoPorId(drawerNode.data.id)
      .then((res) => {
        if (!cancelled) setInspectionDetail(res);
      })
      .catch(() => {
        if (!cancelled) setInspectionDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingInspection(false);
      });

    return () => {
      cancelled = true;
    };
  }, [drawerNode]);

  const availableClients = useMemo(() => {
    const map = new Map<string, string>();
    if (getApiSourceMode() === 'MOCK') {
      map.set('CLI-00104', 'CLI-00104 (Campinas)');
      map.set('CLI-00219', 'CLI-00219 (Ribeirão Preto)');
      map.set('CLI-00385', 'CLI-00385 (Santos)');
      map.set('CLI-00412', 'CLI-00412 (S. J. Campos)');
      map.set('CLI-00509', 'CLI-00509 (Pouso Alegre - MG)');
    }
    for (const d of devolucoes) {
      if (d.clienteCod && !map.has(d.clienteCod)) {
        map.set(d.clienteCod, `${d.clienteCod} (${d.clienteNome.slice(0, 22)})`);
      }
    }
    return Array.from(map.entries());
  }, [devolucoes]);

  const handleCopyKey = (key: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    void navigator.clipboard.writeText(key);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleChangeDisposalDestination = async (
    itemId: string,
    newDest: DisposalDestination
  ) => {
    setUpdatingItemId(itemId);
    setActionMessage(null);
    try {
      const updatedBlock = await atualizarDestinoAuditItem(itemId, newDest);
      if (updatedBlock) {
        setBlocks((prev) =>
          prev.map((b) =>
            b.idGuidBlockAudit === updatedBlock.idGuidBlockAudit
              ? updatedBlock
              : b
          )
        );
        setActionMessage({
          type: 'success',
          text: 'Destino atualizado e emissões recalculadas.',
        });
        setTimeout(() => setActionMessage(null), 3000);
      }
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: formatApiErrorMessage(err),
      });
    } finally {
      setUpdatingItemId(null);
    }
  };

  const abrirModalContestacaoBloco = (blk: FiscalLineageBlock) => {
    const checkin = blk.auditDocument.latestDockCheckin;
    const isNoEntry = checkin?.physicalStatus === 'NO_PHYSICAL_ENTRY';
    const itensComDivergencia = isNoEntry
      ? blk.auditDocument.items
      : blk.auditDocument.items.filter(
          (i) =>
            i.discrepancyFlags.some((f) => f !== 'None') ||
            i.unitPriceDifference > 0.01
        );

    const cumulativeBySaleItem = new Map<string, number>();
    for (const it of blk.auditDocument.items) {
      if (it.originalSaleItemId) {
        cumulativeBySaleItem.set(
          it.originalSaleItemId,
          (cumulativeBySaleItem.get(it.originalSaleItemId) ?? 0) +
            it.returnedWeightKg
        );
      }
    }

    const glosaBrl =
      blk.auditDocument.unbackedReturnValueBrl > 0
        ? blk.auditDocument.unbackedReturnValueBrl
        : blk.auditDocument.totalFinancialLossBrl;

    const body =
      `NOTIFICAÇÃO FORMAL DE GLOSA / CONTESTAÇÃO COMERCIAL (finNFe = 4)\n` +
      `====================================================================\n` +
      `Fornecedor / CD: ${blk.parentSaleNfe.emit.xNome} (CNPJ ${blk.parentSaleNfe.emit.cnpjCpf})\n` +
      `Rede Varejista Emitente: ${blk.parentSaleNfe.dest.xNome} (CNPJ ${blk.parentSaleNfe.dest.cnpjCpf})\n` +
      `NF-e de Venda Original (finNFe=1): Nº ${blk.parentSaleNfe.nNF} | Chave: ${blk.parentSaleNfe.accessKey}\n` +
      `Validação Estrutural e Protocolar: cStat = 100 | Cruzamento UF/AAMM/CNPJ/nNF verificado.\n\n` +
      (checkin
        ? `LAUDO FÍSICO DE PORTARIA / DOCA:\n` +
          `   • Status constatado: ${checkin.physicalStatus} (${checkin.inspectorName})\n` +
          `   • Pesagem de balança: ${checkin.scaleWeightKg} kg | Temperatura aferida: ${checkin.measuredTempC}°C\n\n`
        : '') +
      `1. MEMÓRIA DE CÁLCULO DA GLOSA COMERCIAL (${formatCurrency(glosaBrl)}):\n` +
      itensComDivergencia
        .map((it, idx) => {
          const localCumKg = it.originalSaleItemId
            ? cumulativeBySaleItem.get(it.originalSaleItemId) ??
              it.returnedWeightKg
            : it.returnedWeightKg;
          const cumKg = Math.max(
            localCumKg,
            it.cumulativeReturnedWeightKg ?? 0
          );
          const cumPct =
            it.soldWeightKg > 0
              ? ((cumKg / it.soldWeightKg) * 100).toFixed(1)
              : '100.0';
          const sibsText =
            (it.siblingReturnNfeNumbers?.length ?? 0) > 1
              ? ` (NFs: ${it.siblingReturnNfeNumbers!.map((n) => `#${n}`).join(', ')})`
              : '';
          return (
            `   ${idx + 1}) NF-e Devolução Nº ${it.returnNfeNumber} (Chave ${it.returnNfeAccessKey})\n` +
            `      • Produto: ${it.productDescription} (NCM ${it.ncm} | CFOP ${it.cfop})\n` +
            `      • Físico: Vendido ${it.soldQuantity} ${it.soldUnit} (${it.soldWeightKg} kg) | Nesta NF: ${it.returnedQuantity} ${it.returnedUnit} (${it.returnedWeightKg} kg) | Acumulado: ${cumKg} kg (${cumPct}%)${sibsText}\n` +
            `      • Preço Unitário Líquido: Venda ${formatCurrency(it.soldUnitPrice)}/${it.soldUnit === it.returnedUnit ? it.returnedUnit : 'KG'} × Devolução ${formatCurrency(it.returnedUnitPrice)}/${it.soldUnit === it.returnedUnit ? it.returnedUnit : 'KG'}`
          );
        })
        .join('\n\n') +
      `\n\n2. SOLICITAÇÃO COMERCIAL:\n` +
      `   Solicitamos carta de correção / estorno financeiro ou abatimento de ${formatCurrency(glosaBrl)} nos títulos vincendos, preservando o relacionamento comercial e o acordo vigente.`;

    setLegalActionPayload({
      kind: 'CONTESTACAO',
      title: `Minuta de Glosa Comercial — NF Saída Nº ${blk.parentSaleNfe.nNF}`,
      subtitle:
        'Gerada com cruzamento cumulativo de itens (R04), valor unitário líquido pós-desconto (R06) e check-in físico de doca (R12).',
      badgeText: isNoEntry
        ? 'Glosa por Falta de Entrada Física (R12)'
        : 'Contestação Fiscal & Comercial',
      financialHighlightLabel: 'Valor Contestável / Glosa',
      financialHighlightValue: formatCurrency(glosaBrl),
      climateHighlightLabel: 'Escopo Operacional Auditado',
      climateHighlightValue: `${formatNumber(blk.auditDocument.totalCo2eKg, 1)} kg CO2e`,
      documentBody: body,
      whatsappMessage: `Olá, equipe Fiscal/Comercial (${blk.parentSaleNfe.dest.xNome})! Identificamos divergência técnica na devolução vinculada à *NF de Venda Nº ${blk.parentSaleNfe.nNF}*, gerando glosa apurada de *${formatCurrency(glosaBrl)}* (${isNoEntry ? 'ausência de entrada física registrada na portaria' : 'excesso cumulativo / divergência sobre o preço líquido faturado'}). Segue memória de cálculo para conciliação.`,
      fileNamePrefix: `Minuta_Glosa_NF_${blk.parentSaleNfe.nNF}`,
    });
  };

  const abrirModalContestacaoDevolucao = (
    dev: Devolucao,
    inspection?: ReturnAuditInspectionResult | null
  ) => {
    const chaveDev = inspection?.chaveDevolucaoCompleta || dev.chaveDevolucao;
    const refKey = inspection?.refNFeCompleta || dev.refNFe;
    const body =
      `NOTIFICAÇÃO FORMAL DE CONTESTAÇÃO DE DEVOLUÇÃO (finNFe = 4)\n` +
      `====================================================================\n` +
      `NF-e Contestada: Nº ${dev.numeroNfe} | Chave: ${chaveDev}\n` +
      `Chave Referenciada (<refNFe>): ${refKey}\n` +
      `Cliente Emitente: ${dev.clienteNome} (${dev.clienteCod} • CNPJ ${dev.clienteCnpj})\n` +
      `Valor da Nota: ${formatCurrency(dev.valor)} | Score Estrutural: ${dev.score}/100\n\n` +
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
      `\n\nNota Cautelar: Sujeito às franquias e SLAs previstos no acordo comercial entre as partes.`;

    setLegalActionPayload({
      kind: 'CONTESTACAO',
      title: `Notificação de Contestação — NF-e Devolução Nº ${dev.numeroNfe}`,
      subtitle:
        'Validação estrutural e protocolar (Módulo 11 + campos internos XML + cStat 100).',
      badgeText: `Score ${dev.score}/100 • ${dev.falhas.length} inconsistência(s)`,
      financialHighlightLabel: 'Valor em Auditoria',
      financialHighlightValue: formatCurrency(dev.valor),
      climateHighlightLabel: 'Massa Física Auditada',
      climateHighlightValue: `${formatInteger(dev.qtdDevolvidaKg)} kg`,
      documentBody: body,
      whatsappMessage: `Olá, equipe Fiscal (${dev.clienteNome})! A NF-e de Devolução *Nº ${dev.numeroNfe}* (${formatCurrency(dev.valor)}) apresentou *${dev.falhas.length} inconsistência(s)* na conferência automática contra a venda original (${dev.falhas[0]?.regra ?? 'divergência documental'}). Podemos alinhar o ajuste/estorno?`,
      fileNamePrefix: `Contestacao_Dev_${dev.numeroNfe}`,
    });
  };

  const edges = useMemo(() => {
    if (!activeBlock) return [];
    const parentPos = effectiveNodePositions[activeBlock.parentSaleNfe.id];
    if (!parentPos) return [];

    const list: { id: string; x1: number; y1: number; x2: number; y2: number }[] =
      [];

    activeBlock.returnNfes.forEach((ret) => {
      const targetPos = effectiveNodePositions[ret.id];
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

      const auditPos = effectiveNodePositions[activeBlock.auditDocument.id];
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

    activeBlock.freightCtes.forEach((cte) => {
      const targetPos = effectiveNodePositions[cte.id];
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
  }, [effectiveNodePositions, activeBlock]);

  // Enriquecimento defensivo: se /audits/returns vier com item/valor zerado (ex.: NFe sem itens carregados),
  // preenche a partir dos audit_items já carregados dos blocos de linhagem.
  const enrichedDevolucoes = useMemo(() => {
    if (blocks.length === 0) return devolucoes;
    return devolucoes.map((dev) => {
      const numInt = Number(dev.numeroNfe.replace(/\D/g, ''));
      const matchingItem = blocks
        .flatMap((b) => b.auditDocument.items)
        .find((ai) => ai.returnNfeNumber > 0 && ai.returnNfeNumber === numInt);
      if (!matchingItem) return dev;
      return {
        ...dev,
        ncm: dev.ncm === '00000000' || !dev.ncm ? matchingItem.ncm : dev.ncm,
        cfop: !dev.cfop ? matchingItem.cfop || '5202' : dev.cfop,
        itemNome:
          dev.itemNome === 'Item Devolvido' || !dev.itemNome
            ? matchingItem.productDescription
            : dev.itemNome,
        qtdDevolvidaKg:
          dev.qtdDevolvidaKg > 0
            ? dev.qtdDevolvidaKg
            : matchingItem.returnedWeightKg,
        qtdVendidaOriginalKg:
          dev.qtdVendidaOriginalKg > 0
            ? dev.qtdVendidaOriginalKg
            : matchingItem.soldWeightKg,
        valor: dev.valor > 0 ? dev.valor : matchingItem.returnedTotalValue,
      };
    });
  }, [devolucoes, blocks]);

  const effectiveSemLastroBrl = useMemo(() => {
    const fromResumo = resumoAuditoria?.valorDevolvidoSemLastroBrl ?? 0;
    if (fromResumo > 0) return fromResumo;
    return blocks.reduce(
      (acc, b) => acc + b.auditDocument.unbackedReturnValueBrl,
      0
    );
  }, [resumoAuditoria, blocks]);

  const blockAutocompleteOptions = useMemo<AutocompleteOption[]>(() => {
    return filteredBlocks.map((b) => {
      const isPlaceholderParent =
        b.parentSaleNfe.id === '00000000-0000-0000-0000-000000000000';
      const isCteOnlyBlock =
        isPlaceholderParent &&
        b.returnNfes.length === 0 &&
        b.freightCtes.length > 0;
      const parentVal = b.parentSaleNfe.itens.reduce((s, it) => s + it.vProd, 0);
      const returnVal = b.returnNfes.reduce(
        (s, r) => s + r.itens.reduce((a, it) => a + it.vProd, 0),
        0
      );
      const divItemsCount = getBlockDivergentItemsCount(b);
      const hasGlosa = hasBlockFinancialGlosa(b);
      const hasAnyDiv = hasBlockAnyDivergence(b);

      const label = isCteOnlyBlock
        ? `CT-e #${b.freightCtes[0].nCT}`
        : isPlaceholderParent
        ? `Dev #${b.returnNfes[0]?.nNF ?? b.parentSaleNfe.nNF}`
        : `NF Saída #${b.parentSaleNfe.nNF}`;

      const returnNumbers =
        b.returnNfes.length > 0
          ? `Dev ${b.returnNfes.map((r) => `#${r.nNF}`).join(', ')} • `
          : '';

      const subtitle = isCteOnlyBlock
        ? `${b.freightCtes[0].xMunIni} → ${b.freightCtes[0].xMunFim} • Sem NF-e de saída`
        : isPlaceholderParent
        ? `${b.returnNfes[0]?.emit.xNome || b.auditDocument.destinationMunName} • Sem NF-e de saída`
        : `${returnNumbers}${b.auditDocument.destinationMunName} • ${b.parentSaleNfe.dest.xNome || b.parentSaleNfe.emit.xNome}`;

      const badgeText = isPlaceholderParent
        ? 'Saída ausente'
        : hasGlosa
        ? divItemsCount > 0
          ? `${divItemsCount} div. • Glosa`
          : 'Glosa'
        : hasAnyDiv
        ? `Alerta (${b.auditDocument.integrityScore} pts)`
        : b.returnNfes.length > 0
        ? 'Conciliado'
        : 'Sem dev.';

      const badgeVariant: AutocompleteOption['badgeVariant'] = hasGlosa
        ? 'crimson'
        : isPlaceholderParent || hasAnyDiv
        ? 'amber'
        : b.returnNfes.length > 0
        ? 'emerald'
        : 'slate';

      const searchText = [
        b.parentSaleNfe.nNF,
        b.parentSaleNfe.accessKey,
        b.parentSaleNfe.emit.xNome,
        b.parentSaleNfe.dest.xNome,
        b.parentSaleNfe.dest.xMun,
        b.auditDocument.destinationMunName,
        ...b.returnNfes.flatMap((r) => [r.nNF, r.accessKey, r.emit.xNome]),
        ...b.freightCtes.flatMap((c) => [c.nCT, c.accessKey, c.xMunIni, c.xMunFim]),
        ...b.auditDocument.items.map((i) => i.productDescription),
      ]
        .filter(Boolean)
        .join(' ');

      return {
        id: b.idGuidBlockAudit,
        label,
        subtitle,
        badgeText,
        badgeVariant,
        metaRight:
          b.auditDocument.unbackedReturnValueBrl > 0
            ? formatCurrency(b.auditDocument.unbackedReturnValueBrl)
            : returnVal > 0
            ? formatCurrency(returnVal)
            : parentVal > 0
            ? formatCurrency(parentVal)
            : undefined,
        searchText,
      };
    });
  }, [filteredBlocks]);

  const tableAutocompleteOptions = useMemo<AutocompleteOption[]>(() => {
    const map = new Map<string, AutocompleteOption>();
    for (const dev of enrichedDevolucoes) {
      map.set(`dev-${dev.id}`, {
        id: `dev-${dev.id}`,
        label: `Dev Nº ${dev.numeroNfe} • ${dev.clienteNome}`,
        subtitle: `${dev.itemNome} • ${dev.cidadeUf}`,
        badgeText:
          dev.status === 'OK'
            ? 'OK'
            : dev.status === 'SUSPEITA'
            ? 'Suspeita'
            : 'Crítica',
        badgeVariant:
          dev.status === 'OK'
            ? 'emerald'
            : dev.status === 'SUSPEITA'
            ? 'amber'
            : 'crimson',
        metaRight: dev.valor > 0 ? formatCurrency(dev.valor) : undefined,
        searchText: `${dev.numeroNfe} ${dev.chaveDevolucao} ${dev.refNFe} ${dev.clienteNome} ${dev.clienteCod} ${dev.itemNome} ${dev.ncm}`,
        filterValue: dev.numeroNfe,
      });
    }
    return Array.from(map.values());
  }, [enrichedDevolucoes]);

  return (
    <div className="space-y-6">
      {/* Estado de erro da API */}
      {loadError && (
        <StatePanel
          variant="error"
          compact
          title="Falha ao carregar auditoria da API"
          description={loadError}
          action={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void carregarDadosAuditoria()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tentar novamente
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setApiSourceMode('MOCK')}
              >
                Usar Mock
              </Button>
            </>
          }
        />
      )}

      {actionMessage && (
        <StatePanel
          variant={actionMessage.type}
          compact
          title={actionMessage.text}
        />
      )}

      {/* 4 KPIs de Integridade */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card
          role="button"
          tabIndex={0}
          onClick={() =>
            applyQuickDivergenceMode(
              blockFilterMode === 'ALL' && sevFilter === 'ALL'
                ? 'DIVERGENT'
                : 'ALL'
            )
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              applyQuickDivergenceMode(
                blockFilterMode === 'ALL' && sevFilter === 'ALL'
                  ? 'DIVERGENT'
                  : 'ALL'
              );
            }
          }}
          className={`p-4 cursor-pointer transition-all ${
            blockFilterMode !== 'ALL' || sevFilter !== 'ALL'
              ? 'ring-2 ring-crimson-600 dark:ring-red-500 bg-crimson-50/40 dark:bg-red-950/30 border-crimson-300 dark:border-red-800'
              : 'hover:border-crimson-300 dark:hover:border-red-800/70'
          }`}
          title="Clique para filtrar imediatamente apenas as notas com divergência"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-crimson-800 dark:text-red-300">
              Valor com Divergência
            </span>
            <ShieldAlert className="h-4 w-4 text-crimson-600 dark:text-red-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-crimson-700 dark:text-red-400">
            {formatCurrency(effectiveSemLastroBrl)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
            <span>
              {resumoAuditoria?.devolucoesSemLastroCount ?? glosaBlocksCount}{' '}
              nota(s) c/ glosa
            </span>
            <span className="font-semibold text-crimson-700 dark:text-red-400 underline">
              {blockFilterMode !== 'ALL' || sevFilter !== 'ALL'
                ? 'Ver todas'
                : 'Filtrar agora →'}
            </span>
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Devoluções Conferidas</span>
            <FileText className="h-4 w-4 text-slate-600 dark:text-slate-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
            {resumoAuditoria?.totalAuditadas ?? 0}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Cruzadas pela chave da nota
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>% com Alerta</span>
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
            {formatNumber(resumoAuditoria?.percentualComSuspeita ?? 0, 1)}%
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Sujeito a acordo comercial
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Confiabilidade Média</span>
            <Scale className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
              {resumoAuditoria?.scoreMedio ?? 100}
            </span>
            <span className="text-xs text-slate-400 font-mono">/ 100</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Quanto maior, menos erros na nota
          </p>
        </Card>
      </div>

      {/* Alternador de Visão + Ataque Rápido às Divergências */}
      <Card className="p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('LINEAGE_GRAPH')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                subView === 'LINEAGE_GRAPH'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              <GitFork className="h-3.5 w-3.5" />
              Quadro Interativo ({filteredBlocks.length}/{blocks.length})
            </button>

            <button
              type="button"
              onClick={() => setSubView('TABLE_60')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                subView === 'TABLE_60'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
            >
              <FileWarning className="h-3.5 w-3.5" />
              Tabela de Integridade ({totalCount})
            </button>

            <span className="hidden sm:inline-block h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

            {/* Pílulas de 1 clique para atacar diretamente os problemas */}
            <div className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => applyQuickDivergenceMode('ALL')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  blockFilterMode === 'ALL' && sevFilter === 'ALL'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Todas ({blocks.length})
              </button>
              <button
                type="button"
                onClick={() => applyQuickDivergenceMode('DIVERGENT')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  blockFilterMode === 'DIVERGENT' || sevFilter === 'DIVERGENTE'
                    ? 'bg-crimson-600 text-white shadow-sm'
                    : 'text-crimson-700 dark:text-red-400 hover:bg-crimson-50 dark:hover:bg-red-950/40'
                }`}
              >
                <AlertTriangle className="h-3 w-3" />
                Só Divergentes ({divergentBlocksCount})
              </button>
              <button
                type="button"
                onClick={() => applyQuickDivergenceMode('GLOSA')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  blockFilterMode === 'GLOSA' || sevFilter === 'SEM_LASTRO'
                    ? 'bg-crimson-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-crimson-700 dark:hover:text-red-300'
                }`}
                title="Apenas notas com valor contestável / cobrança indevida (R04, R06, R12 ou Item Órfão)"
              >
                <ShieldAlert className="h-3 w-3" />
                Glosa R$ ({glosaBlocksCount})
              </button>
            </div>
          </div>

          {subView === 'LINEAGE_GRAPH' && blocks.length > 0 && (
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto">
              <select
                value={blockFilterMode}
                onChange={(e) => {
                  const next = e.target.value as BlockDivergenceFilter;
                  setBlockFilterMode(next);
                  setItemTableFilter(
                    next === 'ALL' || next === 'OK' ? 'ALL' : 'DIVERGENT'
                  );
                }}
                aria-label="Filtrar blocos por tipo de divergência"
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="ALL">Filtro: Todos os blocos ({blocks.length})</option>
                <option value="DIVERGENT">
                  Com qualquer divergência ({divergentBlocksCount})
                </option>
                <option value="GLOSA">
                  Com Glosa Financeira ({glosaBlocksCount})
                </option>
                <option value="QTY">Qtd / Acumulado &gt; Vendido (R04)</option>
                <option value="PRICE">Preço Divergente (R06)</option>
                <option value="ORPHAN">Item Órfão / Saída Ausente</option>
                <option value="OK">Somente 100% Conciliados</option>
              </select>

              <NoteAutocomplete
                options={blockAutocompleteOptions}
                selectedId={selectedBlockId}
                onSelect={(opt) => setSelectedBlockId(opt.id)}
                placeholder="Nº NF-e, chave, cliente ou produto..."
                ariaLabel="Buscar e selecionar bloco fiscal"
                className="flex-1 min-w-[230px] md:min-w-[290px]"
              />

              {filteredBlocks.length > 1 && (
                <div
                  className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 shrink-0"
                  title="Navegar rapidamente entre as notas filtradas"
                >
                  <button
                    type="button"
                    disabled={activeBlockIndex <= 0}
                    onClick={() => {
                      if (activeBlockIndex > 0) {
                        setSelectedBlockId(
                          filteredBlocks[activeBlockIndex - 1].idGuidBlockAudit
                        );
                      }
                    }}
                    aria-label="Nota anterior"
                    className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-[11px] px-2 text-slate-600 dark:text-slate-300">
                    {activeBlockIndex + 1}/{filteredBlocks.length}
                  </span>
                  <button
                    type="button"
                    disabled={
                      activeBlockIndex < 0 ||
                      activeBlockIndex >= filteredBlocks.length - 1
                    }
                    onClick={() => {
                      if (activeBlockIndex < filteredBlocks.length - 1) {
                        setSelectedBlockId(
                          filteredBlocks[activeBlockIndex + 1].idGuidBlockAudit
                        );
                      }
                    }}
                    aria-label="Próxima nota"
                    className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* MODO 1: QUADRO INTERATIVO */}
      {subView === 'LINEAGE_GRAPH' && (
        <div className="space-y-5">
          {loadingData ? (
            <StatePanel
              variant="loading"
              title="Carregando cadeia documental..."
              description="Consultando /api/v1/audits/lineage-blocks."
            />
          ) : blocks.length > 0 && !activeBlock ? (
            <StatePanel
              variant="empty"
              title="Nenhuma nota encontrada para este filtro de divergência"
              description="Não há blocos que se encaixem no filtro selecionado no momento."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => applyQuickDivergenceMode('ALL')}
                >
                  Mostrar todas as notas ({blocks.length})
                </Button>
              }
            />
          ) : !activeBlock ? (
            <StatePanel
              variant="empty"
              title="Nenhum bloco de auditoria disponível"
              description={
                getApiSourceMode() === 'API'
                  ? 'O banco de dados ainda não possui auditorias ativas. Importe um arquivo .ZIP na aba Importar XML ou alterne para o modo Mock.'
                  : 'Nenhum bloco encontrado.'
              }
              action={
                getApiSourceMode() === 'API' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setApiSourceMode('MOCK')}
                  >
                    Visualizar Dados Mockados
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden">
              {/* Barra de Ferramentas */}
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <Move className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
                  <span>
                    Arraste os cards ou o fundo • Clique em{' '}
                    <Eye className="inline h-3 w-3 text-slate-700 dark:text-slate-200" />{' '}
                    para inspecionar o XML
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {activeBlock.auditDocument.latestDockCheckin && (
                    <Badge
                      variant={
                        activeBlock.auditDocument.latestDockCheckin
                          .physicalStatus === 'NO_PHYSICAL_ENTRY'
                          ? 'crimson'
                          : activeBlock.auditDocument.latestDockCheckin
                              .physicalStatus === 'RETAINED_AT_CLIENT'
                          ? 'amber'
                          : 'emerald'
                      }
                      className="text-[10px]"
                    >
                      Doca:{' '}
                      {activeBlock.auditDocument.latestDockCheckin
                        .physicalStatus === 'NO_PHYSICAL_ENTRY'
                        ? 'Sem Entrada Física'
                        : `${activeBlock.auditDocument.latestDockCheckin.measuredTempC}°C • ${activeBlock.auditDocument.latestDockCheckin.scaleWeightKg} kg`}
                    </Badge>
                  )}

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDockCheckinOpen(true)}
                    className="h-8 text-[11px]"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Check-in de Doca
                  </Button>

                  {activeBlock.auditDocument.unbackedReturnValueBrl > 0 && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => abrirModalContestacaoBloco(activeBlock)}
                      className="h-8 text-[11px] mr-1"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Minuta de Glosa (
                      {formatCurrency(
                        activeBlock.auditDocument.unbackedReturnValueBrl
                      )}
                      )
                    </Button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setCanvasZoom((z) =>
                        Math.max(0.65, Number((z - 0.1).toFixed(2)))
                      )
                    }
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                    title="Diminuir zoom"
                    aria-label="Diminuir zoom"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-[11px] px-1.5 text-slate-600 dark:text-slate-400">
                    {Math.round(canvasZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCanvasZoom((z) =>
                        Math.min(1.35, Number((z + 0.1).toFixed(2)))
                      )
                    }
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                    title="Aumentar zoom"
                    aria-label="Aumentar zoom"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetLayout}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 ml-1 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Resetar
                  </button>
                </div>
              </div>

              {/* Canvas Infinito */}
              <div
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerLeave={handleCanvasPointerUp}
                className={`relative w-full h-[540px] overflow-hidden select-none bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-300 ${
                  isPanningCanvas ? 'cursor-grabbing' : 'cursor-grab'
                }`}
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(148,163,184,0.35) 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              >
                <div
                  className="absolute inset-0 origin-top-left"
                  style={{
                    transform: `translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${canvasZoom})`,
                  }}
                >
                  <svg className="absolute inset-0 w-[2000px] h-[1200px] pointer-events-none overflow-visible">
                    <defs>
                      <marker
                        id="solid-arrow"
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6.5"
                        markerHeight="6.5"
                        orient="auto-start-reverse"
                      >
                        <path
                          d="M 0 1.5 L 8.5 5 L 0 8.5 z"
                          fill="currentColor"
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
                        stroke="currentColor"
                        strokeWidth="1.8"
                        markerEnd="url(#solid-arrow)"
                      />
                    ))}
                  </svg>

                  {/* 1. CARD PAI */}
                  {effectiveNodePositions[activeBlock.parentSaleNfe.id] && (() => {
                    const isPlaceholderParent =
                      activeBlock.parentSaleNfe.id ===
                      '00000000-0000-0000-0000-000000000000';
                    const isCteKey =
                      activeBlock.parentSaleNfe.accessKey.slice(20, 22) === '57';
                    const isSameAsReturn =
                      isPlaceholderParent &&
                      activeBlock.returnNfes.some(
                        (r) => r.nNF === activeBlock.parentSaleNfe.nNF
                      );
                    const hasParentMetrics =
                      !isPlaceholderParent ||
                      parentTotalValue > 0 ||
                      parentTotalWeightKg > 0;
                    const placeholderTitle =
                      isCteKey ||
                      (activeBlock.returnNfes.length === 0 &&
                        activeBlock.freightCtes.length > 0)
                        ? 'Sem NF-e de Saída'
                        : isSameAsReturn || activeBlock.parentSaleNfe.nNF === 0
                        ? 'Sem NF-e de Saída'
                        : `NF-e #${activeBlock.parentSaleNfe.nNF} ausente`;
                    const placeholderSubtitle =
                      activeBlock.returnNfes.length === 0 &&
                      activeBlock.freightCtes.length > 0
                        ? 'Apenas CT-e importado no banco'
                        : 'Apenas devolução importada no banco';
                    return (
                    <div
                      onPointerDown={(e) =>
                        handleNodePointerDown(activeBlock.parentSaleNfe.id, e)
                      }
                      style={{
                        left: effectiveNodePositions[activeBlock.parentSaleNfe.id].x,
                        top: effectiveNodePositions[activeBlock.parentSaleNfe.id].y,
                        width: effectiveNodePositions[activeBlock.parentSaleNfe.id].width,
                        height:
                          effectiveNodePositions[activeBlock.parentSaleNfe.id].height,
                      }}
                      className={`absolute rounded-2xl border-2 p-4 flex flex-col justify-between cursor-grab active:cursor-grabbing ${
                        isPlaceholderParent
                          ? 'border-dashed border-amber-400 dark:border-amber-600 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-slate-800 dark:border-slate-500 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[10px] font-mono uppercase tracking-wider font-semibold ${
                            isPlaceholderParent
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {isPlaceholderParent
                            ? 'NF-e de Saída Ausente'
                            : 'Nota Pai (Saída)'}
                        </span>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() =>
                            setDrawerNode({
                              kind: 'PARENT_NFE',
                              data: activeBlock.parentSaleNfe,
                              block: activeBlock,
                            })
                          }
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          title={
                            isPlaceholderParent
                              ? 'Ver detalhes da pendência'
                              : 'Inspecionar XML'
                          }
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {isPlaceholderParent
                            ? placeholderTitle
                            : `NFe 55 • #${activeBlock.parentSaleNfe.nNF}`}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {isPlaceholderParent
                            ? placeholderSubtitle
                            : `${
                                activeBlock.parentSaleNfe.dest.xMun ||
                                activeBlock.auditDocument.destinationMunName
                              }/${activeBlock.parentSaleNfe.dest.uf || 'SP'}`}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono">
                        {hasParentMetrics ? (
                          <>
                            <span className="text-slate-600 dark:text-slate-400">
                              {formatInteger(parentTotalWeightKg)} kg
                            </span>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {formatCurrency(parentTotalValue)}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-amber-700 dark:text-amber-400 text-[10px]">
                              XML não encontrado
                            </span>
                            <span className="font-bold text-slate-400">—</span>
                          </>
                        )}
                      </div>
                    </div>
                    );
                  })()}

                  {/* 2. CARDS FILHOS: DEVOLUÇÕES */}
                  {activeBlock.returnNfes.map((retNfe, rIdx) => {
                    const pos = effectiveNodePositions[retNfe.id];
                    if (!pos) return null;
                    const auditItem =
                      activeBlock.auditDocument.items.find(
                        (ai) => ai.returnNfeNumber === retNfe.nNF
                      ) ?? activeBlock.auditDocument.items[rIdx];
                    const mainFlag =
                      auditItem?.discrepancyFlags.find((f) => f !== 'None') ??
                      'None';
                    const item = retNfe.itens[0];
                    const itemSummary = item
                      ? `${item.cProd || item.xProd} (${item.qCom} ${item.uCom})`
                      : auditItem
                      ? `${auditItem.productDescription} (${auditItem.returnedQuantity} ${auditItem.returnedUnit})`
                      : retNfe.emit.xNome || 'Devolução vinculada';
                    const returnValue =
                      retNfe.itens.length > 0
                        ? retNfe.itens.reduce((s, it) => s + it.vProd, 0)
                        : auditItem?.returnedTotalValue ?? 0;
                    const badgeMeta =
                      DISCREPANCY_BADGE_MAP[mainFlag] ??
                      DISCREPANCY_BADGE_MAP.None;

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
                        className="absolute rounded-2xl border-2 border-slate-800 dark:border-slate-500 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-center justify-between">
                          <Badge
                            variant={badgeMeta.variant}
                            className="text-[10px]"
                          >
                            {badgeMeta.label}
                          </Badge>
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() =>
                              setDrawerNode({
                                kind: 'RETURN_NFE',
                                data: retNfe,
                                block: activeBlock,
                              })
                            }
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            title="Inspecionar XML da Devolução"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            NFe 55 Dev • #{retNfe.nNF}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {itemSummary}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono">
                          <span className="text-slate-400 text-[10px] truncate max-w-[100px]">
                            {retNfe.emit.xMun || 'finNFe=4'}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {formatCurrency(returnValue)}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {/* 3. CARDS CT-e 57 */}
                  {activeBlock.freightCtes.map((cte) => {
                    const pos = effectiveNodePositions[cte.id];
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
                        className="absolute rounded-2xl border-2 border-slate-800 dark:border-slate-500 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-slate-400 inline-flex items-center gap-1">
                            <Truck className="h-3 w-3 text-slate-700 dark:text-slate-300" />
                            Frete Retorno
                          </span>
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() =>
                              setDrawerNode({
                                kind: 'CTE_57',
                                data: cte,
                                block: activeBlock,
                              })
                            }
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            title="Inspecionar CT-e 57"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            CTe 57 • #{cte.nCT}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {cte.xMunIni} → {cte.xMunFim}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-mono">
                          <span className="text-slate-600 dark:text-slate-400">
                            {cte.qCargaKg} kg
                          </span>
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {formatCurrency(cte.vTPrest)}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {/* 4. CARD AUDITORIA CONSOLIDADA */}
                  {effectiveNodePositions[activeBlock.auditDocument.id] && (
                    <div
                      onPointerDown={(e) =>
                        handleNodePointerDown(activeBlock.auditDocument.id, e)
                      }
                      style={{
                        left: effectiveNodePositions[activeBlock.auditDocument.id].x,
                        top: effectiveNodePositions[activeBlock.auditDocument.id].y,
                        width:
                          effectiveNodePositions[activeBlock.auditDocument.id].width,
                        height:
                          effectiveNodePositions[activeBlock.auditDocument.id].height,
                      }}
                      className="absolute rounded-2xl border-2 border-slate-800 dark:border-emerald-700 bg-slate-900 text-white p-4 flex flex-col justify-between cursor-grab active:cursor-grabbing"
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
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={() =>
                              setDrawerNode({
                                kind: 'AUDIT_SUMMARY',
                                block: activeBlock,
                              })
                            }
                            className="p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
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
                        <span
                          className="text-slate-400 text-[10px] truncate max-w-[115px]"
                          title={`${activeBlock.auditDocument.transportScopeLabel ?? 'Escopo 3'} + ${activeBlock.auditDocument.disposalScopeLabel ?? 'Cat. 5'}`}
                        >
                          CO2e Operacional
                        </span>
                        <span className="font-bold text-emerald-400">
                          {formatNumber(
                            activeBlock.auditDocument.totalCo2eKg,
                            1
                          )}{' '}
                          kg CO2e
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Faixa de Rótulos GHG Protocol & Validação Estrutural (Zero Dupla Contagem) */}
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="sage" className="text-[10px]">
                    Validação Estrutural &amp; Protocolar (cStat 100)
                  </Badge>
                  <Badge variant="slate" className="text-[10px]">
                    Frete:{' '}
                    {activeBlock.auditDocument.transportScopeLabel ??
                      'Escopo 3 • Cat. 4'}
                  </Badge>
                  <Badge variant="slate" className="text-[10px]">
                    Fim de Vida:{' '}
                    {activeBlock.auditDocument.disposalScopeLabel ??
                      'Escopo 3 • Cat. 5'}
                  </Badge>
                </div>
                <span className="font-mono text-slate-500 dark:text-slate-400">
                  Cat. 1 Informativo (Não somado):{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {formatNumber(
                      activeBlock.auditDocument.totalEmbeddedFoodCo2eKg,
                      1
                    )}{' '}
                    kg CO2e
                  </strong>
                </span>
              </div>

              {/* Tabela de Conciliação de Itens */}
              {(() => {
                const allItems = activeBlock.auditDocument.items;
                const divItemsCount = allItems.filter(isAuditItemDivergent).length;
                const okItemsCount = allItems.length - divItemsCount;
                const displayedItems = allItems.filter((it) => {
                  if (itemTableFilter === 'DIVERGENT') {
                    return isAuditItemDivergent(it);
                  }
                  if (itemTableFilter === 'OK') {
                    return !isAuditItemDivergent(it);
                  }
                  return true;
                });

                return (
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Conciliação dos Itens ({displayedItems.length} de {allItems.length})
                  </div>

                  {allItems.length > 0 && (
                    <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 gap-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setItemTableFilter('ALL')}
                        className={`px-2.5 py-1 rounded font-medium cursor-pointer transition-colors ${
                          itemTableFilter === 'ALL'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        Todos ({allItems.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemTableFilter('DIVERGENT')}
                        className={`px-2.5 py-1 rounded font-semibold cursor-pointer transition-colors ${
                          itemTableFilter === 'DIVERGENT'
                            ? 'bg-crimson-600 text-white shadow-sm'
                            : 'text-crimson-700 dark:text-red-400 hover:bg-crimson-50 dark:hover:bg-red-950/40'
                        }`}
                      >
                        Só Divergentes ({divItemsCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemTableFilter('OK')}
                        className={`px-2.5 py-1 rounded font-medium cursor-pointer transition-colors ${
                          itemTableFilter === 'OK'
                            ? 'bg-emerald-700 text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400'
                        }`}
                      >
                        Conciliados ({okItemsCount})
                      </button>
                    </div>
                  )}
                </div>

                {allItems.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                    Nenhum item de auditoria vinculado a este bloco.
                  </p>
                ) : displayedItems.length === 0 ? (
                  <div className="py-5 text-center space-y-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Nenhum item deste bloco possui divergência ({allItems.length}{' '}
                      item(ns) 100% conciliado(s)).
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setItemTableFilter('ALL')}
                    >
                      Mostrar todos os itens ({allItems.length})
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-3">NF Dev / Produto</th>
                          <th className="py-2.5 px-3 text-right">
                            Vendido × Devolvido
                          </th>
                          <th className="py-2.5 px-3 text-right">
                            Preço Unit.
                          </th>
                          <th className="py-2.5 px-3">Diagnóstico</th>
                          <th className="py-2.5 px-3 text-right">CO2e (kg)</th>
                          <th className="py-2.5 px-3">Destino</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {displayedItems.map((item) => {
                          const isCumulativeOnlyExceed =
                            item.discrepancyFlags.includes('QuantityExceeded') &&
                            item.soldWeightKg > 0 &&
                            item.returnedWeightKg <= item.soldWeightKg * 1.005;
                          const siblingNfes = item.siblingReturnNfeNumbers ?? [];
                          const hasMultipleReturnsForSameItem =
                            siblingNfes.length > 1 ||
                            (item.cumulativeReturnedWeightKg != null &&
                              item.cumulativeReturnedWeightKg >
                                item.returnedWeightKg + 0.01);

                          return (
                          <tr
                            key={item.id}
                            onClick={() =>
                              setDrawerNode({
                                kind: 'AUDIT_ITEM',
                                data: item,
                                block: activeBlock,
                              })
                            }
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                          >
                            <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                              #{item.returnNfeNumber} • {item.productDescription}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                              <div>
                                {item.soldQuantity} {item.soldUnit} →{' '}
                                <strong className="text-slate-900 dark:text-slate-100">
                                  {item.returnedQuantity} {item.returnedUnit}
                                </strong>
                              </div>
                              {item.returnedUnit !== 'KG' && (
                                <span className="block text-[10px] text-slate-400">
                                  ~{formatNumber(item.returnedWeightKg, 1)} kg est.
                                </span>
                              )}
                              {hasMultipleReturnsForSameItem && (
                                <span
                                  className={`block text-[10px] font-semibold mt-0.5 ${
                                    item.discrepancyFlags.includes('QuantityExceeded')
                                      ? 'text-crimson-600 dark:text-red-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                  title={
                                    siblingNfes.length > 1
                                      ? `Soma cumulativa nas NFs de devolução: ${siblingNfes.map((n) => `#${n}`).join(', ')}`
                                      : undefined
                                  }
                                >
                                  Acumulado:{' '}
                                  {item.soldUnit === item.returnedUnit &&
                                  item.cumulativeReturnedQuantity != null
                                    ? `${item.cumulativeReturnedQuantity} ${item.returnedUnit}`
                                    : `${formatNumber(item.cumulativeReturnedWeightKg ?? item.returnedWeightKg, 1)} kg`}
                                  {siblingNfes.length > 1
                                    ? ` (${siblingNfes.length} NFs)`
                                    : ''}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                              {formatCurrency(item.soldUnitPrice)} →{' '}
                              <strong
                                className={
                                  Math.abs(item.unitPriceDifference) > 0.03 ||
                                  item.discrepancyFlags.includes(
                                    'UnitPriceDivergence'
                                  )
                                    ? 'text-crimson-600 dark:text-red-400'
                                    : 'text-slate-900 dark:text-slate-100'
                                }
                              >
                                {formatCurrency(item.returnedUnitPrice)}
                              </strong>
                              <span className="text-[10px] text-slate-400 ml-1">
                                /
                                {item.soldUnit &&
                                item.soldUnit === item.returnedUnit
                                  ? item.returnedUnit
                                  : 'KG'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                {(Array.isArray(item.discrepancyFlags)
                                  ? item.discrepancyFlags
                                  : ['None' as const]
                                ).map((fl) => {
                                  const badgeMeta =
                                    DISCREPANCY_BADGE_MAP[fl] ??
                                    DISCREPANCY_BADGE_MAP.None;
                                  const badgeLabel =
                                    fl === 'QuantityExceeded' &&
                                    isCumulativeOnlyExceed
                                      ? 'Acumulado > Vendido (R04)'
                                      : badgeMeta.label;
                                  return (
                                    <Badge
                                      key={fl}
                                      variant={badgeMeta.variant}
                                      className="text-[10px]"
                                    >
                                      {badgeLabel}
                                    </Badge>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {formatNumber(item.totalCo2eKg, 1)}
                            </td>
                            <td
                              className="py-2.5 px-3"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={item.disposalDestination}
                                  disabled={updatingItemId === item.id}
                                  onChange={(e) =>
                                    void handleChangeDisposalDestination(
                                      item.id,
                                      e.target.value as DisposalDestination
                                    )
                                  }
                                  aria-label={`Destino de descarte para ${item.productDescription}`}
                                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-[11px] text-slate-800 dark:text-slate-200 focus:border-emerald-600 focus:outline-none disabled:opacity-60"
                                >
                                  <option value="Landfill">Aterro (com retorno)</option>
                                  <option value="StoreDisposalNoReturn">
                                    Descarte em Loja (sem retorno)
                                  </option>
                                  <option value="Composting">Compostagem</option>
                                  <option value="FoodBankDonation">Doação</option>
                                  <option value="DiscountRedirection">
                                    Revenda Rápida
                                  </option>
                                </select>
                                {updatingItemId === item.id && (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                                )}
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
                );
              })()}
            </Card>
          )}
        </div>
      )}

      {/* MODO 2: TABELA DE INTEGRIDADE (R01-R12) */}
      {subView === 'TABLE_60' && (
        <Card className="overflow-visible">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <NoteAutocomplete
                options={tableAutocompleteOptions}
                freeTextValue={searchQuery}
                onFreeTextChange={(val) => {
                  setSearchQuery(val);
                  setPage(1);
                }}
                placeholder="Buscar NF devolução, chave, cliente ou produto..."
                emptyMessage="Digite para filtrar diretamente na tabela."
                ariaLabel="Buscar NF de devolução com autocomplete"
                className="flex-1 min-w-[240px] max-w-md"
              />

              <div className="flex flex-wrap items-center gap-2">
                {supplierFilterId && (
                  <Badge
                    variant="emerald"
                    className="py-1 px-2.5 cursor-pointer"
                    onClick={() => {
                      setClienteFilter('ALL');
                      setPage(1);
                      onClearSupplierFilter?.();
                    }}
                  >
                    Filtro do Mapa ({clienteFilter})
                    <X className="h-3 w-3 ml-1" />
                  </Badge>
                )}

                <select
                  value={sevFilter}
                  onChange={(e) => {
                    setSevFilter(e.target.value as SeveridadeFiltroAuditoria);
                    setPage(1);
                  }}
                  aria-label="Filtrar por divergência ou severidade"
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <option value="ALL">Todas as Notas</option>
                  <option value="DIVERGENTE">
                    Somente com Divergência (Qualquer falha)
                  </option>
                  <option value="SEM_LASTRO">
                    Glosa Grave (Crítica ou Alta)
                  </option>
                  <option value="CRITICA">Apenas Crítica (-40 pts)</option>
                  <option value="ALTA">Apenas Alta (-20 pts)</option>
                  <option value="MEDIA">Apenas Média (-8 pts)</option>
                  <option value="BAIXA">Apenas Baixa (-3 pts)</option>
                  <option value="OK">Somente Conciliadas (100% OK)</option>
                </select>

                <Button
                  variant={showExtraFilters ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setShowExtraFilters((v) => !v)}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filtros
                </Button>
              </div>
            </div>

            {showExtraFilters && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
                <select
                  value={regraFilter}
                  onChange={(e) => {
                    setRegraFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filtrar por regra"
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  {REGRAS_FILTRO.map((r) => (
                    <option key={r} value={r}>
                      {r === 'ALL' ? 'Todas as Regras (R01–R12)' : `Regra ${r}`}
                    </option>
                  ))}
                </select>

                <select
                  value={clienteFilter}
                  onChange={(e) => {
                    setClienteFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filtrar por cliente"
                  className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="ALL">Todos Clientes</option>
                  {availableClients.map(([cod, label]) => (
                    <option key={cod} value={cod}>
                      {label}
                    </option>
                  ))}
                </select>

                <input
                  type="number"
                  value={valorMinFilter}
                  onChange={(e) => {
                    setValorMinFilter(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Valor mín (R$)"
                  className="h-9 w-32 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200"
                />

                <input
                  type="number"
                  value={valorMaxFilter}
                  onChange={(e) => {
                    setValorMaxFilter(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Valor máx (R$)"
                  className="h-9 w-32 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200"
                />

                {(sevFilter !== 'ALL' ||
                  regraFilter !== 'ALL' ||
                  clienteFilter !== 'ALL' ||
                  valorMinFilter ||
                  valorMaxFilter ||
                  searchQuery) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSevFilter('ALL');
                      setRegraFilter('ALL');
                      setClienteFilter('ALL');
                      setValorMinFilter('');
                      setValorMaxFilter('');
                      setSearchQuery('');
                      setPage(1);
                      onClearSupplierFilter?.();
                    }}
                  >
                    Limpar filtros
                  </Button>
                )}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-3">Cliente</th>
                  <th className="py-3 px-3">NF Dev ↔ &lt;refNFe&gt;</th>
                  <th className="py-3 px-3">Produto / NCM / CFOP</th>
                  <th className="py-3 px-3 text-right">Quebra (kg)</th>
                  <th className="py-3 px-3 text-right">Valor (R$)</th>
                  <th className="py-3 px-4">Score</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loadingData ? (
                  <tr>
                    <td colSpan={8} className="p-6">
                      <StatePanel
                        variant="loading"
                        title="Carregando matriz de devoluções..."
                      />
                    </td>
                  </tr>
                ) : enrichedDevolucoes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6">
                      <StatePanel
                        variant="empty"
                        title="Nenhuma devolução encontrada"
                        description="Ajuste os filtros ou importe novos XMLs de devolução."
                      />
                    </td>
                  </tr>
                ) : (
                  enrichedDevolucoes.map((dev) => (
                    <tr
                      key={dev.id}
                      onClick={() =>
                        setDrawerNode({ kind: 'DEVOLUCAO_R12', data: dev })
                      }
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(dev.dhEmi).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[190px]">
                          {dev.clienteNome}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {dev.clienteCod} • {dev.cidadeUf}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Dev Nº {dev.numeroNfe}
                        </div>
                        <div className="inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400">
                          <span>↳ {mascararChaveNfe(dev.refNFe)}</span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyKey(dev.refNFe, e)}
                            className="text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 cursor-pointer"
                            title="Copiar refNFe"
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
                        <div className="text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
                          {dev.itemNome}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {dev.itemCod} • NCM {dev.ncm} • CFOP {dev.cfop}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                          {formatInteger(dev.qtdDevolvidaKg)} kg
                        </span>
                        <span className="text-[10px] text-slate-400">
                          de {formatInteger(dev.qtdVendidaOriginalKg)} kg
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrency(dev.valor)}
                      </td>
                      <td className="py-3 px-4 w-36">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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
                          <span className="font-mono text-xs font-bold w-7 text-right text-slate-900 dark:text-slate-100">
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
                          {blocks.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const devNum = Number(
                                  dev.numeroNfe.replace(/\D/g, '')
                                );
                                const targetBlk =
                                  blocks.find(
                                    (b) =>
                                      (devNum > 0 &&
                                        (b.returnNfes.some(
                                          (r) => r.nNF === devNum
                                        ) ||
                                          b.auditDocument.items.some(
                                            (i) => i.returnNfeNumber === devNum
                                          ))) ||
                                      b.parentSaleNfe.dest.xNome
                                        .toLowerCase()
                                        .includes(
                                          dev.cidadeUf
                                            .split(' - ')[0]
                                            .toLowerCase()
                                        )
                                  ) ?? blocks[0];
                                if (
                                  !filteredBlocks.some(
                                    (fb) =>
                                      fb.idGuidBlockAudit ===
                                      targetBlk.idGuidBlockAudit
                                  )
                                ) {
                                  setBlockFilterMode('ALL');
                                }
                                setSelectedBlockId(targetBlk.idGuidBlockAudit);
                                setSubView('LINEAGE_GRAPH');
                              }}
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                              title="Ver no Quadro Interativo"
                            >
                              <GitFork className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Paginação Real */}
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Exibindo {devolucoes.length} de {totalCount} devolução(ões)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || loadingData}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </Button>
              <span className="font-mono px-2 text-slate-700 dark:text-slate-300">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loadingData}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Próxima
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* MODAL DE INSPEÇÃO DETALHADA */}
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
                    Status: {drawerNode.data.status} (Score{' '}
                    {drawerNode.data.score}/100)
                  </Badge>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    NF-e Dev Nº {drawerNode.data.numeroNfe}
                  </span>
                </div>

                {drawerNode.data.falhas.length > 0 && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      const d = drawerNode.data;
                      const insp = inspectionDetail;
                      setDrawerNode(null);
                      abrirModalContestacaoDevolucao(d, insp);
                    }}
                  >
                    Gerar contestação
                  </Button>
                )}
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {drawerNode.data.clienteNome} ({drawerNode.data.clienteCod})
                </h3>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all mt-1">
                  Chave Devolução:{' '}
                  {inspectionDetail?.chaveDevolucaoCompleta ||
                    drawerNode.data.chaveDevolucao}
                </p>
                <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 break-all">
                  ↳ refNFe:{' '}
                  {inspectionDetail?.refNFeCompleta || drawerNode.data.refNFe}
                </p>
              </div>

              {loadingInspection && (
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                  <span>
                    Carregando chave completa e XML sanitizado via API...
                  </span>
                </div>
              )}

              {(inspectionDetail?.falhas ?? drawerNode.data.falhas).length ===
              0 ? (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>
                    Nenhuma inconsistência fiscal detectada. Vínculo
                    &lt;refNFe&gt;, quantidades e preços conciliados.
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                    Inconsistências Detectadas:
                  </span>
                  {(inspectionDetail?.falhas ?? drawerNode.data.falhas).map(
                    (f, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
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
                        <p className="text-slate-600 dark:text-slate-300">
                          {f.descricao}
                        </p>
                        <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 break-all">
                          XPath: {f.xpath}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                          <div className="rounded bg-crimson-50/70 dark:bg-red-950/40 border border-crimson-200/70 dark:border-red-900/50 p-2 text-crimson-900 dark:text-red-200 break-all">
                            <strong>Encontrado:</strong> {f.encontrado}
                          </div>
                          <div className="rounded bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 p-2 text-emerald-900 dark:text-emerald-200 break-all">
                            <strong>Esperado:</strong> {f.esperado}
                          </div>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}

              {(inspectionDetail?.xmlSanitizado || drawerNode.data.xml) && (
                <div className="rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] text-slate-200 overflow-x-auto max-h-80 overflow-y-auto">
                  <pre className="whitespace-pre-wrap break-all leading-relaxed">
                    {inspectionDetail?.xmlSanitizado || drawerNode.data.xml}
                  </pre>
                </div>
              )}
            </div>
          )}

          {drawerNode &&
            (drawerNode.kind === 'PARENT_NFE' ||
              drawerNode.kind === 'RETURN_NFE') && (() => {
              const isMissingParent =
                drawerNode.kind === 'PARENT_NFE' &&
                drawerNode.data.id === '00000000-0000-0000-0000-000000000000';

              if (isMissingParent) {
                return (
                  <div className="space-y-4 min-w-0 pr-2">
                    <div className="flex items-center justify-between pr-6">
                      <Badge variant="amber">NF-e de Saída Não Importada</Badge>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        XML da Nota Pai ausente no banco de dados
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                        Este bloco contém{' '}
                        {drawerNode.block.freightCtes.length > 0 &&
                        drawerNode.block.returnNfes.length === 0
                          ? 'um CT-e (Modelo 57)'
                          : 'uma NF-e de devolução (FinNFe = 4)'}
                        , mas o XML da NF-e de saída original (FinNFe = 1) ainda
                        não foi importado. Por isso o valor e o peso originais
                        não estão disponíveis.
                      </p>
                      {drawerNode.data.accessKey && (
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all mt-2">
                          Chave de referência: {drawerNode.data.accessKey}
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                      Importe o XML da NF-e de saída correspondente na aba{' '}
                      <strong>Importar XML</strong> para preencher o valor
                      cheio, peso e conciliar os itens automaticamente.
                    </div>
                  </div>
                );
              }

              return (
              <div className="space-y-4 min-w-0 pr-2">
                <div className="flex items-center justify-between pr-6">
                  <Badge variant="slate">
                    NFe Modelo {drawerNode.data.documentModel} • FinNFe ={' '}
                    {drawerNode.data.finNFe}
                  </Badge>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    Nº {drawerNode.data.nNF}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {drawerNode.data.natOp || 'Nota Fiscal Eletrônica'}
                  </h3>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all mt-1">
                    Chave: {drawerNode.data.accessKey}
                  </p>
                  {drawerNode.data.chavesNFeReferenciadas.length > 0 && (
                    <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 break-all mt-0.5">
                      Referencia:{' '}
                      {drawerNode.data.chavesNFeReferenciadas.join(', ')}
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-400 block text-[11px]">
                        Emitente
                      </span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {drawerNode.data.emit.xNome}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">
                        Destinatário
                      </span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {drawerNode.data.dest.xNome}
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    <strong>Observação (&lt;infCpl&gt;):</strong> &quot;
                    {drawerNode.data.infCpl || '—'}&quot;
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-medium">
                      XML da NF-e ({drawerNode.data.itens.length}{' '}
                      {drawerNode.data.itens.length === 1 ? 'item' : 'itens'})
                    </span>
                    <span className="font-mono">
                      Total:{' '}
                      {formatCurrency(
                        drawerNode.data.itens.reduce((s, it) => s + it.vProd, 0)
                      )}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] text-slate-200 overflow-x-auto max-h-80 overflow-y-auto">
                    <pre className="whitespace-pre-wrap break-all leading-relaxed">
                      {drawerNode.data.xmlRaw}
                    </pre>
                  </div>
                </div>
              </div>
              );
            })()}

          {drawerNode && drawerNode.kind === 'CTE_57' && (
            <div className="space-y-4 min-w-0 pr-2">
              <Badge variant="slate">CT-e Modelo 57 (Frete de Retorno)</Badge>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                CT-e Nº {drawerNode.data.nCT} — {drawerNode.data.emitNome}
              </h3>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                Chave: {drawerNode.data.accessKey}
              </p>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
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
              <div className="flex flex-wrap items-center gap-2 pr-6">
                <Badge variant="slate">Conciliação do Item (audit_items)</Badge>
                {drawerNode.data.matchStrategy === 'DfeReferenciado' && (
                  <Badge variant="emerald" className="font-mono text-[10px]">
                    &lt;DFeReferenciado&gt; (chaveAcesso + nItem)
                  </Badge>
                )}
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {drawerNode.data.productDescription} (NCM {drawerNode.data.ncm})
              </h3>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Vendido na Nota Pai
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {drawerNode.data.soldQuantity} {drawerNode.data.soldUnit}{' '}
                      ({formatCurrency(drawerNode.data.soldUnitPrice)}/
                      {drawerNode.data.soldUnit ===
                      drawerNode.data.returnedUnit
                        ? drawerNode.data.returnedUnit
                        : 'KG'}
                      )
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 block mt-0.5">
                      Massa normalizada: {drawerNode.data.soldWeightKg} kg
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">
                      Devolvido na Nota #{drawerNode.data.returnNfeNumber}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {drawerNode.data.returnedQuantity}{' '}
                      {drawerNode.data.returnedUnit} (
                      {formatCurrency(drawerNode.data.returnedUnitPrice)}/
                      {drawerNode.data.soldUnit ===
                      drawerNode.data.returnedUnit
                        ? drawerNode.data.returnedUnit
                        : 'KG'}
                      )
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 block mt-0.5">
                      Massa normalizada: {drawerNode.data.returnedWeightKg} kg
                    </span>
                  </div>
                </div>

                {((drawerNode.data.siblingReturnNfeNumbers?.length ?? 0) > 1 ||
                  drawerNode.data.discrepancyFlags.includes(
                    'QuantityExceeded'
                  )) && (() => {
                  const cumKg =
                    drawerNode.data.cumulativeReturnedWeightKg ??
                    drawerNode.data.returnedWeightKg;
                  const cumQty =
                    drawerNode.data.cumulativeReturnedQuantity ??
                    drawerNode.data.returnedQuantity;
                  const cumPct =
                    drawerNode.data.soldWeightKg > 0
                      ? ((cumKg / drawerNode.data.soldWeightKg) * 100).toFixed(1)
                      : '100.0';
                  const sibs = drawerNode.data.siblingReturnNfeNumbers ?? [];
                  return (
                    <div className="pt-2.5 mt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                        Saldo Cumulativo contra o Item da Nota Pai (Regra R04)
                      </span>
                      <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Total devolvido acumulado:{' '}
                          <strong
                            className={
                              drawerNode.data.discrepancyFlags.includes(
                                'QuantityExceeded'
                              )
                                ? 'text-crimson-600 dark:text-red-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }
                          >
                            {drawerNode.data.soldUnit ===
                            drawerNode.data.returnedUnit
                              ? `${cumQty} ${drawerNode.data.returnedUnit} (${cumKg} kg)`
                              : `${cumKg} kg`}{' '}
                            — {cumPct}% do vendido
                          </strong>
                        </span>
                        {sibs.length > 1 && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            NFs somadas: {sibs.map((n) => `#${n}`).join(', ')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {drawerNode && drawerNode.kind === 'AUDIT_SUMMARY' && (
            <div className="space-y-4 min-w-0 pr-2">
              <Badge variant="slate">
                Consolidação (audit_documents + route_distance_cache)
              </Badge>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Bloco {drawerNode.block.idGuidBlockAudit}
              </h3>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-2 font-mono text-slate-700 dark:text-slate-300">
                <div>
                  <strong>Origem (CEP / IBGE):</strong>{' '}
                  {drawerNode.block.routeCache.originCep} /{' '}
                  {drawerNode.block.routeCache.originIbgeCode}
                </div>
                <div>
                  <strong>Destino (CEP / IBGE):</strong>{' '}
                  {drawerNode.block.routeCache.destinationCep} /{' '}
                  {drawerNode.block.routeCache.destinationIbgeCode}
                </div>
                <div>
                  <strong>Distância ({drawerNode.block.routeCache.source}):</strong>{' '}
                  {drawerNode.block.routeCache.distanceKm} km
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-2">
                  <div>
                    <strong>Peso Devolvido:</strong>{' '}
                    {drawerNode.block.auditDocument.totalReturnedWeightKg} kg
                  </div>
                  <div>
                    <strong>Prejuízo Total:</strong>{' '}
                    {formatCurrency(
                      drawerNode.block.auditDocument.totalFinancialLossBrl
                    )}
                  </div>
                  <div>
                    <strong>Alimento (CO2e):</strong>{' '}
                    {drawerNode.block.auditDocument.totalEmbeddedFoodCo2eKg} kg
                  </div>
                  <div>
                    <strong>Frete Morto:</strong>{' '}
                    {drawerNode.block.auditDocument.totalDeadFreightCo2eKg} kg
                  </div>
                  <div>
                    <strong>Descarte:</strong>{' '}
                    {drawerNode.block.auditDocument.totalDisposalCo2eKg} kg
                  </div>
                  <div>
                    <strong>Total CO2e:</strong>{' '}
                    {drawerNode.block.auditDocument.totalCo2eKg} kg
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 font-sans">
                  <strong>
                    {drawerNode.block.auditDocument.lossReasonCategory}:
                  </strong>{' '}
                  {drawerNode.block.auditDocument.lossReasonSummary}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL UNIFICADO: GERADOR 1-CLIQUE DE CONTESTAÇÃO COMERCIAL & LEI 14.016 */}
      <LegalActionModal
        payload={legalActionPayload}
        open={Boolean(legalActionPayload)}
        onOpenChange={(open) => !open && setLegalActionPayload(null)}
      />

      {/* MODAL DE CHECK-IN FÍSICO DE PORTARIA / DOCA */}
      <DockCheckinModal
        block={activeBlock}
        open={dockCheckinOpen}
        onOpenChange={setDockCheckinOpen}
        onCheckinCompleted={(res) => {
          setBlocks((prev) =>
            prev.map((b) =>
              b.idGuidBlockAudit === res.updatedBlock.idGuidBlockAudit
                ? res.updatedBlock
                : b
            )
          );
          setActionMessage({
            type: 'success',
            text:
              res.checkin.physicalStatus === 'NO_PHYSICAL_ENTRY'
                ? 'Check-in registrado: Sem Entrada Física constatada — nota travada p/ glosa integral!'
                : `Check-in físico salvo (${res.checkin.measuredTempC}°C • Janela Q10: ${res.vidaUtil.formatado}).`,
          });
          setTimeout(() => setActionMessage(null), 4000);
        }}
        onOpenRescueMap={onOpenRescueMapForBlock}
      />
    </div>
  );
};
