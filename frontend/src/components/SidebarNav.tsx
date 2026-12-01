import React from 'react';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  GitFork,
  UploadCloud,
  MapPin,
  Settings2,
  BookOpen,
} from 'lucide-react';
import { cn, formatCurrency, formatNumber } from '@/lib/utils';
import { ApiSourceMode } from '@/api/carbonApi';

export type NavigationTab =
  | 'overview'
  | 'ingestion'
  | 'audit'
  | 'map'
  | 'how-it-works'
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
    {
      id: 'how-it-works',
      label: 'Como Funciona',
      icon: BookOpen,
    },
  ];

  return (
    <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800/90 bg-white/90 dark:bg-slate-900/95 backdrop-blur-md flex flex-col justify-between select-none transition-colors">
      <div>
        {/* Unified CarbonFlow Brand Header */}
        <div className="h-16 px-5 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            className="flex items-center gap-3 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 rounded-xl cursor-pointer"
          >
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
          </button>
        </div>

        {/* Modern Fluid Pill Navigation */}
        <nav
          aria-label="Navegação principal"
          className="no-scrollbar p-2.5 lg:p-3.5 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible"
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
                  'relative shrink-0 lg:w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer min-h-[40px]',
                  isActive
                    ? 'text-white dark:text-emerald-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-950 dark:hover:text-slate-100'
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-slate-950 shadow-subtle dark:bg-emerald-500/15 dark:border dark:border-emerald-500/30"
                  />
                )}

                <div className="relative z-10 flex items-center gap-2.5">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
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
                      'relative z-10 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
                      item.badgeColor ?? 'bg-emerald-500 text-slate-950'
                    )}
                  >
                    {item.indicator}
                  </span>
                )}
              </button>
            );
          })}

          {/* Mobile-only Settings shortcut in horizontal nav */}
          <button
            type="button"
            onClick={() => onSelectTab('parameters')}
            aria-current={activeTab === 'parameters' ? 'page' : undefined}
            className={cn(
              'relative lg:hidden shrink-0 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer min-h-[40px]',
              activeTab === 'parameters'
                ? 'text-white dark:text-emerald-300 font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
            )}
          >
            {activeTab === 'parameters' && (
              <motion.span
                layoutId="sidebar-active-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-0 rounded-xl bg-slate-950 shadow-subtle dark:bg-emerald-500/15 dark:border dark:border-emerald-500/30"
              />
            )}
            <Settings2
              className={cn(
                'relative z-10 h-4 w-4 shrink-0',
                activeTab === 'parameters' ? 'text-emerald-400' : 'text-slate-400'
              )}
            />
            <span className="relative z-10 whitespace-nowrap">Configurações</span>
          </button>
        </nav>
      </div>

      {/* Desktop Footer: Settings + Dark Bento Climate Card */}
      <div className="hidden lg:block p-3.5 space-y-3 border-t border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => onSelectTab('parameters')}
          aria-current={activeTab === 'parameters' ? 'page' : undefined}
          className={cn(
            'relative w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer',
            activeTab === 'parameters'
              ? 'text-white dark:text-emerald-300 font-semibold'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-950 dark:hover:text-slate-100'
          )}
        >
          {activeTab === 'parameters' && (
            <motion.span
              layoutId="sidebar-active-pill"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-0 rounded-xl bg-slate-950 shadow-subtle dark:bg-emerald-500/15 dark:border dark:border-emerald-500/30"
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-2.5">
            <Settings2
              className={cn(
                'h-4 w-4 shrink-0',
                activeTab === 'parameters' ? 'text-emerald-400' : 'text-slate-400'
              )}
            />
            <span>Configurações</span>
          </span>
          <span
            className={cn(
              'relative z-10 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
              activeTab === 'parameters'
                ? 'bg-white/15 text-white dark:bg-emerald-500/20 dark:text-emerald-200'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            )}
          >
            {dataSourceMode === 'API' ? 'API' : 'Demo'}
          </span>
        </button>

        <div className="p-4 rounded-2xl bg-slate-950 text-white shadow-subtle border border-slate-900 dark:border-slate-800">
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
