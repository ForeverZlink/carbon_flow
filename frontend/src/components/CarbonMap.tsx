import React, { useState, useMemo, useEffect } from 'react';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polygon,
  Polyline,
  Tooltip as LeafletTooltip,
  useMap,
} from 'react-leaflet';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Layers,
  Navigation,
  Clock,
  Thermometer,
  Store,
  Utensils,
  HeartHandshake,
  Sprout,
  Loader2,
  AlertCircle,
  MessageCircle,
  FileCheck2,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import {
  LegalActionModal,
  LegalActionPayload,
  buildLei14016Payload,
} from '@/components/LegalActionModal';
import {
  NoteAutocomplete,
  AutocompleteOption,
} from '@/components/ui/NoteAutocomplete';
import { HEADQUARTERS_PLANT } from '@/data/mockCarbonData';
import { HeadquartersMapNode } from '@/lib/apiAdapters';
import {
  ReceptorAlcancavel,
  SupplierNode,
  TipoReceptor,
} from '@/types/carbon';
import {
  obterParametrosSincrono,
  obterIsocronaEReceptores,
  IsochroneMapResult,
  carbonEventBus,
  getApiSourceMode,
  formatApiErrorMessage,
} from '@/api/carbonApi';
import { RECEPTORES_MOCK } from '@/mocks/receptoresMock';
import { filtrarReceptoresPorIsocrona, getIsocrona } from '@/lib/isocrona';
import { calcularVidaUtilRestante } from '@/lib/vidaUtil';

interface CarbonMapProps {
  suppliers: SupplierNode[];
  headquarters?: HeadquartersMapNode | null;
  selectedSupplierId: string | null;
  onSelectSupplier: (supplier: SupplierNode | null) => void;
  onFilterAuditBySupplier: (supplierId: string) => void;
  onOpenSimulator: () => void;
  externalTempC?: number | null;
}

function createCurvedRoute(
  start: [number, number],
  end: [number, number],
  curvature = 0.14
): [number, number][] {
  const points: [number, number][] = [];
  const [lat1, lng1] = start;
  const [lat2, lng2] = end;

  const midLat = (lat1 + lat2) / 2;
  const midLng = (lng1 + lng2) / 2;
  const ctrlLat = midLat - (lng2 - lng1) * curvature;
  const ctrlLng = midLng + (lat2 - lat1) * curvature;

  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lat =
      (1 - t) * (1 - t) * lat1 + 2 * (1 - t) * t * ctrlLat + t * t * lat2;
    const lng =
      (1 - t) * (1 - t) * lng1 + 2 * (1 - t) * t * ctrlLng + t * t * lng2;
    points.push([lat, lng]);
  }
  return points;
}

const MapViewportController: React.FC<{
  selectedCoordinates: [number, number] | null;
  allBoundsPoints: [number, number][];
  fitTrigger: number;
}> = ({ selectedCoordinates, allBoundsPoints, fitTrigger }) => {
  const map = useMap();

  React.useEffect(() => {
    if (selectedCoordinates) {
      map.flyTo(selectedCoordinates, 12, { duration: 0.75 });
      return;
    }

    const validPoints = allBoundsPoints.filter(
      ([lat, lng]) =>
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        (Math.abs(lat) > 0.01 || Math.abs(lng) > 0.01)
    );

    if (validPoints.length === 1) {
      map.setView(validPoints[0], 11);
    } else if (validPoints.length > 1) {
      map.fitBounds(validPoints, {
        padding: [52, 52],
        maxZoom: 12,
        animate: true,
        duration: 0.65,
      });
    }
  }, [
    map,
    selectedCoordinates?.[0],
    selectedCoordinates?.[1],
    allBoundsPoints.length,
    fitTrigger,
  ]);

  return null;
};

const RECEPTOR_META: Record<
  TipoReceptor,
  { label: string; color: string; icon: React.ElementType }
