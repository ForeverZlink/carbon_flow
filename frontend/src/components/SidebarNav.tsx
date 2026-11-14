import React from 'react';
import {
  LayoutDashboard,
  UploadCloud,
  MapPin,
  Sliders,
  FileSearch,
  FileCheck2,
  Layers,
} from 'lucide-react';
import { cn, formatCurrency, formatNumber } from '@/lib/utils';

export type NavigationTab =
  | 'overview'
  | 'ingestion'
  | 'map'
  | 'simulator'
  | 'audit'
  | 'reports';

interface SidebarNavProps {
  activeTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  totalEmissionsTon: number;
  activeSimulationsCount: number;
  savedEmissionsTon: number;
  savedMoneyBRL: number;
  hasUploadedExtraBatch: boolean;
  totalDocsCount: number;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onSelectTab,
  totalEmissionsTon,
  activeSimulationsCount,
  savedEmissionsTon,
  savedMoneyBRL,
}) => {
  const navItems: {
    id: NavigationTab;
    label: string;
    icon: React.ElementType;
    indicator?: string;
  }[] = [
    {
      id: 'overview',
      label: 'Visão Geral',
      icon: LayoutDashboard,
    },
    {
      id: 'ingestion',
      label: 'Importar XML (NF-e)',
      icon: UploadCloud,
    },
    {
      id: 'map',
      label: 'Mapa & Raio 15km',
      icon: MapPin,
    },
    {
      id: 'simulator',
      label: 'Prevenção & Rota',
      icon: Sliders,
      indicator:
        activeSimulationsCount > 0
          ? `-${formatNumber(savedEmissionsTon, 1)}t`
          : undefined,
    },
    {
      id: 'audit',
      label: 'Raio-X de Devoluções',
      icon: FileSearch,
    },
    {
      id: 'reports',
      label: 'Exportar Relatórios',
      icon: FileCheck2,
    },
  ];

  return (
    <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/70 bg-white flex flex-col justify-between select-none">
      <div>
        {/* Minimalist Brand Header */}
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-100">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-white">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-tight text-slate-900 block leading-none">
              CarbonEngine
            </span>
            <span className="text-[11px] text-slate-400 font-normal mt-0.5 block">
              Auditoria Fiscal de Perecíveis
            </span>
          </div>
        </div>

        {/* Clean Navigation Links */}
        <nav className="p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={cn(
                  'w-full flex items-center justify-between rounded-lg px-3.5 py-2.5 text-xs font-medium transition-colors',
                  isActive
                    ? 'bg-emerald-50/90 text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive ? 'text-emerald-700' : 'text-slate-400'
                    )}
                  />
                  <span>{item.label}</span>
                </div>

                {item.indicator && (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                    {item.indicator}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Subtle Bottom Summary */}
      <div className="p-4 m-4 rounded-xl bg-slate-50 border border-slate-200/60">
        <span className="text-[11px] text-slate-500 block">
          Impacto Climático da Quebra
        </span>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="font-mono text-lg font-bold text-slate-900">
            {formatNumber(totalEmissionsTon, 1)}
          </span>
          <span className="text-xs text-slate-500">t CO2e</span>
        </div>
        {activeSimulationsCount > 0 ? (
          <span className="mt-1.5 inline-block text-[11px] font-medium text-emerald-700">
            Recuperado: {formatCurrency(savedMoneyBRL)}
          </span>
        ) : (
          <span className="mt-1.5 inline-block text-[11px] text-slate-400">
            Alimento + Aterro + Frete Morto
          </span>
        )}
      </div>
    </aside>
  );
};
