import React from 'react';
import {
  LayoutDashboard,
  GitFork,
  UploadCloud,
  MapPin,
  Sliders,
  FileCheck2,
  Settings2,
  Layers,
} from 'lucide-react';
import { cn, formatCurrency, formatNumber } from '@/lib/utils';
import { ApiSourceMode } from '@/api/carbonApi';

export type NavigationTab =
  | 'overview'
  | 'audit'
  | 'ingestion'
  | 'map'
  | 'simulator'
  | 'reports'
  | 'parameters';

interface SidebarNavProps {
  activeTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  totalEmissionsTon: number;
  activeSimulationsCount: number;
  savedEmissionsTon: number;
  savedMoneyBRL: number;
  hasUploadedExtraBatch: boolean;
  totalDocsCount: number;
  dataSourceMode?: ApiSourceMode;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onSelectTab,
  totalEmissionsTon,
  activeSimulationsCount,
  savedEmissionsTon,
  savedMoneyBRL,
  dataSourceMode = 'API',
}) => {
  const navItems: {
    id: NavigationTab;
    label: string;
    icon: React.ElementType;
    indicator?: string;
    badgeColor?: string;
  }[] = [
    {
      id: 'overview',
      label: 'Visão Geral',
      icon: LayoutDashboard,
    },
    {
      id: 'audit',
      label: 'Auditoria & Cadeia Fiscal',
      icon: GitFork,
    },
    {
      id: 'map',
      label: 'Mapa & Vida Útil',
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
      id: 'reports',
      label: 'Laudos & Evidências',
      icon: FileCheck2,
    },
    {
      id: 'parameters',
      label: 'Parâmetros & Fatores',
      icon: Settings2,
    },
    {
      id: 'ingestion',
      label: 'Importar XML (NF-e)',
      icon: UploadCloud,
    },
  ];

  return (
    <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between select-none transition-colors">
      <div>
        {/* Minimalist Brand Header */}
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-white shrink-0">
            <Layers className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 block leading-none">
              CarbonEngine
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal mt-0.5 block truncate">
              Auditoria Fiscal de Perecíveis
            </span>
          </div>
        </div>

        {/* Clean Navigation Links */}
        <nav
          aria-label="Navegação principal"
          className="p-3 lg:p-4 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'shrink-0 lg:w-full flex items-center justify-between gap-2.5 rounded-lg px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer min-h-[38px]',
                  isActive
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    )}
                  />
                  <span className="whitespace-nowrap">{item.label}</span>
                </div>

                {item.indicator && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
                      item.badgeColor ?? 'bg-emerald-600 text-white'
                    )}
                  >
                    {item.indicator}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Subtle Bottom Summary */}
      <div className="hidden lg:block p-4 m-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Impacto Climático
          </span>
          <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
            {dataSourceMode === 'API' ? 'API .NET' : 'Mock'}
          </span>
        </div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
            {formatNumber(totalEmissionsTon, 1)}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            t CO2e
          </span>
        </div>
        {activeSimulationsCount > 0 ? (
          <span className="mt-1.5 inline-block text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            Recuperado: {formatCurrency(savedMoneyBRL)}
          </span>
        ) : (
          <span className="mt-1.5 inline-block text-[11px] text-slate-400 dark:text-slate-500">
            Embedded + Frete + Aterro
          </span>
        )}
      </div>
    </aside>
  );
};
