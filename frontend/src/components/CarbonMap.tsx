import React, { useState, useMemo } from 'react';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Circle,
  Polyline,
  Tooltip as LeafletTooltip,
  useMap,
} from 'react-leaflet';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin,
  Truck,
  X,
  Layers,
  Navigation,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { HEADQUARTERS_PLANT } from '@/data/mockCarbonData';
import { SupplierNode } from '@/types/carbon';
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

const MapViewportController: React.FC<{ center: [number, number]; zoom: number }> = ({
  center,
  zoom,
}) => {
  const map = useMap();
  React.useEffect(() => {
    map.flyTo(center, zoom, { duration: 0.8 });
  }, [center, zoom, map]);
  return null;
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

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedSupplierId) || null,
    [suppliers, selectedSupplierId]
  );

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
          label: 'Quebra Crítica (>15% Dev)',
          className: 'route-line-critical',
        };
      case 'moderate':
        return {
          stroke: '#D97706',
          fill: '#F59E0B',
          badgeVariant: 'amber' as const,
          label: 'Quebra Moderada (7–10% Dev)',
          className: 'route-line-animated',
        };
      case 'optimized':
        return {
          stroke: '#059669',
          fill: '#10B981',
          badgeVariant: 'emerald' as const,
          label: 'Escoado em 15km / Preventivo Ativo',
          className: 'route-line-optimized',
        };
      default:
        return {
          stroke: '#10B981',
          fill: '#34D399',
          badgeVariant: 'sage' as const,
          label: 'Baixa Devolução (<3% Dev)',
          className: 'route-line-animated',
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
      <div className="px-5 py-3.5 border-b border-slate-100 bg-white flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Mapa de Devoluções (% Dev) e Raio de Escoamento (15 km)
          </h3>
          <p className="text-xs text-slate-500">
            Clique em uma loja para ver o raio de 15 km com o destino de reaproveitamento imediato da carga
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
      <div className="relative flex-1 min-h-[460px] w-full bg-slate-100">
        <MapContainer
          center={mapCenter}
          zoom={mapZoom}
          scrollWheelZoom={true}
          className="h-full w-full z-0"
          style={{ height: '100%', minHeight: '460px' }}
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
                    className: style.className,
                  }}
                  eventHandlers={{
                    click: () => handleSelectNode(sup),
                  }}
                />

                {/* 15km Secondary Triage Radius when store is selected or optimized */}
                {(isSelected || sup.isSimulatedReplacement) && (
                  <>
                    <Circle
                      center={sup.coordinates}
                      radius={15000} // 15 km in meters
                      pathOptions={{
                        color: '#059669',
                        fillColor: '#10B981',
                        fillOpacity: 0.12,
                        weight: 1.5,
                        dashArray: '4, 4',
                      }}
                    />

                    {/* Line from Supermarket Dock to Secondary Buyer within 15km */}
                    <Polyline
                      positions={[
                        sup.coordinates,
                        sup.hubEscoamento15km.coordinates,
                      ]}
                      pathOptions={{
                        color: '#059669',
                        weight: 3.5,
                        dashArray: '4, 6',
                      }}
                    />

                    {/* Secondary Buyer Pin inside the 15km circle */}
                    <CircleMarker
                      center={sup.hubEscoamento15km.coordinates}
                      radius={7}
                      pathOptions={{
                        color: '#FFFFFF',
                        fillColor: '#059669',
                        fillOpacity: 1,
                        weight: 2,
                      }}
                    >
                      <LeafletTooltip permanent direction="bottom" offset={[0, 6]}>
                        <div className="px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          ↳ Escoamento ({sup.hubEscoamento15km.distanciaDaLojaKm} km):{' '}
                          {sup.hubEscoamento15km.nome}
                        </div>
                      </LeafletTooltip>
                    </CircleMarker>
                  </>
                )}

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
                      <strong>{sup.cidade}</strong> • {sup.taxaDevolucaoPct}% Dev ({formatNumber(sup.emissaoTotalTon, 1)} t CO2e)
                    </div>
                  </LeafletTooltip>
                </CircleMarker>
              </React.Fragment>
            );
          })}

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

        {/* Simple Minimalist Legend */}
        <div className="absolute bottom-3 left-3 z-[400] rounded-xl border border-slate-200/80 bg-white/95 backdrop-blur-sm p-3 text-xs space-y-1.5 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-crimson-600" />
            <span className="text-slate-700">Doca Crítica (&gt;15% Devolução)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="text-slate-700">Devolução Moderada (7–10%)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            <span className="text-slate-700">Raio 15 km (Comprador Secundário)</span>
          </div>
        </div>

        {/* Clean Floating Card on Click */}
        <AnimatePresence>
          {selectedSupplier && (
            <motion.div
              key={selectedSupplier.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="absolute top-3 right-3 z-[450] w-[calc(100%-1.5rem)] sm:w-full sm:max-w-[350px] max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 shadow-elevated space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Badge
                    variant={getRouteColors(selectedSupplier.efficiency).badgeVariant}
                    className="mb-1"
                  >
                    {selectedSupplier.taxaDevolucaoPct}% Dev • Cód. Cliente:{' '}
                    {selectedSupplier.codigoCliente}
                  </Badge>
                  <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                    {selectedSupplier.razaoSocial}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5 break-words">
                    {selectedSupplier.insumo} (Cód. Item: {selectedSupplier.itemCode})
                  </p>
                </div>
                <button
                  onClick={handleResetView}
                  className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2 text-xs border-t border-slate-100 pt-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-slate-50 p-2 border border-slate-200/60">
                    <span className="text-slate-400 block text-[10px]">
                      Prejuízo (CMV + Frete)
                    </span>
                    <span className="font-mono font-bold text-crimson-600">
                      {formatCurrency(selectedSupplier.custoFreteTrimestralBRL)}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 border border-slate-200/60">
                    <span className="text-slate-400 block text-[10px]">
                      Alimento + Frete Morto
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatNumber(selectedSupplier.emissaoTotalTon, 1)} t CO2e
                    </span>
                  </div>
                </div>

                {/* 15km Secondary Triage Recommendation */}
                <div className="rounded-lg bg-emerald-50/70 p-2.5 border border-emerald-200/80 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-900">
                    <span className="inline-flex items-center gap-1">
                      <Navigation className="h-3 w-3 text-emerald-700" />
                      Destino no Raio de 15 km
                    </span>
                    <span className="font-mono text-emerald-700">
                      a {selectedSupplier.hubEscoamento15km.distanciaDaLojaKm} km da loja
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-800">
                    {selectedSupplier.hubEscoamento15km.nome}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {selectedSupplier.hubEscoamento15km.tipo} • Recupera{' '}
                    {selectedSupplier.hubEscoamento15km.recuperacaoFinanceiraPct}% do valor
                  </p>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs"
                  onClick={() => onFilterAuditBySupplier(selectedSupplier.id)}
                >
                  Ver NF-e Devolução
                </Button>
                {selectedSupplier.efficiency === 'critical' && (
                  <Button
                    variant="primary"
                    size="sm"
                    className="flex-1 text-xs"
                    onClick={onOpenSimulator}
                  >
                    Ativar Escoamento
                  </Button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Card>
  );
};
