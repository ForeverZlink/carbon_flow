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
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { HEADQUARTERS_PLANT } from '@/data/mockCarbonData';
import {
  ReceptorAlcancavel,
  SupplierNode,
  TipoReceptor,
} from '@/types/carbon';
import { obterParametrosSincrono, carbonEventBus } from '@/api/carbonApi';
import { RECEPTORES_MOCK } from '@/mocks/receptoresMock';
import { filtrarReceptoresPorIsocrona, getIsocrona } from '@/lib/isocrona';
import { calcularVidaUtilRestante } from '@/lib/vidaUtil';
import { formatCurrency, formatNumber } from '@/lib/utils';

interface CarbonMapProps {
  suppliers: SupplierNode[];
  selectedSupplierId: string | null;
  onSelectSupplier: (supplier: SupplierNode | null) => void;
  onFilterAuditBySupplier: (supplierId: string) => void;
  onOpenSimulator: () => void;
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
  center: [number, number];
  zoom: number;
}> = ({ center, zoom }) => {
  const map = useMap();
  React.useEffect(() => {
    map.flyTo(center, zoom, { duration: 0.75 });
  }, [center, zoom, map]);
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
  selectedSupplierId,
  onSelectSupplier,
  onFilterAuditBySupplier,
  onOpenSimulator,
}) => {
  const [mapStyle, setMapStyle] = useState<'light' | 'dark'>('light');
  const [mapCenter, setMapCenter] = useState<[number, number]>([-22.75, -46.9]);
  const [mapZoom, setMapZoom] = useState<number>(7);

  // Estado interativo do Relógio de Vida Útil (Q10 = 2)
  const [tempBauC, setTempBauC] = useState<number>(12.5);
  const [horasDecorridas, setHorasDecorridas] = useState<number>(4.2);
  const [selectedReceptorId, setSelectedReceptorId] = useState<string | null>(
    null
  );
  const [, setTickParam] = useState(0);

  useEffect(() => {
    const onParamChange = () => setTickParam((v) => v + 1);
    carbonEventBus.addEventListener('PARAMETROS_ATUALIZADOS', onParamChange);
    return () =>
      carbonEventBus.removeEventListener(
        'PARAMETROS_ATUALIZADOS',
        onParamChange
      );
  }, []);

  const parametros = obterParametrosSincrono();

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) || null,
    [suppliers, selectedSupplierId]
  );

  useEffect(() => {
    if (selectedSupplier) {
      setMapCenter(selectedSupplier.coordinates);
      setMapZoom(11);
    }
  }, [selectedSupplierId]);

  const fatorProdutoSelecionado = useMemo(() => {
    if (!selectedSupplier) return parametros.fatoresNcm[0];
    const prefix = selectedSupplier.ncm.replace(/\D/g, '').slice(0, 4);
    return (
      parametros.fatoresNcm.find((f) =>
        f.ncm.replace(/\D/g, '').startsWith(prefix)
      ) ?? parametros.fatoresNcm[0]
    );
  }, [selectedSupplier, parametros]);

  const vidaUtil = useMemo(() => {
    return calcularVidaUtilRestante({
      vidaUtilBaseHoras: fatorProdutoSelecionado.vidaUtilBaseHoras,
      tempReferenciaC: fatorProdutoSelecionado.tempReferenciaC,
      tempAtualC: tempBauC,
      horasDecorridas,
    });
  }, [fatorProdutoSelecionado, tempBauC, horasDecorridas]);

  // Calcula Polígono de Isócrona Simulada e Receptores Alcançáveis na janela restante
  const dadosIsocrona = useMemo(() => {
    if (!selectedSupplier) return null;
    const [lat, lng] = selectedSupplier.coordinates;
    const janelaMin = Math.max(15, Math.min(90, vidaUtil.minutosRestantesTotal));
    const vel = parametros.velocidadeMediaUrbanaKmh.valor;
    const isocrona = getIsocrona(lat, lng, janelaMin, vel);
    const todosAnalisados = filtrarReceptoresPorIsocrona(
      lat,
      lng,
      RECEPTORES_MOCK,
      janelaMin,
      vel
    );
    const alcancaveis = todosAnalisados.filter((r) => r.dentroDaJanela);
    return {
      isocrona,
      alcancaveis,
    };
  }, [selectedSupplier, vidaUtil.minutosRestantesTotal, parametros]);

  useEffect(() => {
    if (dadosIsocrona && dadosIsocrona.alcancaveis.length > 0) {
      setSelectedReceptorId(dadosIsocrona.alcancaveis[0].id);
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
    setMapCenter(supplier.coordinates);
    setMapZoom(11);
  };

  const handleResetView = () => {
    onSelectSupplier(null);
    setMapCenter([-22.75, -46.9]);
    setMapZoom(7);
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

  const tileUrl =
    mapStyle === 'light'
      ? 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'
      : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

  return (
    <Card className="overflow-hidden border-slate-200/70 shadow-none flex flex-col h-full">
      {/* Minimalist Top Bar */}
      <div className="px-5 py-3.5 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Mapa ao Vivo com Relógio de Vida Útil (Q10 = 2) e Isócrona
            </h3>
            <Badge variant="sage" className="font-mono text-[10px]">
              isócrona simulada
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Clique em uma doca para visualizar a janela térmica restante e os
            receptores alcançáveis a {parametros.velocidadeMediaUrbanaKmh.valor}{' '}
            km/h
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedSupplier && (
            <Button variant="ghost" size="sm" onClick={handleResetView}>
              Ver Estado Inteiro
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMapStyle(mapStyle === 'light' ? 'dark' : 'light')}
          >
            <Layers className="h-3.5 w-3.5" />
            {mapStyle === 'light' ? 'Modo Escuro' : 'Modo Claro'}
          </Button>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative flex-1 min-h-[500px] w-full bg-slate-100">
        <MapContainer
          center={mapCenter}
          zoom={mapZoom}
          scrollWheelZoom={true}
          className="h-full w-full z-0"
          style={{ height: '100%', minHeight: '500px' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://carto.com/">CARTO</a>'
            url={tileUrl}
          />
          <MapViewportController center={mapCenter} zoom={mapZoom} />

          {suppliers.map((sup) => {
            const style = getRouteColors(sup.efficiency);
            const isSelected = selectedSupplierId === sup.id;
            const curvedPositions = createCurvedRoute(
              HEADQUARTERS_PLANT.coordinates,
              sup.coordinates
            );

            return (
              <React.Fragment key={`route-${sup.id}`}>
                {/* Main Route between CD SP and Supermarket Dock */}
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

                {/* Outer Impact Halo */}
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

                {/* Core Store Pin */}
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
                      <strong>{sup.cidade}</strong> • {sup.taxaDevolucaoPct}% Dev
                    </div>
                  </LeafletTooltip>
                </CircleMarker>
              </React.Fragment>
            );
          })}

          {/* Polígono da Isócrona Simulada + Receptores Alcançáveis quando uma doca está selecionada */}
          {selectedSupplier && dadosIsocrona && (
            <>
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

              {/* Rota tracejada verde até o receptor selecionado */}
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

              {/* Marcadores dos Receptores Alcançáveis na Janela */}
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

          {/* Central CD Pin (CEAGESP São Paulo) */}
          <CircleMarker
            center={HEADQUARTERS_PLANT.coordinates}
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
                CD Matriz FLV (São Paulo - SP)
              </span>
            </LeafletTooltip>
          </CircleMarker>
        </MapContainer>

        {/* Legenda Minimalista com Tipos de Receptor */}
        <div className="absolute bottom-3 left-3 z-[400] rounded-xl border border-slate-200/80 bg-white/95 backdrop-blur-sm p-3 text-[11px] space-y-1.5 shadow-sm">
          <div className="font-semibold text-slate-800 pb-0.5">
            Receptores na Isócrona
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            <span className="text-slate-700">Atacarejo / Revenda</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
            <span className="text-slate-700">Cozinha Industrial</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />
            <span className="text-slate-700">Banco de Alimentos</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
            <span className="text-slate-700">Pátio de Compostagem</span>
          </div>
        </div>

        {/* Painel Flutuante: Relógio de Vida Útil (Q10 = 2) + Isócrona Simulada */}
        <AnimatePresence>
          {selectedSupplier && (
            <motion.div
              key={selectedSupplier.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="absolute top-3 right-3 z-[450] w-[calc(100%-1.5rem)] sm:w-full sm:max-w-[365px] max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-slate-300 bg-white p-4 shadow-elevated space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Badge
                      variant={
                        getRouteColors(selectedSupplier.efficiency).badgeVariant
                      }
                    >
                      {selectedSupplier.taxaDevolucaoPct}% Dev •{' '}
                      {selectedSupplier.codigoCliente}
                    </Badge>
                    <Badge variant="slate" className="font-mono text-[10px]">
                      isócrona simulada
                    </Badge>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 leading-snug">
                    {selectedSupplier.razaoSocial}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {selectedSupplier.insumo} (NCM {selectedSupplier.ncm})
                  </p>
                </div>
                <button
                  onClick={handleResetView}
                  className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* RELÓGIO DE VIDA ÚTIL RESTANTE (MODELO Q10 = 2) */}
              <div
                className={`rounded-xl border p-3 space-y-2 ${
                  vidaUtil.critico || vidaUtil.expirado
                    ? 'border-crimson-300 bg-crimson-50/70'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1">
                    <Clock
                      className={`h-3.5 w-3.5 ${
                        vidaUtil.critico ? 'text-crimson-600' : 'text-emerald-700'
                      }`}
                    />
                    Relógio de Vida Útil (Q10 = 2)
                  </span>
                  <span
                    className={`font-mono text-xs font-bold ${
                      vidaUtil.critico || vidaUtil.expirado
                        ? 'text-crimson-700'
                        : 'text-emerald-800'
                    }`}
                  >
                    {vidaUtil.formatado}
                  </span>
                </div>

                {/* Barra que esvazia e muda de cor em < 1h */}
                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      vidaUtil.critico || vidaUtil.expirado
                        ? 'bg-crimson-600'
                        : vidaUtil.alerta
                        ? 'bg-amber-500'
                        : 'bg-emerald-600'
                    }`}
                    style={{ width: `${vidaUtil.percentualRestante}%` }}
                  />
                </div>

                {/* Controles rápidos de Temperatura (°C) e Horas para testar Q10 ao vivo */}
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div>
                    <label className="text-slate-500 flex items-center justify-between">
                      <span className="inline-flex items-center gap-0.5">
                        <Thermometer className="h-3 w-3 text-amber-600" />
                        Temp. Baú:
                      </span>
                      <strong className="font-mono text-slate-900">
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
                      className="w-full h-1.5 bg-slate-200 rounded-lg accent-slate-900 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 flex items-center justify-between">
                      <span>Decorrido:</span>
                      <strong className="font-mono text-slate-900">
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
                      className="w-full h-1.5 bg-slate-200 rounded-lg accent-slate-900 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="text-[10px] font-mono text-slate-500 flex items-center justify-between pt-0.5 border-t border-slate-200/60">
                  <span>
                    Base: {fatorProdutoSelecionado.vidaUtilBaseHoras}h @{' '}
                    {fatorProdutoSelecionado.tempReferenciaC}°C
                  </span>
                  <span>Aceleração Q10: {vidaUtil.fatorAceleracaoQ10}x</span>
                </div>
              </div>

              {/* Lista de Receptores Alcançáveis dentro da Isócrona */}
              {dadosIsocrona && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800">
                    <span className="inline-flex items-center gap-1">
                      <Navigation className="h-3 w-3 text-emerald-700" />
                      Receptores na Janela ({dadosIsocrona.alcancaveis.length})
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      Raio ~{dadosIsocrona.isocrona.raioMedioKm} km
                    </span>
                  </div>

                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {dadosIsocrona.alcancaveis.slice(0, 8).map((rec) => {
                      const meta = RECEPTOR_META[rec.tipo];
                      const Icon = meta.icon;
                      const isSel = selectedReceptor?.id === rec.id;
                      return (
                        <div
                          key={rec.id}
                          onClick={() => setSelectedReceptorId(rec.id)}
                          className={`cursor-pointer rounded-lg border p-2 text-xs transition-colors flex items-center justify-between gap-2 ${
                            isSel
                              ? 'border-emerald-600 bg-emerald-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Icon className="h-3.5 w-3.5 text-slate-700 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate text-[11px]">
                                {rec.nome}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {meta.label} • {rec.distanciaKm} km
                              </div>
                            </div>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-emerald-700 shrink-0">
                            {rec.tempoEstimadoMinutos} min
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={() => onFilterAuditBySupplier(selectedSupplier.id)}
                >
                  Auditar NF-es
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={onOpenSimulator}
                >
                  Acionar Rota
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Card>
  );
};
