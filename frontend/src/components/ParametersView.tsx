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
  atualizarEmissionFactorBackend,
  getApiSourceMode,
  setApiSourceMode,
  carbonEventBus,
  formatApiErrorMessage,
} from '@/api/carbonApi';
import {
  EmissionFactorEntityDto,
  TransportEmissionFactorEntityDto,
} from '@/types/efEntities';

interface ParametersViewProps {
  onParametersChanged: (novos: ParametrosSistema) => void;
}

export const ParametersView: React.FC<ParametersViewProps> = ({
  onParametersChanged,
}) => {
  const [params, setParams] = useState<ParametrosSistema | null>(null);
  const [dbFactors, setDbFactors] = useState<EmissionFactorEntityDto[]>([]);
  const [dirtyFactorIds, setDirtyFactorIds] = useState<Set<string>>(new Set());
  const [transportFactors, setTransportFactors] = useState<
    TransportEmissionFactorEntityDto[]
  >([]);
  const [stopWords, setStopWords] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingRowId, setSavingRowId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isApiMode = getApiSourceMode() === 'API';

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [sis, back] = await Promise.all([
        obterParametrosSistema(),
        obterParametrosBackend(),
      ]);
      setParams(sis);
      setDbFactors(back.emissionFactors);
      setTransportFactors(back.transportEmissionFactors);
      setStopWords(back.auditStopWords);
      setDirtyFactorIds(new Set());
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
      setFeedback({
        type: 'success',
        text: `Fator NCM ${saved.ncmPrefix} salvo com sucesso.`,
      });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback({ type: 'error', text: formatApiErrorMessage(err) });
    } finally {
      setSavingRowId(null);
    }
  };

  const handleSaveAll = async () => {
    if (!params) return;
    setSaving(true);
    setFeedback(null);
    try {
      const atualizado = await salvarParametrosSistema(params);

      // Persiste na API todos os fatores modificados na tabela emission_factors
      const factorsToSave = dbFactors.filter((f) => dirtyFactorIds.has(f.id));
      for (const factor of factorsToSave) {
        const saved = await atualizarEmissionFactorBackend(factor.id, factor);
        setDbFactors((prev) =>
          prev.map((item) => (item.id === saved.id ? saved : item))
        );
      }
      setDirtyFactorIds(new Set());
      onParametersChanged(atualizado);
      setFeedback({
        type: 'success',
        text:
          factorsToSave.length > 0
            ? `${factorsToSave.length} fator(es) persistido(s) e KPIs recalculados.`
            : 'Parâmetros atualizados e KPIs recalculados.',
      });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback({ type: 'error', text: formatApiErrorMessage(err) });
    } finally {
      setSaving(false);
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
      setStopWords(back.auditStopWords);
      setDirtyFactorIds(new Set());
      onParametersChanged(padrao);
      setFeedback({
        type: 'success',
        text: 'Parâmetros padrão restaurados.',
      });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setFeedback({ type: 'error', text: formatApiErrorMessage(err) });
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

      {/* Barra Superior */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Parâmetros Científicos & Fatores de Emissão
            </h2>
            <Badge variant="sage">
              {isApiMode ? 'API /api/v1/parameters' : 'Mock Local'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Edite os fatores da tabela{' '}
            <code className="font-mono">emission_factors</code> e preferências
            de cálculo com atualização imediata.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleRestoreDefaults()}
            disabled={saving}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Padrão
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleSaveAll()}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {saving ? 'Salvando...' : 'Salvar e Recalcular'}
          </Button>
        </div>
      </Card>

      {/* 1. Tabela real emission_factors (GET /parameters & PUT /parameters/emission-factors/{id}) */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              1. Fatores de Emissão por NCM (emission_factors)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Cada linha persiste diretamente via{' '}
              <code className="font-mono">
                PUT /api/v1/parameters/emission-factors/{'{id}'}
              </code>
              .
            </p>
          </div>
          {dirtyFactorIds.size > 0 && (
            <Badge variant="amber">
              {dirtyFactorIds.size} alteração(ões) pendente(s)
            </Badge>
          )}
        </div>

        {dbFactors.length === 0 ? (
          <StatePanel
            variant="empty"
            title="Nenhum fator de emissão cadastrado no banco"
            description="A tabela emission_factors retornou vazia na API."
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
                  <th className="py-2.5 px-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dbFactors.map((item) => {
                  const isDirty = dirtyFactorIds.has(item.id);
                  const isSavingRow = savingRowId === item.id;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-2.5 px-3 min-w-[170px]">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {item.ncmPrefix}
                        </div>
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
                          className="mt-1 w-full h-7 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 text-[11px] text-slate-700 dark:text-slate-300"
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
                              e.target.value ? Number(e.target.value) : undefined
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
                      <td className="py-2.5 px-3 min-w-[200px]">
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
                      <td className="py-2.5 px-3 text-right">
                        <Button
                          variant={isDirty ? 'primary' : 'outline'}
                          size="sm"
                          disabled={isSavingRow}
                          onClick={() => void handleSaveSingleFactor(item)}
                        >
                          {isSavingRow ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Salvar
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 2. Fatores de Transporte & StopWords (do Back-end) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Truck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            2. Fatores de Transporte (transport_emission_factors)
          </h3>

          {transportFactors.length === 0 ? (
            <StatePanel
              variant="empty"
              compact
              title="Nenhum fator de transporte retornado pela API"
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {transportFactors.map((tf) => (
                <div
                  key={tf.id}
                  className="p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {tf.description}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {tf.code} • {tf.sourceReference}
                    </div>
                  </div>
                  <Badge variant="sage" className="font-mono shrink-0">
                    {tf.co2ePerTonKm} kgCO2e/t.km
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Database className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            3. StopWords Fiscais (audit_stop_words)
          </h3>
          {stopWords.length === 0 ? (
            <StatePanel
              variant="empty"
              compact
              title="Nenhuma StopWord cadastrada"
            />
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {stopWords.map((w) => (
                <span
                  key={w}
                  className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                >
                  {w}
                </span>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 3. Seção Recolhível: Parâmetros de Simulação Local, Vida Útil Q10, GWP e Pesos de Score */}
      <CollapsibleSection
        title="Parâmetros de Simulação Local, Vida Útil (Q10 = 2), GWP e Pesos de Score"
        subtitle="Ajuste vida útil base, preços de referência, diesel/metano local, GWP (AR6/AR5), velocidade da isócrona e pesos R01–R12."
        badge={<Badge variant="slate">Recálculo instantâneo</Badge>}
        defaultOpen={!isApiMode}
      >
        <div className="space-y-6 pt-2">
          {/* Tabela local de Vida Útil Q10 e Preço Ref por NCM */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3">NCM / Produto</th>
                  <th className="py-2.5 px-3">Produção (kgCO2e/kg)</th>
                  <th className="py-2.5 px-3">Vida Útil Base (h)</th>
                  <th className="py-2.5 px-3">Temp. Ref (°C)</th>
                  <th className="py-2.5 px-3">Preço Ref (R$/kg)</th>
                  <th className="py-2.5 px-3">Fonte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {params.fatoresNcm.map((item, idx) => (
                  <tr key={item.ncm}>
                    <td className="py-2 px-3">
                      <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {item.ncm}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.produto}
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="0.05"
                        value={item.fatorProducaoKgCo2ePorKg}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setParams((prev) => {
                            if (!prev) return prev;
                            const copia = [...prev.fatoresNcm];
                            copia[idx] = {
                              ...copia[idx],
                              fatorProducaoKgCo2ePorKg: val,
                            };
                            return { ...prev, fatoresNcm: copia };
                          });
                        }}
                        className="w-20 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="1"
                        value={item.vidaUtilBaseHoras}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setParams((prev) => {
                            if (!prev) return prev;
                            const copia = [...prev.fatoresNcm];
                            copia[idx] = { ...copia[idx], vidaUtilBaseHoras: val };
                            return { ...prev, fatoresNcm: copia };
                          });
                        }}
                        className="w-20 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="0.5"
                        value={item.tempReferenciaC}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setParams((prev) => {
                            if (!prev) return prev;
                            const copia = [...prev.fatoresNcm];
                            copia[idx] = { ...copia[idx], tempReferenciaC: val };
                            return { ...prev, fatoresNcm: copia };
                          });
                        }}
                        className="w-20 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="0.5"
                        value={item.precoReferenciaBrlKg}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setParams((prev) => {
                            if (!prev) return prev;
                            const copia = [...prev.fatoresNcm];
                            copia[idx] = {
                              ...copia[idx],
                              precoReferenciaBrlKg: val,
                            };
                            return { ...prev, fatoresNcm: copia };
                          });
                        }}
                        className="w-20 h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 font-mono text-xs"
                      />
                    </td>
                    <td className="py-2 px-3 min-w-[200px]">
                      <input
                        type="text"
                        value={item.fonte}
                        onChange={(e) => {
                          const val = e.target.value;
                          setParams((prev) => {
                            if (!prev) return prev;
                            const copia = [...prev.fatoresNcm];
                            copia[idx] = { ...copia[idx], fonte: val };
                            return { ...prev, fatoresNcm: copia };
                          });
                        }}
                        className="w-full h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
