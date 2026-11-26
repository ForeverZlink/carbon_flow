import React, { useState, useEffect, useMemo } from 'react';
import {
  ClipboardCheck,
  Thermometer,
  Scale,
  Truck,
  ShieldAlert,
  Store,
  Clock,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Navigation,
} from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
} from '@/components/ui/primitives';
import {
  DockPhysicalStatus,
  DockSanitaryCondition,
  FiscalLineageBlock,
} from '@/types/efEntities';
import {
  registrarCheckinDoca,
  RegistrarCheckinDocaResult,
  obterParametrosSincrono,
  formatApiErrorMessage,
} from '@/api/carbonApi';
import { calcularVidaUtilRestante } from '@/lib/vidaUtil';
import { formatCurrency, formatInteger } from '@/lib/utils';

export interface DockCheckinModalProps {
  block: FiscalLineageBlock | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCheckinCompleted: (result: RegistrarCheckinDocaResult) => void;
  onOpenRescueMap?: (block: FiscalLineageBlock, tempC: number) => void;
}

const PHYSICAL_STATUS_OPTIONS: {
  id: DockPhysicalStatus;
  title: string;
  subtitle: string;
  badge: string;
  badgeVariant: 'emerald' | 'amber' | 'crimson' | 'slate';
  icon: React.ElementType;
}[] = [
  {
    id: 'ARRIVED_AT_DOCK',
    title: 'Chegou na Doca do CD',
    subtitle: 'Mercadoria retornou fisicamente e foi pesada na portaria.',
    badge: 'Lastro Físico OK',
    badgeVariant: 'emerald',
    icon: ClipboardCheck,
  },
  {
    id: 'RETAINED_AT_CLIENT',
    title: 'Retido no Cliente (Em Rota)',
    subtitle: 'Caminhão recusado no portão; pronto p/ desvio imediato no Mapa.',
    badge: 'Salvar Carga Viva',
    badgeVariant: 'amber',
    icon: Truck,
  },
  {
    id: 'DISPOSED_AT_STORE',
    title: 'Descartado na Loja',
    subtitle: 'Sem viagem de volta; contabiliza 1x ida + Escopo 3 Cat. 12.',
    badge: 'Sem Retorno (Cat. 12)',
    badgeVariant: 'slate',
    icon: Store,
  },
  {
    id: 'NO_PHYSICAL_ENTRY',
    title: 'Sem Entrada Física (Só NF-e)',
    subtitle: 'Nota emitida sem devolução real da carga; trava p/ contestação.',
    badge: 'Glosa Integral (R12)',
    badgeVariant: 'crimson',
    icon: ShieldAlert,
  },
];

const SANITARY_OPTIONS: {
  id: DockSanitaryCondition;
  label: string;
  helper: string;
}[] = [
  {
    id: 'HUMAN_CONSUMPTION',
    label: 'Apto p/ Consumo Humano (Estético / Janela)',
    helper: 'Elegível à Lei 14.016/2020 (Doação) ou Revenda Rápida',
  },
  {
    id: 'INDUSTRIAL_PROCESSING',
    label: 'Processamento Industrial / Polpa / Ração',
    helper: 'Elegível p/ indústria de transformação ou ração animal',
  },
  {
    id: 'CONDEMNED',
    label: 'Condenado Sanitariamente (Avaria / Fungo)',
    helper: 'Destinação obrigatória: Compostagem (MTR) ou Aterro',
  },
];

