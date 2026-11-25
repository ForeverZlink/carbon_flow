import React, { useState, useEffect, useCallback } from 'react';
import {
  RotateCcw,
  Save,
  CheckCircle2,
  BookOpen,
  Sliders,
  Database,
  Truck,
  RefreshCw,
  Loader2,
  Plus,
  Trash2,
  X,
  AlertTriangle,
  History,
  MapPin,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CollapsibleSection,
  StatePanel,
} from '@/components/ui/primitives';
import { ParametrosSistema } from '@/types/carbon';
import {
  obterParametrosSistema,
  restaurarParametrosPadrao,
  salvarParametrosSistema,
  obterParametrosBackend,
  criarEmissionFactorBackend,
  atualizarEmissionFactorBackend,
  removerEmissionFactorBackend,
  criarTransportFactorBackend,
  atualizarTransportFactorBackend,
  removerTransportFactorBackend,
  criarStopWordBackend,
  removerStopWordBackend,
  reprocessarHistoricoAuditoria,
  listarReceptoresSecundarios,
  criarReceptorSecundario,
  removerReceptorSecundario,
  ReceptorSecundarioDto,
  getApiSourceMode,
  setApiSourceMode,
  carbonEventBus,
  formatApiErrorMessage,
} from '@/api/carbonApi';
import {
  AuditStopWordEntityDto,
  EmissionFactorEntityDto,
  TransportEmissionFactorEntityDto,
} from '@/types/efEntities';

interface ParametersViewProps {
  onParametersChanged: (novos: ParametrosSistema) => void;
}

const EMPTY_NEW_FACTOR: Omit<EmissionFactorEntityDto, 'id'> = {
  ncmPrefix: '',
  categoryName: '',
  productionCo2ePerKg: 1.2,
  requiresRefrigeration: true,
  landfillCo2ePerKg: 0.68,
  compostingCo2ePerKg: 0.09,
  averageWeightPerBoxKg: 15,
  sourceReference: 'GHG Protocol / IPCC',
};

const EMPTY_NEW_TRANSPORT: Omit<TransportEmissionFactorEntityDto, 'id'> = {
  code: '',
  description: '',
  co2ePerTonKm: 0.15,
  sourceReference: 'GHG Protocol Brasil',
  active: true,
};

