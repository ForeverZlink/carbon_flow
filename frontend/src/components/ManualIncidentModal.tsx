import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Search,
  CheckCircle2,
  AlertCircle,
  Thermometer,
  Camera,
  Truck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
} from '@/components/ui/primitives';
import {
  NotaFiscalSaidaMock,
  RefusedLoadIncident,
  SupplierNode,
} from '@/types/carbon';
import { validarChaveNfe44 } from '@/lib/chaveNfe';
import {
  buscarNotaSaidaPorChave,
  listarNotasSaida,
  registrarRecusaDoca,
} from '@/api/carbonApi';
import { formatCurrency } from '@/lib/utils';

interface ManualIncidentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: SupplierNode[];
  onAddIncident: (incident: RefusedLoadIncident) => void;
}

const recusaSchema = z.object({
  nfSaidaChave: z
    .string()
    .min(1, 'Informe a chave de acesso de 44 dígitos da NF-e de saída.')
    .refine(
      (val) => {
        const res = validarChaveNfe44(val);
        return res.valida;
      },
      (val) => {
        const res = validarChaveNfe44(val);
        return {
          message:
            res.motivo ||
            'Chave de 44 dígitos inválida pelo algoritmo Módulo 11.',
        };
      }
    ),
  motivo: z.enum([
    'DOCK_DELAY',
    'COLD_CHAIN_BREAK',
    'PHYSICAL_DAMAGE',
    'COMMERCIAL_ERROR',
    'OTHER',
  ]),
  tempC: z
    .number({ invalid_type_error: 'Informe a temperatura em °C' })
    .min(-25, 'Mínimo -25 °C')
    .max(45, 'Máximo 45 °C'),
  observacao: z.string().max(400).optional(),
});

type RecusaFormValues = z.infer<typeof recusaSchema>;