> = {
  ATACAREJO: {
    label: 'Atacarejo / Revenda',
    color: '#059669',
    icon: Store,
  },
  COZINHA: {
    label: 'Cozinha Industrial',
    color: '#0284C7',
    icon: Utensils,
  },
  BANCO_ALIMENTOS: {
    label: 'Banco de Alimentos',
    color: '#7C3AED',
    icon: HeartHandshake,
  },
  COMPOSTAGEM: {
    label: 'Compostagem',
    color: '#D97706',
    icon: Sprout,
  },
};

export const CarbonMap: React.FC<CarbonMapProps> = ({
  suppliers,
  headquarters,
  selectedSupplierId,
  onSelectSupplier,
  onFilterAuditBySupplier,
  onOpenSimulator,
  externalTempC,
}) => {
  const [mapStyle, setMapStyle] = useState<'light' | 'dark'>('light');
  const [fitTrigger, setFitTrigger] = useState(0);

  const effectiveHq = useMemo<HeadquartersMapNode>(() => {
    if (headquarters) return headquarters;
    return {
      razaoSocial: HEADQUARTERS_PLANT.razaoSocial,
      nomeCurto: 'CD Matriz FLV',
      cnpj: HEADQUARTERS_PLANT.cnpj,
      cidade: 'São Paulo',
      uf: 'SP',
      coordinates: HEADQUARTERS_PLANT.coordinates,
    };
  }, [headquarters]);

  const allBoundsPoints = useMemo<[number, number][]>(
    () => [effectiveHq.coordinates, ...suppliers.map((s) => s.coordinates)],
    [effectiveHq, suppliers]
  );

  // Estado interativo do Relógio de Vida Útil (Q10 = 2)
  const [tempBauC, setTempBauC] = useState<number>(12.5);
  const [horasDecorridas, setHorasDecorridas] = useState<number>(4.2);
  const [selectedReceptorId, setSelectedReceptorId] = useState<string | null>(
    null
  );
  const [tickParam, setTickParam] = useState(0);
  const [legalPayload, setLegalPayload] = useState<LegalActionPayload | null>(
    null
  );

  useEffect(() => {
    if (typeof externalTempC === 'number' && !Number.isNaN(externalTempC)) {
      setTempBauC(externalTempC);
    }
  }, [externalTempC]);

  // Estado da chamada real a GET /api/v1/map/isochrone
  const [apiIsochrone, setApiIsochrone] = useState<IsochroneMapResult | null>(
    null
  );
  const [loadingIsochrone, setLoadingIsochrone] = useState(false);
  const [isoError, setIsoError] = useState<string | null>(null);

  useEffect(() => {
    const onChange = () => setTickParam((v) => v + 1);
    carbonEventBus.addEventListener('PARAMETROS_ATUALIZADOS', onChange);
    carbonEventBus.addEventListener('DATA_SOURCE_CHANGED', onChange);
    return () => {
      carbonEventBus.removeEventListener('PARAMETROS_ATUALIZADOS', onChange);
      carbonEventBus.removeEventListener('DATA_SOURCE_CHANGED', onChange);
    };
  }, []);

  const parametros = obterParametrosSincrono();
  const isApiMode = getApiSourceMode() === 'API';

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) || null,
    [suppliers, selectedSupplierId]
  );

  const fatorProdutoSelecionado = useMemo(() => {
    if (!selectedSupplier) return parametros.fatoresNcm[0];
    const prefix = selectedSupplier.ncm.replace(/\D/g, '').slice(0, 4);
    return (
      parametros.fatoresNcm.find((f) =>
        f.ncm.replace(/\D/g, '').startsWith(prefix)
      ) ?? parametros.fatoresNcm[0]
    );
  }, [selectedSupplier, parametros, tickParam]);

  // Busca real em GET /api/v1/map/isochrone quando em modo API
  useEffect(() => {
    if (!selectedSupplier || !isApiMode) {
      setApiIsochrone(null);
      setIsoError(null);
      setLoadingIsochrone(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setLoadingIsochrone(true);
      setIsoError(null);
      void obterIsocronaEReceptores(
        selectedSupplier.coordinates[0],
        selectedSupplier.coordinates[1],
        60,
        selectedSupplier.ncm,
        tempBauC,
        horasDecorridas
      )
        .then((res) => {
          if (!cancelled) {
            setApiIsochrone(res);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setApiIsochrone(null);
            setIsoError(formatApiErrorMessage(err));
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingIsochrone(false);
          }
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedSupplier, isApiMode, tempBauC, horasDecorridas, tickParam]);

  const localVidaUtil = useMemo(() => {
    return calcularVidaUtilRestante({
      vidaUtilBaseHoras: fatorProdutoSelecionado.vidaUtilBaseHoras,
      tempReferenciaC: fatorProdutoSelecionado.tempReferenciaC,
      tempAtualC: tempBauC,
      horasDecorridas,
    });
  }, [fatorProdutoSelecionado, tempBauC, horasDecorridas]);

  const vidaUtil =
    isApiMode && apiIsochrone
      ? apiIsochrone.vidaUtil
      : {
        ...localVidaUtil,
        vidaUtilBaseHoras: fatorProdutoSelecionado.vidaUtilBaseHoras,
        tempReferenciaC: fatorProdutoSelecionado.tempReferenciaC,
      };

  const dadosIsocrona = useMemo(() => {
    if (!selectedSupplier) return null;

    if (isApiMode) {
      if (!apiIsochrone) return null;
      return {
        isocrona: apiIsochrone.isocrona,
        alcancaveis: apiIsochrone.receptores.filter((r) => r.dentroDaJanela),
      };
    }

    const [lat, lng] = selectedSupplier.coordinates;
    const janelaMin = Math.max(
      15,
      Math.min(90, localVidaUtil.minutosRestantesTotal)
    );
    const vel = parametros.velocidadeMediaUrbanaKmh.valor;
    const isocrona = getIsocrona(lat, lng, janelaMin, vel);
    const todosAnalisados = filtrarReceptoresPorIsocrona(
      lat,
      lng,
      RECEPTORES_MOCK,
      janelaMin,
      vel
    );
    return {
      isocrona,
      alcancaveis: todosAnalisados.filter((r) => r.dentroDaJanela),
    };
  }, [
    selectedSupplier,
    isApiMode,
    apiIsochrone,
    localVidaUtil.minutosRestantesTotal,
    parametros,
  ]);

  useEffect(() => {
    if (dadosIsocrona && dadosIsocrona.alcancaveis.length > 0) {
      setSelectedReceptorId((prev) =>
        dadosIsocrona.alcancaveis.some((r) => r.id === prev)
          ? prev
          : dadosIsocrona.alcancaveis[0].id
      );
    } else {
      setSelectedReceptorId(null);
    }
  }, [selectedSupplierId, dadosIsocrona?.alcancaveis.length]);

  const selectedReceptor: ReceptorAlcancavel | null = useMemo(() => {
    if (!dadosIsocrona) return null;
    return (
      dadosIsocrona.alcancaveis.find((r) => r.id === selectedReceptorId) ??
      dadosIsocrona.alcancaveis[0] ??
      null
    );
  }, [dadosIsocrona, selectedReceptorId]);

  const handleSelectNode = (supplier: SupplierNode) => {
    onSelectSupplier(supplier);
  };

  const handleResetView = () => {
    onSelectSupplier(null);
    setFitTrigger((n) => n + 1);
  };

  const getRouteColors = (efficiency: SupplierNode['efficiency']) => {
    switch (efficiency) {
      case 'critical':
        return {
          stroke: '#DC2626',
          fill: '#EF4444',
          badgeVariant: 'crimson' as const,
        };
      case 'moderate':
        return {
          stroke: '#D97706',
          fill: '#F59E0B',
          badgeVariant: 'amber' as const,
        };
      case 'optimized':
        return {
          stroke: '#059669',
          fill: '#10B981',
          badgeVariant: 'emerald' as const,
        };
      default:
        return {
          stroke: '#10B981',
          fill: '#34D399',
          badgeVariant: 'sage' as const,
        };
    }
  };

  const supplierAutocompleteOptions = useMemo<AutocompleteOption[]>(() => {
    return suppliers.map((sup) => {
      const style = getRouteColors(sup.efficiency);
      return {
        id: sup.id,
        label: `${sup.cidade} • ${sup.razaoSocial}`,
        subtitle: `${sup.insumo} (NCM ${sup.ncm}) • ${sup.codigoCliente}`,
        badgeText: `${sup.taxaDevolucaoPct}% Dev`,
        badgeVariant:
          style.badgeVariant === 'sage' ? 'emerald' : style.badgeVariant,
        metaRight: `${sup.distanciaKm} km`,
        searchText: `${sup.razaoSocial} ${sup.cidade} ${sup.codigoCliente} ${sup.insumo} ${sup.ncm} ${sup.id}`,
      };
    });
  }, [suppliers]);

  const tileUrl =
    mapStyle === 'light'
      ? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
      : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

  return (
    <Card className="overflow-visible flex flex-col h-full">
      {/* Minimalist Top Bar */}
      <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 relative z-[500]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Mapa de Resgate &amp; Tempo até Estragar
            </h3>
            <Badge variant="sage" className="text-[10px]">
              {isApiMode ? 'Tempo real' : 'Modo simulação'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Selecione uma cidade ou cliente para ver o tempo restante da carga e
            os locais próximos para revenda ou doação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {suppliers.length > 0 && (
            <NoteAutocomplete
              options={supplierAutocompleteOptions}
              selectedId={selectedSupplierId ?? undefined}
              onSelect={(opt) => {
                const found = suppliers.find((s) => s.id === opt.id);
                if (found) handleSelectNode(found);
              }}
              placeholder="Buscar doca, cidade, cliente, NCM ou produto..."
              emptyMessage="Nenhuma doca encontrada."
              ariaLabel="Buscar doca no mapa de vida útil"
              className="w-full sm:w-72"
            />
          )}
          {selectedSupplier ? (
            <Button variant="ghost" size="sm" onClick={handleResetView}>
              Ver Todas as Lojas ({suppliers.length})
            </Button>
          ) : suppliers.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFitTrigger((n) => n + 1)}
            >
              Enquadrar Lojas ({suppliers.length})
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMapStyle(mapStyle === 'light' ? 'dark' : 'light')}
          >
            <Layers className="h-3.5 w-3.5" />
            {mapStyle === 'light' ? 'Mapa Escuro' : 'Mapa Claro'}
          </Button>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative flex-1 min-h-[500px] w-full bg-slate-100 dark:bg-slate-950 rounded-b-xl overflow-hidden">
        <MapContainer
          center={effectiveHq.coordinates}
          zoom={9}
          scrollWheelZoom={true}
          className="h-full w-full z-0"
          style={{ height: '100%', minHeight: '500px' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://carto.com/">CARTO</a>'
            url={tileUrl}
          />
          <MapViewportController
            selectedCoordinates={
              selectedSupplier ? selectedSupplier.coordinates : null
            }
            allBoundsPoints={allBoundsPoints}
            fitTrigger={fitTrigger}
          />

          {suppliers.map((sup) => {
            const style = getRouteColors(sup.efficiency);
            const isSelected = selectedSupplierId === sup.id;
            const curvedPositions = createCurvedRoute(
              effectiveHq.coordinates,
              sup.coordinates
            );

            return (
              <React.Fragment key={`route-${sup.id}`}>
                <Polyline
                  positions={curvedPositions}
                  pathOptions={{
                    color: style.stroke,
                    weight: isSelected ? 4 : 3,
                    opacity: 0.85,
                    dashArray: '6, 8',
                  }}
                  eventHandlers={{
                    click: () => handleSelectNode(sup),
                  }}
                />

                <CircleMarker
                  center={sup.coordinates}
                  radius={Math.max(12, Math.min(24, sup.taxaDevolucaoPct * 1.1))}
                  pathOptions={{
                    color: style.stroke,
                    fillColor: style.fill,
                    fillOpacity: isSelected ? 0.35 : 0.18,
                    weight: isSelected ? 2 : 1,
                  }}
                  eventHandlers={{
                    click: () => handleSelectNode(sup),
                  }}
                />

                <CircleMarker
                  center={sup.coordinates}
                  radius={isSelected ? 7 : 6}
                  pathOptions={{
                    color: '#FFFFFF',
                    fillColor: style.stroke,
                    fillOpacity: 1,
                    weight: 2,
                  }}
                  eventHandlers={{
                    click: () => handleSelectNode(sup),
                  }}
                >
                  <LeafletTooltip direction="top" offset={[0, -6]}>
                    <div className="px-1.5 py-0.5 text-xs">
                      <strong className="block text-slate-900">
                        {sup.razaoSocial}
                      </strong>
                      <span className="text-[11px] text-slate-600">
                        {sup.cidade}/{sup.uf} • {sup.taxaDevolucaoPct}% Dev
                      </span>
                    </div>
                  </LeafletTooltip>
                </CircleMarker>
              </React.Fragment>
            );
          })}

          {selectedSupplier && dadosIsocrona && (
            <>
              {dadosIsocrona.isocrona.poligono.length > 0 && (
                <Polygon
                  positions={dadosIsocrona.isocrona.poligono}
                  pathOptions={{
                    color: vidaUtil.critico ? '#DC2626' : '#059669',
                    fillColor: vidaUtil.critico ? '#EF4444' : '#10B981',
                    fillOpacity: 0.14,
                    weight: 2,
                    dashArray: '5, 5',
                  }}
                />
              )}

              {selectedReceptor && (
                <Polyline
                  positions={[
                    selectedSupplier.coordinates,
                    [selectedReceptor.lat, selectedReceptor.lng],
                  ]}
                  pathOptions={{
                    color: '#059669',
                    weight: 4,
                    dashArray: '5, 7',
                  }}
                />
              )}

              {dadosIsocrona.alcancaveis.map((rec) => {
                const meta = RECEPTOR_META[rec.tipo];
                const isRecSelected = selectedReceptor?.id === rec.id;
                return (
                  <CircleMarker
                    key={rec.id}
                    center={[rec.lat, rec.lng]}
                    radius={isRecSelected ? 8 : 6}
                    pathOptions={{
                      color: '#FFFFFF',
                      fillColor: meta.color,
                      fillOpacity: 1,
                      weight: isRecSelected ? 2.5 : 1.5,
                    }}
                    eventHandlers={{
                      click: () => setSelectedReceptorId(rec.id),
                    }}
                  >
                    <LeafletTooltip
                      permanent={isRecSelected}
                      direction="bottom"
                      offset={[0, 6]}
                    >
                      <div className="px-1.5 py-0.5 text-[11px]">
                        <strong className="text-slate-900">{rec.nome}</strong>
                        <span className="block font-mono text-emerald-700 font-semibold">
                          {rec.tempoEstimadoMinutos} min ({rec.distanciaKm} km) •{' '}
                          {meta.label}
                        </span>
                      </div>
                    </LeafletTooltip>
                  </CircleMarker>
                );
              })}
            </>
          )}

          <CircleMarker
            center={effectiveHq.coordinates}
            radius={8}
            pathOptions={{
              color: '#FFFFFF',
              fillColor: '#0F172A',
              fillOpacity: 1,
              weight: 2.5,
            }}
            eventHandlers={{
              click: handleResetView,
            }}
          >
            <LeafletTooltip permanent direction="right" offset={[8, 0]}>
              <span className="text-[11px] font-semibold text-slate-900">
                CD: {effectiveHq.nomeCurto} ({effectiveHq.cidade} - {effectiveHq.uf})
              </span>
            </LeafletTooltip>
          </CircleMarker>
        </MapContainer>

        {/* Legenda */}
        <div className="absolute bottom-3 left-3 z-[400] rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm p-3 text-[11px] space-y-1.5 shadow-subtle">
          <div className="font-semibold text-slate-800 dark:text-slate-100 pb-0.5">
            Locais de Destino Próximos
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            <span className="text-slate-700 dark:text-slate-300">
              Atacarejo / Revenda
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
            <span className="text-slate-700 dark:text-slate-300">
              Cozinha Industrial
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />
            <span className="text-slate-700 dark:text-slate-300">
              Banco de Alimentos
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
            <span className="text-slate-700 dark:text-slate-300">
              Pátio de Compostagem
            </span>
          </div>
        </div>

        {/* Painel Flutuante: Relógio de Vida Útil (Q10 = 2) + Isócrona */}
        <AnimatePresence>
          {selectedSupplier && (
            <motion.div
              key={selectedSupplier.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="absolute top-3 right-3 z-[450] w-[calc(100%-1.5rem)] sm:w-full sm:max-w-[365px] max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-elevated space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <Badge
                      variant={
                        getRouteColors(selectedSupplier.efficiency).badgeVariant
                      }
                    >
                      {selectedSupplier.taxaDevolucaoPct}% Dev •{' '}
                      {selectedSupplier.codigoCliente}
                    </Badge>
                    {loadingIsochrone && (
                      <Badge variant="slate" className="font-mono text-[10px]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        API
                      </Badge>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {selectedSupplier.razaoSocial}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedSupplier.insumo} (NCM {selectedSupplier.ncm})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Fechar painel da doca"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isoError && (
                <div className="rounded-lg border border-crimson-200 dark:border-red-900/60 bg-crimson-50/70 dark:bg-red-950/30 p-2.5 text-[11px] text-crimson-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{isoError}</span>
                </div>
              )}

              {/* RELÓGIO DE VIDA ÚTIL RESTANTE (MODELO Q10 = 2) */}
              <div
                className={`rounded-xl border p-3 space-y-2 ${vidaUtil.critico || vidaUtil.expirado
                    ? 'border-crimson-300 dark:border-red-900/60 bg-crimson-50/70 dark:bg-red-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                    <Clock
                      className={`h-3.5 w-3.5 ${vidaUtil.critico
                          ? 'text-crimson-600 dark:text-red-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                    />
                    Tempo até Estragar
                  </span>
                  <span
                    className={`font-mono text-xs font-bold ${vidaUtil.critico || vidaUtil.expirado
                        ? 'text-crimson-700 dark:text-red-400'
                        : 'text-emerald-800 dark:text-emerald-400'
                      }`}
                  >
                    {vidaUtil.formatado}
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${vidaUtil.critico || vidaUtil.expirado
                        ? 'bg-crimson-600'
                        : vidaUtil.alerta
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                    style={{ width: `${vidaUtil.percentualRestante}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div>
                    <label className="text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span className="inline-flex items-center gap-0.5">
                        <Thermometer className="h-3 w-3 text-amber-600" />
                        Temp. Baú:
                      </span>
                      <strong className="font-mono text-slate-900 dark:text-slate-100">
                        {tempBauC}°C
                      </strong>
                    </label>
                    <input
                      type="range"
                      min={2}
                      max={24}
                      step={0.5}
                      value={tempBauC}
                      onChange={(e) => setTempBauC(Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg accent-emerald-600 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span>Decorrido:</span>
                      <strong className="font-mono text-slate-900 dark:text-slate-100">
                        {horasDecorridas}h
                      </strong>
                    </label>
                    <input
                      type="range"
                      min={0.5}
                      max={12}
                      step={0.5}
                      value={horasDecorridas}
                      onChange={(e) =>
                        setHorasDecorridas(Number(e.target.value))
                      }
                      className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg accent-emerald-600 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center justify-between pt-0.5 border-t border-slate-200/60 dark:border-slate-700">
                  <span>
                    Base: {vidaUtil.vidaUtilBaseHoras}h @{' '}
                    {vidaUtil.tempReferenciaC}°C
                  </span>
                  <span>Aceleração Q10: {vidaUtil.fatorAceleracaoQ10}x</span>
                </div>
              </div>

              {dadosIsocrona && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                    <span className="inline-flex items-center gap-1">
                      <Navigation className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                      Locais Alcançáveis ({dadosIsocrona.alcancaveis.length})
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      Alcance ~{dadosIsocrona.isocrona.raioMedioKm} km
                    </span>
                  </div>

                  {dadosIsocrona.alcancaveis.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 py-2">
                      Nenhum local alcançável dentro do tempo restante da carga.
                    </p>
                  ) : (
                    <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                      {dadosIsocrona.alcancaveis.slice(0, 8).map((rec) => {
                        const meta = RECEPTOR_META[rec.tipo];
                        const Icon = meta.icon;
                        const isSel = selectedReceptor?.id === rec.id;
                        return (
                          <div
                            key={rec.id}
                            onClick={() => setSelectedReceptorId(rec.id)}
                            className={`cursor-pointer rounded-lg border p-2 text-xs transition-colors flex items-center justify-between gap-2 ${isSel
                                ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300 shrink-0" />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100 truncate text-[11px]">
                                  {rec.nome}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {meta.label} • {rec.distanciaKm} km
                                </div>
                              </div>
                            </div>
                            <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                              {rec.tempoEstimadoMinutos} min
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {selectedReceptor && (() => {
                const pesoEstimadoKg = Math.max(
                  150,
                  Math.round(selectedSupplier.pesoTotalTon * 1000)
                );
                const valorOriginalEstimado =
                  selectedSupplier.prejuizoMercadoriaBRL > 0
                    ? selectedSupplier.prejuizoMercadoriaBRL
                    : pesoEstimadoKg *
                      fatorProdutoSelecionado.precoReferenciaBrlKg;
                const descontoDinamicoPct =
                  vidaUtil.minutosRestantesTotal < 180
                    ? 45
                    : vidaUtil.minutosRestantesTotal < 420
                    ? 30
                    : 20;
                const valorRecuperavel = Math.round(
                  valorOriginalEstimado * (1 - descontoDinamicoPct / 100)
                );
                const isDonation =
                  selectedReceptor.tipo === 'BANCO_ALIMENTOS' ||
                  selectedReceptor.tipo === 'COMPOSTAGEM';

                // Contrafactual defensável: Baseline (Aterro Cat. 5 + Volta CD) - Emissão do frete de desvio até o receptor
                const fatorAterro =
                  parametros.fatorMetanoAterroKgCo2ePorKg.valor || 0.68;
                const fatorDiesel =
                  parametros.dieselRefrigeradoKgCo2ePorTkm.valor || 0.21;
                const baselineAterroERetornoKg = Number(
                  (
                    pesoEstimadoKg * fatorAterro +
                    (pesoEstimadoKg / 1000) *
                      selectedSupplier.distanciaKm *
                      fatorDiesel
                  ).toFixed(1)
                );
                const freteDesvioKg = Number(
                  (
                    (pesoEstimadoKg / 1000) *
                    selectedReceptor.distanciaKm *
                    fatorDiesel
                  ).toFixed(1)
                );
                const deltaLiquidoCo2eKg = Math.max(
                  0,
                  Number((baselineAterroERetornoKg - freteDesvioKg).toFixed(1))
                );
                const embeddedCat1Kg = Number(
                  (
                    pesoEstimadoKg *
                    fatorProdutoSelecionado.fatorProducaoKgCo2ePorKg
                  ).toFixed(1)
                );

                const whatsappMsg = isDonation
                  ? `Olá, ${selectedReceptor.nome}! Temos carga disponível amparada pela Lei 14.016/2020: ${selectedSupplier.insumo} (~${pesoEstimadoKg} kg) próximo a ${selectedSupplier.cidade} (${selectedReceptor.distanciaKm} km • ~${selectedReceptor.tempoEstimadoMinutos} min). Janela útil Q10: ${vidaUtil.formatado} (${tempBauC}°C). Podemos direcionar para vocês?`
                  : `Olá, ${selectedReceptor.nome}! Liquidação expressa próxima a ${selectedSupplier.cidade} (${selectedReceptor.distanciaKm} km • ~${selectedReceptor.tempoEstimadoMinutos} min): ${selectedSupplier.insumo} (~${pesoEstimadoKg} kg) com ${descontoDinamicoPct}% OFF — R$ ${valorRecuperavel.toLocaleString('pt-BR')}. Janela útil Q10: ${vidaUtil.formatado} (${tempBauC}°C). Interesse imediato?`;

                const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
                  whatsappMsg
                )}`;

                return (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/30 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-900 dark:text-emerald-200 truncate">
                        Destino: {selectedReceptor.nome}
                      </span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {isDonation
                          ? 'Lei 14.016/2020'
                          : `~R$ ${valorRecuperavel.toLocaleString('pt-BR')}`}
                      </span>
                    </div>

                    {/* Contrafactual Climático Líquido */}
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-emerald-200/60 dark:border-emerald-900/50 px-2.5 py-1.5 font-mono text-[10px] space-y-0.5 text-slate-600 dark:text-slate-300">
                      <div className="flex justify-between">
                        <span>Baseline (Aterro + Volta):</span>
                        <span>{baselineAterroERetornoKg} kg CO2e</span>
                      </div>
                      <div className="flex justify-between text-amber-700 dark:text-amber-400">
                        <span>(-) Frete desvio ({selectedReceptor.distanciaKm} km):</span>
                        <span>-{freteDesvioKg} kg CO2e</span>
                      </div>
                      <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400 border-t border-slate-200/70 dark:border-slate-800 pt-0.5">
                        <span>(=) Delta Líquido Evitado:</span>
                        <span>-{deltaLiquidoCo2eKg} kg CO2e</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setLegalPayload(
                            buildLei14016Payload({
                              doadorNome: effectiveHq.razaoSocial,
                              doadorCnpj: effectiveHq.cnpj,
                              receptorNome: selectedReceptor.nome,
                              receptorEndereco: selectedReceptor.endereco,
                              receptorTipo: selectedReceptor.tipo,
                              origemCidade: selectedSupplier.cidade,
                              produtoDescricao: selectedSupplier.insumo,
                              ncm: selectedSupplier.ncm,
                              pesoKg: pesoEstimadoKg,
                              valorOriginalBrl: valorOriginalEstimado,
                              tempAtualC: tempBauC,
                              janelaFormatada: vidaUtil.formatado,
                              distanciaDesvioKm: selectedReceptor.distanciaKm,
                              baselineAterroCo2eKg: baselineAterroERetornoKg,
                              freteDesvioCo2eKg: freteDesvioKg,
                              embeddedFoodCo2eKg: embeddedCat1Kg,
                              descontoSugeridoPct: descontoDinamicoPct,
                            })
                          )
                        }
                        className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg border border-emerald-600 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        {isDonation
                          ? 'Emitir Termo Lei 14.016/2020 (1-Clique)'
                          : `Gerar Proposta Comercial (${descontoDinamicoPct}% OFF)`}
                      </button>

                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {isDonation
                          ? 'Acionar Doação no WhatsApp'
                          : `Disparar Oferta WhatsApp (${descontoDinamicoPct}% OFF)`}
                      </a>
                    </div>
                  </div>
                );
              })()}

              <div className="text-[10px] text-slate-400 dark:text-slate-500 leading-snug border-t border-slate-100 dark:border-slate-800 pt-1.5">
                Premissas declaradas: Q10 = 2,0 (Van &apos;t Hoff) • Alcance
                radial estimado por velocidade urbana média (
                {parametros.velocidadeMediaUrbanaKmh.valor} km/h) • Raio urbano
                padrão intramunicipal: 25 km.
              </div>

              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={() => onFilterAuditBySupplier(selectedSupplier.id)}
                >
                  Conferir Notas
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={onOpenSimulator}
                >
                  Registrar Destino
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <LegalActionModal
        payload={legalPayload}
        open={Boolean(legalPayload)}
        onOpenChange={(open) => !open && setLegalPayload(null)}
      />
    </Card>
  );
};