export const ParametersView: React.FC<ParametersViewProps> = ({
  onParametersChanged,
}) => {
  const [params, setParams] = useState<ParametrosSistema | null>(null);
  const [dbFactors, setDbFactors] = useState<EmissionFactorEntityDto[]>([]);
  const [dirtyFactorIds, setDirtyFactorIds] = useState<Set<string>>(new Set());
  const [transportFactors, setTransportFactors] = useState<
    TransportEmissionFactorEntityDto[]
  >([]);
  const [dirtyTransportIds, setDirtyTransportIds] = useState<Set<string>>(
    new Set()
  );
  const [stopWordEntities, setStopWordEntities] = useState<
    AuditStopWordEntityDto[]
  >([]);
  const [receivers, setReceivers] = useState<ReceptorSecundarioDto[]>([]);
  const [showAddReceiver, setShowAddReceiver] = useState(false);
  const [newReceiver, setNewReceiver] = useState<
    Omit<ReceptorSecundarioDto, 'id'>
  >({
    nome: '',
    tipo: 'ATACAREJO',
    lat: -23.5505,
    lng: -46.6333,
    regiaoDoca: '',
    endereco: '',
    capacidadeRecebimentoKg: 2500,
  });

  // Formulários inline de adição
  const [showAddFactor, setShowAddFactor] = useState(false);
  const [newFactor, setNewFactor] =
    useState<Omit<EmissionFactorEntityDto, 'id'>>(EMPTY_NEW_FACTOR);
  const [showAddTransport, setShowAddTransport] = useState(false);
  const [newTransport, setNewTransport] =
    useState<Omit<TransportEmissionFactorEntityDto, 'id'>>(EMPTY_NEW_TRANSPORT);
  const [newStopWord, setNewStopWord] = useState('');

  // Estados de carregamento, salvamento e reprocessamento histórico
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmReprocessOpen, setConfirmReprocessOpen] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isApiMode = getApiSourceMode() === 'API';

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    if (type === 'success') {
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [sis, back, recs] = await Promise.all([
        obterParametrosSistema(),
        obterParametrosBackend(),
        listarReceptoresSecundarios(),
      ]);
      setParams(sis);
      setDbFactors(back.emissionFactors);
      setTransportFactors(back.transportEmissionFactors);
      setStopWordEntities(back.auditStopWordEntities);
      setReceivers(recs);
      setDirtyFactorIds(new Set());
      setDirtyTransportIds(new Set());
    } catch (err) {
      setLoadError(formatApiErrorMessage(err));
      const sis = await obterParametrosSistema();
      setParams(sis);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const onSourceChange = () => void loadAll();
    carbonEventBus.addEventListener('DATA_SOURCE_CHANGED', onSourceChange);
    return () =>
      carbonEventBus.removeEventListener('DATA_SOURCE_CHANGED', onSourceChange);
  }, [loadAll]);

  // ===== 1. EMISSION FACTORS CRUD =====
  const updateDbFactorField = <K extends keyof EmissionFactorEntityDto>(
    id: string,
    field: K,
    value: EmissionFactorEntityDto[K]
  ) => {
    setDbFactors((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [field]: value } : f))
    );
    setDirtyFactorIds((prev) => new Set(prev).add(id));
  };

  const handleCreateFactor = async () => {
    if (!newFactor.ncmPrefix.trim() || !newFactor.categoryName.trim()) {
      showToast('error', 'Informe o prefixo NCM e a categoria para adicionar.');
      return;
    }
    setSavingRowId('new-factor');
    try {
      const created = await criarEmissionFactorBackend(newFactor);
      setDbFactors((prev) => [...prev, created]);
      setNewFactor(EMPTY_NEW_FACTOR);
      setShowAddFactor(false);
      if (params) onParametersChanged(params);
      showToast('success', `Fator NCM ${created.ncmPrefix} adicionado.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setSavingRowId(null);
    }
  };

  const handleSaveSingleFactor = async (factor: EmissionFactorEntityDto) => {
    setSavingRowId(factor.id);
    setFeedback(null);
    try {
      const saved = await atualizarEmissionFactorBackend(factor.id, factor);
      setDbFactors((prev) => prev.map((f) => (f.id === saved.id ? saved : f)));
      setDirtyFactorIds((prev) => {
        const next = new Set(prev);
        next.delete(saved.id);
        return next;
      });
      if (params) onParametersChanged(params);
      showToast('success', `Fator NCM ${saved.ncmPrefix} salvo.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setSavingRowId(null);
    }
  };

  const handleDeleteFactor = async (factor: EmissionFactorEntityDto) => {
    setDeletingId(factor.id);
    try {
      await removerEmissionFactorBackend(factor.id);
      setDbFactors((prev) => prev.filter((f) => f.id !== factor.id));
      setDirtyFactorIds((prev) => {
        const next = new Set(prev);
        next.delete(factor.id);
        return next;
      });
      if (params) onParametersChanged(params);
      showToast('success', `Fator NCM ${factor.ncmPrefix} removido.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  // ===== 2. TRANSPORT FACTORS CRUD =====
  const updateTransportField = <
    K extends keyof TransportEmissionFactorEntityDto
  >(
    id: string,
    field: K,
    value: TransportEmissionFactorEntityDto[K]
  ) => {
    setTransportFactors((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t))
    );
    setDirtyTransportIds((prev) => new Set(prev).add(id));
  };

  const handleCreateTransport = async () => {
    if (!newTransport.code.trim() || !newTransport.description.trim()) {
      showToast('error', 'Informe o código e a descrição do transporte.');
      return;
    }
    setSavingRowId('new-transport');
    try {
      const created = await criarTransportFactorBackend(newTransport);
      setTransportFactors((prev) => [...prev, created]);
      setNewTransport(EMPTY_NEW_TRANSPORT);
      setShowAddTransport(false);
      if (params) onParametersChanged(params);
      showToast('success', `Fator de transporte ${created.code} adicionado.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setSavingRowId(null);
    }
  };

  const handleSaveSingleTransport = async (
    tf: TransportEmissionFactorEntityDto
  ) => {
    setSavingRowId(tf.id);
    try {
      const saved = await atualizarTransportFactorBackend(tf.id, tf);
      setTransportFactors((prev) =>
        prev.map((t) => (t.id === saved.id ? saved : t))
      );
      setDirtyTransportIds((prev) => {
        const next = new Set(prev);
        next.delete(saved.id);
        return next;
      });
      if (params) onParametersChanged(params);
      showToast('success', `Fator ${saved.code} salvo.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setSavingRowId(null);
    }
  };

  const handleDeleteTransport = async (
    tf: TransportEmissionFactorEntityDto
  ) => {
    setDeletingId(tf.id);
    try {
      await removerTransportFactorBackend(tf.id);
      setTransportFactors((prev) => prev.filter((t) => t.id !== tf.id));
      setDirtyTransportIds((prev) => {
        const next = new Set(prev);
        next.delete(tf.id);
        return next;
      });
      if (params) onParametersChanged(params);
      showToast('success', `Fator de transporte ${tf.code} removido.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  // ===== 3. STOP WORDS CRUD =====
  const handleAddStopWord = async () => {
    const trimmed = newStopWord.trim();
    if (!trimmed) return;
    setSavingRowId('new-stopword');
    try {
      const created = await criarStopWordBackend(trimmed);
      setStopWordEntities((prev) =>
        prev.some((s) => s.id === created.id || s.word === created.word)
          ? prev
          : [...prev, created]
      );
      setNewStopWord('');
      if (params) onParametersChanged(params);
      showToast('success', `StopWord "${created.word}" adicionada.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setSavingRowId(null);
    }
  };

  const handleDeleteStopWord = async (sw: AuditStopWordEntityDto) => {
    setDeletingId(sw.id);
    try {
      await removerStopWordBackend(sw.id);
      setStopWordEntities((prev) => prev.filter((s) => s.id !== sw.id));
      if (params) onParametersChanged(params);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateReceiver = async () => {
    if (!newReceiver.nome.trim() || !newReceiver.regiaoDoca.trim()) {
      showToast('error', 'Informe o nome e a cidade/região do receptor.');
      return;
    }
    setSavingRowId('new-receiver');
    try {
      const created = await criarReceptorSecundario(newReceiver);
      setReceivers((prev) => [...prev, created]);
      setNewReceiver({
        nome: '',
        tipo: 'ATACAREJO',
        lat: -23.5505,
        lng: -46.6333,
        regiaoDoca: '',
        endereco: '',
        capacidadeRecebimentoKg: 2500,
      });
      setShowAddReceiver(false);
      showToast('success', `Receptor "${created.nome}" cadastrado no mapa.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setSavingRowId(null);
    }
  };

  const handleDeleteReceiver = async (rec: ReceptorSecundarioDto) => {
    setDeletingId(rec.id);
    try {
      await removerReceptorSecundario(rec.id);
      setReceivers((prev) => prev.filter((r) => r.id !== rec.id));
      showToast('success', `Receptor "${rec.nome}" removido.`);
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  // ===== BOTÃO 1: SALVAR ALTERAÇÕES =====
  const handleSaveAll = async () => {
    if (!params) return;
    setSaving(true);
    setFeedback(null);
    try {
      const atualizado = await salvarParametrosSistema(params);

      const factorsToSave = dbFactors.filter((f) => dirtyFactorIds.has(f.id));
      for (const factor of factorsToSave) {
        const saved = await atualizarEmissionFactorBackend(factor.id, factor);
        setDbFactors((prev) =>
          prev.map((item) => (item.id === saved.id ? saved : item))
        );
      }

      const transportToSave = transportFactors.filter((t) =>
        dirtyTransportIds.has(t.id)
      );
      for (const tf of transportToSave) {
        const saved = await atualizarTransportFactorBackend(tf.id, tf);
        setTransportFactors((prev) =>
          prev.map((item) => (item.id === saved.id ? saved : item))
        );
      }

      setDirtyFactorIds(new Set());
      setDirtyTransportIds(new Set());
      onParametersChanged(atualizado);

      const totalSaved = factorsToSave.length + transportToSave.length;
      showToast(
        'success',
        totalSaved > 0
          ? `${totalSaved} fator(es) persistido(s) no banco e parâmetros atualizados.`
          : 'Parâmetros atualizados com sucesso.'
      );
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ===== BOTÃO 2: REPROCESSAR HISTÓRICO =====
  const handleConfirmReprocessHistory = async () => {
    setReprocessing(true);
    setFeedback(null);
    try {
      // Salva alterações pendentes antes de reprocessar o banco
      if (dirtyFactorIds.size > 0 || dirtyTransportIds.size > 0) {
        await handleSaveAll();
      }
      const res = await reprocessarHistoricoAuditoria();
      setConfirmReprocessOpen(false);
      if (params) onParametersChanged(params);
      showToast(
        'success',
        res.mensagem ||
          `${res.totalBlocosReprocessados} bloco(s) e ${res.totalItensRecalculados} item(ns) reprocessados.`
      );
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setReprocessing(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const padrao = await restaurarParametrosPadrao();
      const back = await obterParametrosBackend();
      setParams(padrao);
      setDbFactors(back.emissionFactors);
      setTransportFactors(back.transportEmissionFactors);
      setStopWordEntities(back.auditStopWordEntities);
      setDirtyFactorIds(new Set());
      setDirtyTransportIds(new Set());
      onParametersChanged(padrao);
      showToast('success', 'Parâmetros padrão locais restaurados.');
    } catch (err) {
      showToast('error', formatApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !params) {
    return (
      <StatePanel
        variant="loading"
        title="Carregando parâmetros e fatores..."
        description={
          isApiMode
            ? 'Consultando GET /api/v1/parameters.'
            : 'Carregando parâmetros locais.'
        }
      />
    );
  }

  const totalPendingChanges = dirtyFactorIds.size + dirtyTransportIds.size;

  return (
    <div className="space-y-6">
      {loadError && (
        <StatePanel
          variant="error"
          compact
          title="Erro ao carregar /api/v1/parameters"
          description={loadError}
          action={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadAll()}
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

      {feedback && (
        <StatePanel variant={feedback.type} compact title={feedback.text} />
      )}

      {/* Barra Superior com os 2 Botões Principais */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Parâmetros Científicos & Fatores de Emissão
              </h2>
              <Badge variant="sage">
                {isApiMode ? 'API /api/v1/parameters' : 'Mock Local'}
              </Badge>
              {totalPendingChanges > 0 && (
                <Badge variant="amber">
                  {totalPendingChanges} alteração(ões) pendente(s)
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Adicione, edite ou remova fatores de emissão, transporte,
              StopWords e parâmetros de cálculo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmReprocessOpen((v) => !v)}
              disabled={saving || reprocessing}
            >
              {reprocessing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <History className="h-3.5 w-3.5" />
              )}
              {reprocessing
                ? 'Reprocessando...'
                : 'Reprocessar Histórico'}
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleSaveAll()}
              disabled={saving || reprocessing}
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {saving ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </div>
        </div>

        {/* Aviso claro de confirmação para Reprocessar Histórico */}
        {confirmReprocessOpen && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Atenção: os dados de auditoria no banco serão recalculados e
                  atualizados novamente
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Todos os blocos de devolução já processados serão reavaliados
                  com os fatores de emissão, transporte e StopWords atuais,
                  sobrescrevendo os valores anteriores de CO2e, conciliação e
                  divergências no banco de dados.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                disabled={reprocessing}
                onClick={() => setConfirmReprocessOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={reprocessing}
                onClick={() => void handleConfirmReprocessHistory()}
              >
                {reprocessing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <History className="h-3.5 w-3.5" />
                )}
                Confirmar Reprocessamento
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* 1. Tabela emission_factors (CRUD completo) */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              1. Fatores de Emissão por NCM (emission_factors)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Edite qualquer campo, adicione novos NCMs ou remova registros.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAddFactor((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Fator NCM
          </Button>
        </div>

        {/* Formulário inline para novo Fator NCM */}
        {showAddFactor && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3 text-xs">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Novo Fator de Emissão por NCM
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              <input
                type="text"
                placeholder="Prefixo NCM (ex: 0702)"
                value={newFactor.ncmPrefix}
                onChange={(e) =>
                  setNewFactor({ ...newFactor, ncmPrefix: e.target.value })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
              />
              <input
                type="text"
                placeholder="Categoria"
                value={newFactor.categoryName}
                onChange={(e) =>
                  setNewFactor({ ...newFactor, categoryName: e.target.value })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
              />
              <input
                type="number"
                step="0.05"
                placeholder="Produção"
                value={newFactor.productionCo2ePerKg}
                onChange={(e) =>
                  setNewFactor({
                    ...newFactor,
                    productionCo2ePerKg: Number(e.target.value),
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
              />
              <input
                type="number"
                step="0.02"
                placeholder="Aterro"
                value={newFactor.landfillCo2ePerKg}
                onChange={(e) =>
                  setNewFactor({
                    ...newFactor,
                    landfillCo2ePerKg: Number(e.target.value),
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Compost."
                value={newFactor.compostingCo2ePerKg}
                onChange={(e) =>
                  setNewFactor({
                    ...newFactor,
                    compostingCo2ePerKg: Number(e.target.value),
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
              />
              <input
                type="number"
                step="0.5"
                placeholder="Peso Cx (kg)"
                value={newFactor.averageWeightPerBoxKg ?? ''}
                onChange={(e) =>
                  setNewFactor({
                    ...newFactor,
                    averageWeightPerBoxKg: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
              />
              <input
                type="text"
                placeholder="Fonte"
                value={newFactor.sourceReference}
                onChange={(e) =>
                  setNewFactor({
                    ...newFactor,
                    sourceReference: e.target.value,
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newFactor.requiresRefrigeration}
                  onChange={(e) =>
                    setNewFactor({
                      ...newFactor,
                      requiresRefrigeration: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
                Requer refrigeração
              </label>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowAddFactor(false);
                    setNewFactor(EMPTY_NEW_FACTOR);
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={savingRowId === 'new-factor'}
                  onClick={() => void handleCreateFactor()}
                >
                  {savingRowId === 'new-factor' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Salvar Novo Fator
                </Button>
              </div>
            </div>
          </div>
        )}

        {dbFactors.length === 0 ? (
          <StatePanel
            variant="empty"
            title="Nenhum fator de emissão cadastrado"
            description="Clique em Adicionar Fator NCM acima para criar o primeiro."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3">NCM / Categoria</th>
                  <th className="py-2.5 px-3">Produção (kgCO2e/kg)</th>
                  <th className="py-2.5 px-3">Aterro (kgCO2e/kg)</th>
                  <th className="py-2.5 px-3">Compostagem</th>
                  <th className="py-2.5 px-3">Peso Caixa (kg)</th>
                  <th className="py-2.5 px-3">Frio</th>
                  <th className="py-2.5 px-3">Fonte Bibliográfica</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dbFactors.map((item) => {
                  const isDirty = dirtyFactorIds.has(item.id);
                  const isSavingRow = savingRowId === item.id;
                  const isDeletingRow = deletingId === item.id;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-2.5 px-3 min-w-[180px] space-y-1">
                        <input
                          type="text"
                          value={item.ncmPrefix}
                          onChange={(e) =>
                            updateDbFactorField(
                              item.id,
                              'ncmPrefix',
                              e.target.value
                            )
                          }
                          aria-label={`Prefixo NCM ${item.ncmPrefix}`}
                          className="w-28 h-7 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono font-bold text-xs text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={item.categoryName}
                          onChange={(e) =>
                            updateDbFactorField(
                              item.id,
                              'categoryName',
                              e.target.value
                            )
                          }
                          aria-label={`Categoria do NCM ${item.ncmPrefix}`}
                          className="w-full h-7 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 text-[11px] text-slate-700 dark:text-slate-300"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.05"
                          min={0}
                          max={500}
                          value={item.productionCo2ePerKg}
                          onChange={(e) =>
                            updateDbFactorField(
                              item.id,
                              'productionCo2ePerKg',
                              Number(e.target.value)
                            )
                          }
                          className="w-20 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.02"
                          min={0}
                          max={100}
                          value={item.landfillCo2ePerKg}
                          onChange={(e) =>
                            updateDbFactorField(
                              item.id,
                              'landfillCo2ePerKg',
                              Number(e.target.value)
                            )
                          }
                          className="w-20 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          max={100}
                          value={item.compostingCo2ePerKg}
                          onChange={(e) =>
                            updateDbFactorField(
                              item.id,
                              'compostingCo2ePerKg',
                              Number(e.target.value)
                            )
                          }
                          className="w-20 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          step="0.5"
                          min={0.1}
                          max={2000}
                          value={item.averageWeightPerBoxKg ?? ''}
                          placeholder="—"
                          onChange={(e) =>
                            updateDbFactorField(
                              item.id,
                              'averageWeightPerBoxKg',
                              e.target.value
                                ? Number(e.target.value)
                                : undefined
                            )
                          }
                          className="w-20 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={item.requiresRefrigeration}
                          onChange={(e) =>
                            updateDbFactorField(
                              item.id,
                              'requiresRefrigeration',
                              e.target.checked
                            )
                          }
                          aria-label={`Requer refrigeração para ${item.ncmPrefix}`}
                          className="h-4 w-4 accent-emerald-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3 min-w-[180px]">
                        <input
                          type="text"
                          value={item.sourceReference}
                          onChange={(e) =>
                            updateDbFactorField(
                              item.id,
                              'sourceReference',
                              e.target.value
                            )
                          }
                          className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-700 dark:text-slate-200"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant={isDirty ? 'primary' : 'outline'}
                            size="sm"
                            disabled={isSavingRow || isDeletingRow}
                            onClick={() => void handleSaveSingleFactor(item)}
                          >
                            {isSavingRow ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            Salvar
                          </Button>
                          <button
                            type="button"
                            disabled={isDeletingRow || isSavingRow}
                            onClick={() => void handleDeleteFactor(item)}
                            aria-label={`Remover fator ${item.ncmPrefix}`}
                            title="Remover fator"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-crimson-600 hover:border-crimson-300 dark:hover:text-red-400 cursor-pointer disabled:opacity-50"
                          >
                            {isDeletingRow ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 2. Fatores de Transporte & StopWords (CRUD completo) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              2. Fatores de Transporte (transport_emission_factors)
            </h3>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAddTransport((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </Button>
          </div>

          {showAddTransport && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Código (ex: ELECTRIC_VAN)"
                  value={newTransport.code}
                  onChange={(e) =>
                    setNewTransport({ ...newTransport, code: e.target.value })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="kgCO2e/t.km"
                  value={newTransport.co2ePerTonKm}
                  onChange={(e) =>
                    setNewTransport({
                      ...newTransport,
                      co2ePerTonKm: Number(e.target.value),
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
                />
                <input
                  type="text"
                  placeholder="Descrição"
                  value={newTransport.description}
                  onChange={(e) =>
                    setNewTransport({
                      ...newTransport,
                      description: e.target.value,
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Fonte"
                  value={newTransport.sourceReference}
                  onChange={(e) =>
                    setNewTransport({
                      ...newTransport,
                      sourceReference: e.target.value,
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowAddTransport(false);
                    setNewTransport(EMPTY_NEW_TRANSPORT);
                  }}
                >
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={savingRowId === 'new-transport'}
                  onClick={() => void handleCreateTransport()}
                >
                  Salvar
                </Button>
              </div>
            </div>
          )}

          {transportFactors.length === 0 ? (
            <StatePanel
              variant="empty"
              compact
              title="Nenhum fator de transporte cadastrado"
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {transportFactors.map((tf) => {
                const isDirty = dirtyTransportIds.has(tf.id);
                const isSavingRow = savingRowId === tf.id;
                const isDeletingRow = deletingId === tf.id;
                return (
                  <div key={tf.id} className="p-3 space-y-2 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={tf.code}
                        onChange={(e) =>
                          updateTransportField(tf.id, 'code', e.target.value)
                        }
                        aria-label="Código transporte"
                        className="sm:col-span-4 h-8 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono font-semibold text-[11px]"
                      />
                      <input
                        type="text"
                        value={tf.description}
                        onChange={(e) =>
                          updateTransportField(
                            tf.id,
                            'description',
                            e.target.value
                          )
                        }
                        aria-label="Descrição transporte"
                        className="sm:col-span-5 h-8 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={tf.co2ePerTonKm}
                        onChange={(e) =>
                          updateTransportField(
                            tf.id,
                            'co2ePerTonKm',
                            Number(e.target.value)
                          )
                        }
                        aria-label="Fator kgCO2e/t.km"
                        className="sm:col-span-3 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                        <input
                          type="text"
                          value={tf.sourceReference}
                          onChange={(e) =>
                            updateTransportField(
                              tf.id,
                              'sourceReference',
                              e.target.value
                            )
                          }
                          placeholder="Fonte bibliográfica"
                          className="flex-1 h-7 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 text-[11px] text-slate-500 dark:text-slate-400"
                        />
                        <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={tf.active}
                            onChange={(e) =>
                              updateTransportField(
                                tf.id,
                                'active',
                                e.target.checked
                              )
                            }
                            className="h-3.5 w-3.5 accent-emerald-600"
                          />
                          Ativo
                        </label>
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          variant={isDirty ? 'primary' : 'outline'}
                          size="sm"
                          disabled={isSavingRow || isDeletingRow}
                          onClick={() => void handleSaveSingleTransport(tf)}
                        >
                          {isSavingRow ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          Salvar
                        </Button>
                        <button
                          type="button"
                          disabled={isDeletingRow || isSavingRow}
                          onClick={() => void handleDeleteTransport(tf)}
                          aria-label={`Remover fator ${tf.code}`}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-crimson-600 hover:border-crimson-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Database className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            3. StopWords Fiscais (audit_stop_words)
          </h3>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newStopWord}
              onChange={(e) => setNewStopWord(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAddStopWord();
                }
              }}
              placeholder="Adicionar nova StopWord (ex: CX, KG, EMBALAGEM)..."
              className="flex-1 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
            />
            <Button
              variant="outline"
              size="sm"
              disabled={!newStopWord.trim() || savingRowId === 'new-stopword'}
              onClick={() => void handleAddStopWord()}
            >
              {savingRowId === 'new-stopword' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Adicionar
            </Button>
          </div>

          {stopWordEntities.length === 0 ? (
            <StatePanel
              variant="empty"
              compact
              title="Nenhuma StopWord cadastrada"
            />
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {stopWordEntities.map((sw) => (
                <span
                  key={sw.id}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                >
                  {sw.word}
                  <button
                    type="button"
                    disabled={deletingId === sw.id}
                    onClick={() => void handleDeleteStopWord(sw)}
                    aria-label={`Remover StopWord ${sw.word}`}
                    className="text-slate-400 hover:text-crimson-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 4. Receptores Secundários do Mapa (secondary_receivers) */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              4. Receptores Secundários do Mapa (secondary_receivers)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Atacarejos, cozinhas industriais, bancos de alimentos e pátios de
              compostagem usados na isócrona Q10 = 2 ({receivers.length}{' '}
              ativos).
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowAddReceiver((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Receptor
          </Button>
        </div>

        {showAddReceiver && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                placeholder="Nome do receptor"
                value={newReceiver.nome}
                onChange={(e) =>
                  setNewReceiver({ ...newReceiver, nome: e.target.value })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs"
              />
              <select
                value={newReceiver.tipo}
                onChange={(e) =>
                  setNewReceiver({
                    ...newReceiver,
                    tipo: e.target.value as ReceptorSecundarioDto['tipo'],
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
              >
                <option value="ATACAREJO">Atacarejo / Revenda</option>
                <option value="COZINHA">Cozinha Industrial</option>
                <option value="BANCO_ALIMENTOS">Banco de Alimentos</option>
                <option value="COMPOSTAGEM">Compostagem</option>
              </select>
              <input
                type="text"
                placeholder="Cidade - UF (ex: Curitiba - PR)"
                value={newReceiver.regiaoDoca}
                onChange={(e) =>
                  setNewReceiver({ ...newReceiver, regiaoDoca: e.target.value })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs"
              />
              <input
                type="number"
                placeholder="Capacidade (kg)"
                value={newReceiver.capacidadeRecebimentoKg}
                onChange={(e) =>
                  setNewReceiver({
                    ...newReceiver,
                    capacidadeRecebimentoKg: Number(e.target.value),
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-mono text-xs"
              />
              <input
                type="text"
                placeholder="Endereço completo"
                value={newReceiver.endereco}
                onChange={(e) =>
                  setNewReceiver({ ...newReceiver, endereco: e.target.value })
                }
                className="sm:col-span-2 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs"
              />
              <input
                type="number"
                step="0.0001"
                placeholder="Latitude"
                value={newReceiver.lat}
                onChange={(e) =>
                  setNewReceiver({
                    ...newReceiver,
                    lat: Number(e.target.value),
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-mono text-xs"
              />
              <input
                type="number"
                step="0.0001"
                placeholder="Longitude"
                value={newReceiver.lng}
                onChange={(e) =>
                  setNewReceiver({
                    ...newReceiver,
                    lng: Number(e.target.value),
                  })
                }
                className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-mono text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAddReceiver(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={savingRowId === 'new-receiver'}
                onClick={() => void handleCreateReceiver()}
              >
                {savingRowId === 'new-receiver' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Cadastrar Receptor
              </Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
          {receivers.map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-start justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {rec.nome}
                  </span>
                  <Badge variant="slate" className="text-[10px] py-0">
                    {rec.tipo}
                  </Badge>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {rec.regiaoDoca} • {rec.endereco}
                </div>
                <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                  {rec.capacidadeRecebimentoKg} kg • ({rec.lat.toFixed(4)},{' '}
                  {rec.lng.toFixed(4)})
                </div>
              </div>
              <button
                type="button"
                disabled={deletingId === rec.id}
                onClick={() => void handleDeleteReceiver(rec)}
                aria-label={`Remover receptor ${rec.nome}`}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-crimson-600 hover:border-crimson-300 cursor-pointer shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </Card>

      {/* 5. Seção Recolhível: Parâmetros de Cálculo, GWP, Velocidade Isócrona e Pesos R01–R12 */}
      <CollapsibleSection
        title="Parâmetros de Cálculo, GWP (IPCC), Velocidade da Isócrona e Pesos R01–R12"
        subtitle="Ajuste diesel/metano, versão GWP, velocidade média da isócrona, pesos do score de integridade e percentuais de recuperação."
        badge={<Badge variant="slate">Persistido no Banco</Badge>}
        defaultOpen={false}
      >
        <div className="space-y-5 pt-2">
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => void handleRestoreDefaults()}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar Padrão
            </Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3 text-xs">
              <h4 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                Diesel, Metano, GWP e Velocidade Média
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Diesel Refrigerado
                </span>
                <input
                  type="number"
                  step="0.005"
                  value={params.dieselRefrigeradoKgCo2ePorTkm.valor}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      dieselRefrigeradoKgCo2ePorTkm: {
                        ...params.dieselRefrigeradoKgCo2ePorTkm,
                        valor: Number(e.target.value),
                      },
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-mono text-xs"
                />
                <input
                  type="text"
                  value={params.dieselRefrigeradoKgCo2ePorTkm.fonte}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      dieselRefrigeradoKgCo2ePorTkm: {
                        ...params.dieselRefrigeradoKgCo2ePorTkm,
                        fonte: e.target.value,
                      },
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-[11px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Metano Aterro
                </span>
                <input
                  type="number"
                  step="0.02"
                  value={params.fatorMetanoAterroKgCo2ePorKg.valor}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      fatorMetanoAterroKgCo2ePorKg: {
                        ...params.fatorMetanoAterroKgCo2ePorKg,
                        valor: Number(e.target.value),
                      },
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-mono text-xs"
                />
                <input
                  type="text"
                  value={params.fatorMetanoAterroKgCo2ePorKg.fonte}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      fatorMetanoAterroKgCo2ePorKg: {
                        ...params.fatorMetanoAterroKgCo2ePorKg,
                        fonte: e.target.value,
                      },
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-[11px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Versão GWP (IPCC)
                </span>
                <select
                  value={params.gwpVersion}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      gwpVersion: e.target
                        .value as ParametrosSistema['gwpVersion'],
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
                >
                  <option value="IPCC AR6 (GWP-100: CH4 = 27.9)">
                    IPCC AR6 (CH4 = 27.9)
                  </option>
                  <option value="IPCC AR5 (GWP-100: CH4 = 28.0)">
                    IPCC AR5 (CH4 = 28.0)
                  </option>
                </select>
                <input
                  type="text"
                  value={params.gwpFonte}
                  onChange={(e) =>
                    setParams({ ...params, gwpFonte: e.target.value })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-[11px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Velocidade Isócrona (km/h)
                </span>
                <input
                  type="number"
                  step="1"
                  value={params.velocidadeMediaUrbanaKmh.valor}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      velocidadeMediaUrbanaKmh: {
                        ...params.velocidadeMediaUrbanaKmh,
                        valor: Number(e.target.value),
                      },
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-mono text-xs"
                />
                <input
                  type="text"
                  value={params.velocidadeMediaUrbanaKmh.fonte}
                  onChange={(e) =>
                    setParams({
                      ...params,
                      velocidadeMediaUrbanaKmh: {
                        ...params.velocidadeMediaUrbanaKmh,
                        fonte: e.target.value,
                      },
                    })
                  }
                  className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-[11px]"
                />
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                Pesos do Score (R01–R12) e Recuperação
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(
                  [
                    ['CRITICA', 'Crítica (-pts)'],
                    ['ALTA', 'Alta (-pts)'],
                    ['MEDIA', 'Média (-pts)'],
                    ['BAIXA', 'Baixa (-pts)'],
                  ] as const
                ).map(([key, label]) => (
                  <div
                    key={key}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 bg-slate-50 dark:bg-slate-800/60"
                  >
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      {label}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={params.pesosScore[key]}
                      onChange={(e) =>
                        setParams({
                          ...params,
                          pesosScore: {
                            ...params.pesosScore,
                            [key]: Number(e.target.value),
                          },
                        })
                      }
                      className="mt-1 w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 font-mono text-xs font-bold"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block mb-1">
                    % Recuperação Revenda
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={95}
                    value={
                      params.recuperacaoDestinoPct.REDIRECT_DISCOUNT.valorPct
                    }
                    onChange={(e) =>
                      setParams({
                        ...params,
                        recuperacaoDestinoPct: {
                          ...params.recuperacaoDestinoPct,
                          REDIRECT_DISCOUNT: {
                            ...params.recuperacaoDestinoPct.REDIRECT_DISCOUNT,
                            valorPct: Number(e.target.value),
                          },
                        },
                      })
                    }
                    className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block mb-1">
                    % Abatimento CH4 Compostagem
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={
                      params.recuperacaoDestinoPct.COMPOSTING.abateMetanoPct
                    }
                    onChange={(e) =>
                      setParams({
                        ...params,
                        recuperacaoDestinoPct: {
                          ...params.recuperacaoDestinoPct,
                          COMPOSTING: {
                            ...params.recuperacaoDestinoPct.COMPOSTING,
                            abateMetanoPct: Number(e.target.value),
                          },
                        },
                      })
                    }
                    className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
};
