import React from 'react';
import {
  LayoutDashboard,
  GitFork,
  UploadCloud,
  MapPin,
  Settings2,
} from 'lucide-react';
import { cn, formatCurrency, formatNumber } from '@/lib/utils';
import { ApiSourceMode } from '@/api/carbonApi';

export type NavigationTab =
  | 'overview'
  | 'ingestion'
  | 'audit'
  | 'map'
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
      id: 'ingestion',
      label: 'Importar Notas (XML)',
      icon: UploadCloud,
    },
    {
      id: 'audit',
      label: 'Conferir Devoluções',
      icon: GitFork,
    },
    {
      id: 'map',
      label: 'Mapa de Resgate',
      icon: MapPin,
      indicator:
        activeSimulationsCount > 0
          ? `-${formatNumber(savedEmissionsTon, 1)}t`
          : undefined,
    },
  ];

  return (
    <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/95 backdrop-blur-md flex flex-col justify-between select-none transition-colors">
      <div>
        {/* Unified CarbonFlow Brand Header */}
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800">
          <svg
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-8 w-8 shrink-0"
            aria-hidden="true"
          >
            <rect
              x="1"
              y="1"
              width="34"
              height="34"
              rx="9"
              className="fill-slate-950 dark:fill-emerald-950 stroke-slate-950 dark:stroke-emerald-800"
              strokeWidth="1.25"
            />
            <path
              d="M11 12.5H21.5C23.9853 12.5 26 14.5147 26 17C26 19.4853 23.9853 21.5 21.5 21.5H14.5"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M17.5 18.5L14 21.5L17.5 24.5"
              stroke="#34D399"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="11" cy="12.5" r="2.25" fill="#34D399" />
            <circle cx="25" cy="12.5" r="1.75" fill="#94A3B8" />
          </svg>
          <div className="min-w-0">
            <span className="font-display text-base font-extrabold tracking-tight text-slate-950 dark:text-slate-100 block leading-none">
              CarbonFlow
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1 block truncate">
              Logística &amp; Auditoria
            </span>
          </div>
        </div>

        {/* Modern Pill Navigation */}
        <nav
          aria-label="Navegação principal"
          className="p-3 lg:p-4 flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible"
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
                  'shrink-0 lg:w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-all cursor-pointer min-h-[40px]',
                  isActive
                    ? 'bg-slate-950 text-white font-semibold shadow-subtle dark:bg-emerald-500/15 dark:text-emerald-300 dark:border dark:border-emerald-500/30'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-slate-100'
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive
                        ? 'text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    )}
                  />
                  <span className="whitespace-nowrap">{item.label}</span>
                </div>

                {item.indicator && (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
                      item.badgeColor ?? 'bg-emerald-500 text-slate-950'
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

      {/* Footer: Settings + Dark Bento Climate Card */}
      <div className="p-3 lg:p-4 space-y-3 border-t border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => onSelectTab('parameters')}
          aria-current={activeTab === 'parameters' ? 'page' : undefined}
          className={cn(
            'w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-all cursor-pointer',
            activeTab === 'parameters'
              ? 'bg-slate-950 text-white font-semibold shadow-subtle dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-slate-100'
          )}
        >
          <span className="inline-flex items-center gap-2.5">
            <Settings2
              className={cn(
                'h-4 w-4 shrink-0',
                activeTab === 'parameters' ? 'text-emerald-400' : 'text-slate-400'
              )}
            />
            <span>Configurações</span>
          </span>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
            {dataSourceMode === 'API' ? 'API' : 'Mock'}
          </span>
        </button>

        <div className="hidden lg:block p-4 rounded-2xl bg-slate-950 text-white shadow-subtle">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-400">
              Impacto Mapeado
            </span>
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold text-white">
              {formatNumber(totalEmissionsTon, 1)}
            </span>
            <span className="text-xs font-medium text-emerald-400">
              t CO₂e
            </span>
          </div>
          {activeSimulationsCount > 0 ? (
            <span className="mt-1.5 inline-block text-[11px] font-semibold text-emerald-400">
              Recuperado: {formatCurrency(savedMoneyBRL)}
            </span>
          ) : (
            <span className="mt-1.5 inline-block text-[11px] text-slate-400">
              Carga + Frete + Destinação
            </span>
          )}
        </div>
      </div>
    </aside>
  );
};
