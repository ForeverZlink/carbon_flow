import React, { useState, useEffect } from 'react';
import {
  RotateCcw,
  Save,
  CheckCircle2,
  BookOpen,
  Sliders,
  Database,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { ParametrosSistema } from '@/types/carbon';
import {
  obterParametrosSistema,
  restaurarParametrosPadrao,
  salvarParametrosSistema,
  obterParametrosBackend,
  atualizarEmissionFactorBackend,
} from '@/api/carbonApi';
import { EmissionFactorEntityDto } from '@/types/efEntities';

interface ParametersViewProps {
  onParametersChanged: (novos: ParametrosSistema) => void;
}

export const ParametersView: React.FC<ParametersViewProps> = ({
  onParametersChanged,
}) => {
  const [params, setParams] = useState<ParametrosSistema | null>(null);
  const [dbFactors, setDbFactors] = useState<EmissionFactorEntityDto[]>([]);
  const [stopWords, setStopWords] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    void Promise.all([
      obterParametrosSistema(),
      obterParametrosBackend(),
    ]).then(([sis, back]) => {
      setParams(sis);
      setDbFactors(back.emissionFactors);
      setStopWords(back.auditStopWords);
    });
  }, []);

  if (!params) {
    return (
      <Card className="p-10 text-center text-xs text-slate-400">
        Carregando parâmetros científicos e fatores de emissão...
      </Card>
    );
  }

  const handleSave = async () => {
    setSaving(true);
    try {
      const atualizado = await salvarParametrosSistema(params);
      if (dbFactors[0]) {
        await atualizarEmissionFactorBackend(dbFactors[0].id, dbFactors[0]);
      }
      onParametersChanged(atualizado);
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDefaults = async () => {
    setSaving(true);
    try {
      const padrao = await restaurarParametrosPadrao();
      const back = await obterParametrosBackend();
      setParams(padrao);
      setDbFactors(back.emissionFactors);
      onParametersChanged(padrao);
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <Card className="p-5 border-slate-200 bg-white shadow-none flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Parâmetros Científicos, Fatores NCM e Pesos de Score (/api/v1/parameters)
            </h2>
            <Badge variant="sage">IMemoryCache Sincronizado</Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Qualquer alteração recalcula imediatamente os KPIs de carbono,
            vida útil ($Q_{10}=2$), isócrona e scores de integridade fiscal.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {savedFeedback && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Recalculado em tempo real!
            </span>
          )}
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
            onClick={() => void handleSave()}
            disabled={saving}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Aplicando...' : 'Salvar e Recalcular KPIs'}
          </Button>
        </div>
      </Card>

      {/* 1. Tabela Editável de Fatores por NCM (Produção, Vida Útil Base, Temp Ref, Preço Ref e Fonte) */}
      <Card className="p-6 border-slate-200 bg-white shadow-none space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-emerald-700" />
              1. Fatores de Emissão por NCM, Vida Útil Base ($Q_{10}=2$) e Preço de Referência
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tabela <code className="font-mono">emission_factors</code> — cada
              fator exige referência bibliográfica auditável.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-3">NCM / Produto</th>
                <th className="py-2.5 px-3">Produção (kgCO2e/kg)</th>
                <th className="py-2.5 px-3">Vida Útil Base (h)</th>
                <th className="py-2.5 px-3">Temp. Ref (°C)</th>
                <th className="py-2.5 px-3">Preço Ref (R$/kg)</th>
                <th className="py-2.5 px-3">Fonte Bibliográfica (Obrigatória)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {params.fatoresNcm.map((item, idx) => (
                <tr key={item.ncm} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3">
                    <div className="font-mono font-bold text-slate-900">
                      {item.ncm}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.produto}
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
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
                      className="w-24 h-8 rounded border border-slate-300 px-2 font-mono text-xs text-slate-900"
                    />
                  </td>

                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      step="1"
                      value={item.vidaUtilBaseHoras}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setParams((prev) => {
                          if (!prev) return prev;
                          const copia = [...prev.fatoresNcm];
                          copia[idx] = {
                            ...copia[idx],
                            vidaUtilBaseHoras: val,
                          };
                          return { ...prev, fatoresNcm: copia };
                        });
                      }}
                      className="w-20 h-8 rounded border border-slate-300 px-2 font-mono text-xs text-slate-900"
                    />
                  </td>

                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      step="0.5"
                      value={item.tempReferenciaC}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setParams((prev) => {
                          if (!prev) return prev;
                          const copia = [...prev.fatoresNcm];
                          copia[idx] = {
                            ...copia[idx],
                            tempReferenciaC: val,
                          };
                          return { ...prev, fatoresNcm: copia };
                        });
                      }}
                      className="w-20 h-8 rounded border border-slate-300 px-2 font-mono text-xs text-slate-900"
                    />
                  </td>

                  <td className="py-2.5 px-3">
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
                      className="w-24 h-8 rounded border border-slate-300 px-2 font-mono text-xs text-slate-900"
                    />
                  </td>

                  <td className="py-2.5 px-3 min-w-[260px]">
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
                      className="w-full h-8 rounded border border-slate-300 px-2.5 text-xs text-slate-700"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 2. Fatores de Transporte, Metano, GWP, Velocidade Média e Pesos de Score */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 border-slate-200 bg-white shadow-none space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Sliders className="h-4 w-4 text-emerald-700" />
            2. Diesel Refrigerado, Metano, GWP e Velocidade Média
          </h3>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
              <span className="font-medium text-slate-700">
                Diesel Refrigerado (kgCO2e/t.km)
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
                className="h-8 rounded border border-slate-300 px-2.5 font-mono text-xs"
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
                className="h-8 rounded border border-slate-300 px-2 text-[11px] text-slate-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
              <span className="font-medium text-slate-700">
                Metano Aterro (kgCO2e/kg)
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
                className="h-8 rounded border border-slate-300 px-2.5 font-mono text-xs"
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
                className="h-8 rounded border border-slate-300 px-2 text-[11px] text-slate-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
              <span className="font-medium text-slate-700">
                Versão de GWP (IPCC)
              </span>
              <select
                value={params.gwpVersion}
                onChange={(e) =>
                  setParams({
                    ...params,
                    gwpVersion: e.target.value as ParametrosSistema['gwpVersion'],
                  })
                }
                className="h-8 rounded border border-slate-300 px-2 text-xs bg-white"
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
                className="h-8 rounded border border-slate-300 px-2 text-[11px] text-slate-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
              <span className="font-medium text-slate-700">
                Velocidade Média Isócrona (km/h)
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
                className="h-8 rounded border border-slate-300 px-2.5 font-mono text-xs"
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
                className="h-8 rounded border border-slate-300 px-2 text-[11px] text-slate-600"
              />
            </div>
          </div>
        </Card>

        {/* Pesos de Score de Integridade & Recuperação por Destino */}
        <Card className="p-6 border-slate-200 bg-white shadow-none space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Database className="h-4 w-4 text-emerald-700" />
            3. Pesos do Score de Integridade (R01–R12) e % de Recuperação
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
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
                className="rounded-xl border border-slate-200 p-2.5 bg-slate-50"
              >
                <span className="text-[11px] text-slate-500 block">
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
                  className="mt-1 w-full h-8 rounded border border-slate-300 bg-white px-2 font-mono text-xs font-bold text-slate-900"
                />
              </div>
            ))}
          </div>

          <div className="space-y-2 text-xs pt-1">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-slate-600 block mb-1">
                  % Recuperação Revenda c/ Desconto
                </span>
                <input
                  type="number"
                  min={10}
                  max={95}
                  value={params.recuperacaoDestinoPct.REDIRECT_DISCOUNT.valorPct}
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
                  className="w-full h-8 rounded border border-slate-300 px-2.5 font-mono text-xs"
                />
              </div>
              <div>
                <span className="text-slate-600 block mb-1">
                  % Abatimento Metano na Compostagem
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
                  className="w-full h-8 rounded border border-slate-300 px-2.5 font-mono text-xs"
                />
              </div>
            </div>

            {stopWords.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[11px] text-slate-500 block mb-1">
                  StopWords Fiscais Ativas (<code className="font-mono">audit_stop_words</code>):
                </span>
                <div className="flex flex-wrap gap-1">
                  {stopWords.map((w) => (
                    <span
                      key={w}
                      className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] text-slate-700"
                    >
                      {w}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