export const ManualIncidentModal: React.FC<ManualIncidentModalProps> = ({
  open,
  onOpenChange,
  onAddIncident,
}) => {
  const [notasDisponiveis, setNotasDisponiveis] = useState<
    NotaFiscalSaidaMock[]
  >([]);
  const [notaEncontrada, setNotaEncontrada] =
    useState<NotaFiscalSaidaMock | null>(null);
  const [buscandoNota, setBuscandoNota] = useState(false);
  const [qtdRecusadaPorItem, setQtdRecusadaPorItem] = useState<
    Record<string, number>
  >({});
  const [erroQuantidade, setErroQuantidade] = useState<string | null>(null);
  const [fotoPreviewUrl, setFotoPreviewUrl] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
    reset,
  } = useForm<RecusaFormValues>({
    resolver: zodResolver(recusaSchema),
    defaultValues: {
      nfSaidaChave: '',
      motivo: 'DOCK_DELAY',
      tempC: 11.4,
      observacao: '',
    },
  });

  const chaveDigitada = watch('nfSaidaChave');

  useEffect(() => {
    if (open) {
      void listarNotasSaida().then((lista) => {
        setNotasDisponiveis(lista);
        if (lista[0] && !chaveDigitada) {
          setValue('nfSaidaChave', lista[0].chave, { shouldValidate: true });
          void carregarNotaPorChave(lista[0].chave);
        }
      });
    }
  }, [open]);

  const carregarNotaPorChave = async (chave: string) => {
    const validacao = validarChaveNfe44(chave);
    if (!validacao.valida) {
      setNotaEncontrada(null);
      return;
    }
    setBuscandoNota(true);
    try {
      const nf = await buscarNotaSaidaPorChave(chave);
      setNotaEncontrada(nf);
      if (nf) {
        const inicial: Record<string, number> = {};
        nf.itens.forEach((it, idx) => {
          inicial[it.cProd] = idx === 0 ? Math.round(it.qtdEnviadaKg * 0.25) : 0;
        });
        setQtdRecusadaPorItem(inicial);
        setErroQuantidade(null);
      }
    } finally {
      setBuscandoNota(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setFotoPreviewUrl(url);
  };

  const onSubmit = async (values: RecusaFormValues) => {
    if (!notaEncontrada) {
      await carregarNotaPorChave(values.nfSaidaChave);
      return;
    }

    const itensSelecionados = notaEncontrada.itens
      .map((it) => ({
        cProd: it.cProd,
        xProd: it.xProd,
        ncm: it.ncm,
        qtdEnviadaKg: it.qtdEnviadaKg,
        qtdKg: Number(qtdRecusadaPorItem[it.cProd] || 0),
        valorUnitBrl: it.valorUnitBrl,
      }))
      .filter((it) => it.qtdKg > 0);

    if (itensSelecionados.length === 0) {
      setErroQuantidade(
        'Informe a quantidade recusada (kg > 0) para pelo menos 1 item da NF-e.'
      );
      return;
    }

    const excedeu = itensSelecionados.find(
      (it) => it.qtdKg > (it.qtdEnviadaKg ?? Infinity)
    );
    if (excedeu) {
      setErroQuantidade(
        `A quantidade recusada do item ${excedeu.cProd} (${excedeu.qtdKg} kg) não pode exceder a quantidade enviada (${excedeu.qtdEnviadaKg} kg).`
      );
      return;
    }

    setErroQuantidade(null);
    setEnviando(true);
    try {
      const detail = await registrarRecusaDoca({
        nfSaidaChave: values.nfSaidaChave.replace(/\D/g, ''),
        nfSaidaNumero: notaEncontrada.numero,
        clienteCod: notaEncontrada.clienteCod,
        clienteNome: notaEncontrada.clienteNome,
        itens: itensSelecionados,
        motivo: values.motivo,
        observacao: values.observacao,
        tempC: values.tempC,
        docaLat: notaEncontrada.docaLat,
        docaLng: notaEncontrada.docaLng,
        docaCidade: notaEncontrada.cidadeUf,
        distanciaKm: notaEncontrada.distanciaRotaKm,
        fotoPreviewUrl: fotoPreviewUrl ?? undefined,
      });

      onAddIncident(detail.incident);
      onOpenChange(false);
      reset();
    } finally {
      setEnviando(false);
    }
  };

  const validacaoAoVivo = validarChaveNfe44(chaveDigitada || '');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <div className="space-y-4 min-w-0 pr-1">
          <div>
            <Badge variant="emerald" className="mb-1.5">
              Vínculo por NF-e de Saída em Trânsito (Módulo 11)
            </Badge>
            <h2 className="text-base font-bold text-slate-900">
              Registrar Recusa na Doca (/recusa/nova)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Busque a NF-e de saída pela chave de 44 dígitos, informe a
              quantidade recusada no canhoto e a temperatura aferida no baú.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* 1. Busca pela Chave de 44 Dígitos + Atalhos Rápidos */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800">
                  1. Chave de Acesso da NF-e de Saída (44 dígitos • DV Módulo 11)
                </label>
                {validacaoAoVivo.valida ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    DV={validacaoAoVivo.dvEncontrado} válido
                  </span>
                ) : (
                  chaveDigitada && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-crimson-600">
                      <AlertCircle className="h-3.5 w-3.5" />
                      DV inválido
                    </span>
                  )
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  {...register('nfSaidaChave')}
                  placeholder="3526034892109400017255001000118420141209831..."
                  className="flex-1 h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:bg-white focus:border-slate-900 focus:outline-none"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void carregarNotaPorChave(chaveDigitada)}
                  disabled={buscandoNota}
                >
                  <Search className="h-3.5 w-3.5" />
                  {buscandoNota ? 'Buscando...' : 'Buscar NF'}
                </Button>
              </div>

              {errors.nfSaidaChave && (
                <p className="text-[11px] text-crimson-600 font-medium">
                  {errors.nfSaidaChave.message}
                </p>
              )}

              {/* Chips de Notas em Trânsito para 1-clique na Demo */}
              {notasDisponiveis.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-400">
                    Notas em trânsito:
                  </span>
                  {notasDisponiveis.map((nf) => (
                    <button
                      key={nf.chave}
                      type="button"
                      onClick={() => {
                        setValue('nfSaidaChave', nf.chave, {
                          shouldValidate: true,
                        });
                        void carregarNotaPorChave(nf.chave);
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                        chaveDigitada === nf.chave
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      NF #{nf.numero} ({nf.cidadeUf})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 2. Itens Carregados da NF-e de Saída (Qtd Recusada <= Qtd Enviada) */}
            {notaEncontrada && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs border-b border-slate-200/70 pb-2">
                  <div>
                    <span className="font-bold text-slate-900">
                      {notaEncontrada.clienteNome}
                    </span>
                    <span className="text-[11px] text-slate-500 block font-mono">
                      Código Cliente: {notaEncontrada.clienteCod} • Rota:{' '}
                      {notaEncontrada.distanciaRotaKm} km
                    </span>
                  </div>
                  <Badge variant="sage">finNFe = 1</Badge>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-semibold text-slate-700 block">
                    2. Itens Faturados na Nota (informe o peso recusado ≤ enviado):
                  </span>
                  {notaEncontrada.itens.map((it) => {
                    const recusadoAtual = qtdRecusadaPorItem[it.cProd] ?? 0;
                    const invalido = recusadoAtual > it.qtdEnviadaKg;
                    return (
                      <div
                        key={it.cProd}
                        className="rounded-lg bg-white border border-slate-200 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {it.xProd}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500">
                            Cód. Item: {it.cProd} • NCM {it.ncm} • Enviado:{' '}
                            <strong>{it.qtdEnviadaKg} kg</strong> (
                            {formatCurrency(it.valorUnitBrl)}/kg)
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-slate-500">
                            Recusado (kg):
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={it.qtdEnviadaKg}
                            value={recusadoAtual}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setQtdRecusadaPorItem((prev) => ({
                                ...prev,
                                [it.cProd]: val,
                              }));
                            }}
                            className={`w-24 h-8 rounded border px-2 font-mono text-xs text-right ${
                              invalido
                                ? 'border-crimson-500 bg-crimson-50 text-crimson-700'
                                : 'border-slate-300 bg-white text-slate-900'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {erroQuantidade && (
                  <p className="text-[11px] text-crimson-600 font-medium">
                    {erroQuantidade}
                  </p>
                )}
              </div>
            )}

            {/* 3. Motivo e Temperatura (°C) lado a lado */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-800 block">
                  3. Motivo da Recusa no Canhoto
                </label>
                <select
                  {...register('motivo')}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="DOCK_DELAY">Atraso na doca / janela</option>
                  <option value="COLD_CHAIN_BREAK">
                    Quebra de cadeia fria
                  </option>
                  <option value="PHYSICAL_DAMAGE">
                    Avaria física na embalagem
                  </option>
                  <option value="COMMERCIAL_ERROR">
                    Erro comercial / pedido
                  </option>
                  <option value="OTHER">Outro motivo operacional</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                  <Thermometer className="h-3.5 w-3.5 text-amber-600" />
                  4. Temperatura Aferida na Doca (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  {...register('tempC', { valueAsNumber: true })}
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                {errors.tempC && (
                  <p className="text-[11px] text-crimson-600">
                    {errors.tempC.message}
                  </p>
                )}
              </div>
            </div>

            {/* 4. Observação opcional & Foto do Canhoto (Preview local) */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
              <div className="sm:col-span-8 space-y-1">
                <label className="text-xs font-semibold text-slate-800 block">
                  Observação do Motorista / Conferente (opcional)
                </label>
                <input
                  type="text"
                  {...register('observacao')}
                  placeholder="Ex: Carimbo no verso do canhoto — fila de 3h40 no sol..."
                  className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label className="text-xs font-semibold text-slate-800 block">
                  Foto Canhoto (opcional)
                </label>
                <label className="flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs text-slate-700">
                  <Camera className="h-3.5 w-3.5 text-slate-600" />
                  <span>{fotoPreviewUrl ? 'Trocar foto' : 'Anexar foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
              </div>
            </div>

            {fotoPreviewUrl && (
              <div className="relative inline-block rounded-lg border border-slate-200 p-1.5 bg-slate-50">
                <img
                  src={fotoPreviewUrl}
                  alt="Preview canhoto"
                  className="h-20 w-auto rounded object-cover"
                />
                <button
                  type="button"
                  onClick={() => setFotoPreviewUrl(null)}
                  className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-slate-900 text-white flex items-center justify-center"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={enviando}
              >
                <Truck className="h-3.5 w-3.5" />
                {enviando
                  ? 'Acionando Torre & Motorista...'
                  : 'Registrar Recusa & Acionar Rota'}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
};