export const DockCheckinModal: React.FC<DockCheckinModalProps> = ({
  block,
  open,
  onOpenChange,
  onCheckinCompleted,
  onOpenRescueMap,
}) => {
  const [physicalStatus, setPhysicalStatus] =
    useState<DockPhysicalStatus>('ARRIVED_AT_DOCK');
  const [scaleWeightKg, setScaleWeightKg] = useState<number>(0);
  const [measuredTempC, setMeasuredTempC] = useState<number>(9.5);
  const [sanitaryCondition, setSanitaryCondition] =
    useState<DockSanitaryCondition>('HUMAN_CONSUMPTION');
  const [vehiclePlate, setVehiclePlate] = useState<string>('');
  const [romaneioNumber, setRomaneioNumber] = useState<string>('');
  const [inspectorName, setInspectorName] = useState<string>(
    'Carlos Operação Doca'
  );
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parametros = obterParametrosSincrono();

  useEffect(() => {
    if (!block || !open) return;
    setErrorMsg(null);
    const existing = block.auditDocument.latestDockCheckin;
    if (existing) {
      setPhysicalStatus(existing.physicalStatus);
      setScaleWeightKg(existing.scaleWeightKg);
      setMeasuredTempC(existing.measuredTempC);
      setSanitaryCondition(existing.sanitaryCondition);
      setVehiclePlate(existing.vehiclePlate ?? '');
      setRomaneioNumber(existing.romaneioNumber ?? '');
      setInspectorName(existing.inspectorName);
      setNotes(existing.notes ?? '');
    } else {
      setPhysicalStatus('ARRIVED_AT_DOCK');
      setScaleWeightKg(
        Math.round(block.auditDocument.totalReturnedWeightKg || 300)
      );
      setMeasuredTempC(9.5);
      setSanitaryCondition('HUMAN_CONSUMPTION');
      setVehiclePlate('FGH-4A89');
      setRomaneioNumber(`ROM-${block.parentSaleNfe.nNF}`);
      setInspectorName('Conferência Portaria CD');
      setNotes('');
    }
  }, [block, open]);

  const fatorProduto = useMemo(() => {
    const ncm = block?.auditDocument.items[0]?.ncm ?? '08101000';
    const prefix = ncm.replace(/\D/g, '').slice(0, 4);
    return (
      parametros.fatoresNcm.find((f) =>
        f.ncm.replace(/\D/g, '').startsWith(prefix)
      ) ?? parametros.fatoresNcm[0]
    );
  }, [block, parametros]);

  const liveShelfLife = useMemo(() => {
    return calcularVidaUtilRestante({
      vidaUtilBaseHoras: fatorProduto.vidaUtilBaseHoras,
      tempReferenciaC: fatorProduto.tempReferenciaC,
      tempAtualC: measuredTempC,
      horasDecorridas: 2.5,
    });
  }, [fatorProduto, measuredTempC]);

  if (!block) return null;

  const clientName =
    block.parentSaleNfe.dest.xNome ||
    block.returnNfes[0]?.emit.xNome ||
    'Cliente Varejista';

  const handleSubmit = async (openMapAfter = false) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await registrarCheckinDoca(block.auditDocument.id, {
        physicalStatus,
        scaleWeightKg: Math.max(0, scaleWeightKg),
        measuredTempC,
        sanitaryCondition,
        returnNfeAccessKey: block.returnNfes[0]?.accessKey,
        vehiclePlate,
        romaneioNumber,
        inspectorName,
        notes,
      });
      onCheckinCompleted(res);
      onOpenChange(false);
      if (openMapAfter && onOpenRescueMap) {
        onOpenRescueMap(res.updatedBlock, measuredTempC);
      }
    } catch (err) {
      setErrorMsg(formatApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <div className="space-y-4 min-w-0 pr-1">
          {/* Header */}
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 pr-6">
              <Badge variant="emerald">
                <ClipboardCheck className="h-3 w-3" />
                Check-in Físico de Portaria / Doca
              </Badge>
              <Badge variant="slate" className="font-mono text-[10px]">
                NF Saída #{block.parentSaleNfe.nNF}
              </Badge>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Conferência Física Real — {clientName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Concilia o XML fiscal com a pesagem real de balança e temperatura
              aferida na carga (elimina falso positivo de devolução fantasma e
              recalcula a equação biológica Q10).
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-crimson-200 dark:border-red-900/60 bg-crimson-50/70 dark:bg-red-950/30 p-3 text-xs text-crimson-800 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Status Físico */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
              1. Situação Física Constatada na Portaria / Rota
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PHYSICAL_STATUS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = physicalStatus === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPhysicalStatus(opt.id)}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition-colors space-y-1.5 ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 ring-1 ring-emerald-600'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                        <Icon className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300 shrink-0" />
                        {opt.title}
                      </span>
                      <Badge variant={opt.badgeVariant} className="text-[9px]">
                        {opt.badge}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {opt.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Balança e Termômetro + Relógio Q10 ao vivo */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Scale className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
                    Peso Balança (kg)
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    XML: {formatInteger(block.auditDocument.totalReturnedWeightKg)} kg
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={physicalStatus === 'NO_PHYSICAL_ENTRY'}
                  value={
                    physicalStatus === 'NO_PHYSICAL_ENTRY' ? 0 : scaleWeightKg
                  }
                  onChange={(e) => setScaleWeightKg(Number(e.target.value))}
                  className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Thermometer className="h-3.5 w-3.5 text-amber-600" />
                    Temp. Polpa / Baú (°C)
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                    {measuredTempC.toFixed(1)} °C
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={26}
                  step={0.5}
                  value={measuredTempC}
                  onChange={(e) => setMeasuredTempC(Number(e.target.value))}
                  className="w-full h-2 mt-2 bg-slate-200 dark:bg-slate-700 rounded-lg accent-emerald-600 cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <Clock className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                Janela útil recalculada pelo termômetro (Premissa Q10 = 2,0):
              </span>
              <span
                className={`font-mono font-bold ${
                  liveShelfLife.critico || liveShelfLife.expirado
                    ? 'text-crimson-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {liveShelfLife.formatado} ({liveShelfLife.fatorAceleracaoQ10}x)
              </span>
            </div>
          </div>

          {/* 3. Condição Sanitária + Identificação */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                3. Laudo Sanitário Rápido
              </label>
              <select
                value={sanitaryCondition}
                onChange={(e) =>
                  setSanitaryCondition(e.target.value as DockSanitaryCondition)
                }
                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
              >
                {SANITARY_OPTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                  Placa Veículo
                </label>
                <input
                  type="text"
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value)}
                  placeholder="ABC-1D23"
                  className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 font-mono text-xs text-slate-900 dark:text-slate-100 uppercase"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                  Conferente
                </label>
                <input
                  type="text"
                  value={inspectorName}
                  onChange={(e) => setInspectorName(e.target.value)}
                  placeholder="Nome portaria"
                  className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observação física opcional (ex: lacre rompido, recusado por atraso de agenda, sem avaria na polpa)..."
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Footer */}
          <div className="rounded-xl bg-slate-900 text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              {physicalStatus === 'NO_PHYSICAL_ENTRY' ? (
                <span className="text-red-300 font-medium">
                  Trava 100% da nota (
                  {formatCurrency(block.auditDocument.totalFinancialLossBrl)})
                  por falta de entrada física.
                </span>
              ) : physicalStatus === 'RETAINED_AT_CLIENT' ? (
                <span className="text-emerald-300 font-medium">
                  Carga em rota pronta para redirecionamento imediato no Mapa!
                </span>
              ) : (
                <span className="text-slate-300">
                  Registra evidência auditável de doca e atualiza escopos GHG.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {physicalStatus === 'RETAINED_AT_CLIENT' && onOpenRescueMap && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void handleSubmit(true)}
                  className="bg-slate-800 border-emerald-600 text-emerald-300 hover:bg-slate-700"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Salvar &amp; Abrir Mapa
                </Button>
              )}

              <Button
                variant="primary"
                size="sm"
                disabled={submitting}
                onClick={() => void handleSubmit(false)}
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Confirmar Check-in
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
