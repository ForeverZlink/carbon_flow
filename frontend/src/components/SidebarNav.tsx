import React from 'react';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  GitFork,
  UploadCloud,
  MapPin,
  Settings2,
  BookOpen,
  Trees,
} from 'lucide-react';
import { cn, formatCurrency, formatNumber } from '@/lib/utils';
import { ApiSourceMode } from '@/api/carbonApi';
import { MiniForestCanopySvg } from '@/components/ui/NatureArtwork';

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
    <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[#D6E4D1] dark:border-[#1B3F31] bg-white/90 dark:bg-[#0B2018]/95 backdrop-blur-md flex flex-col justify-between select-none transition-colors">
      <div>
        {/* Botanical CarbonFlow Brand Header */}
        <div className="h-16 px-5 flex items-center justify-between gap-3 border-b border-[#E5EFE1] dark:border-[#18382B]">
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
                rx="10"
                fill="#15803D"
                stroke="#0F291E"
                strokeWidth="1.5"
              />
              {/* Cartoon Leaf + Clean Route */}
              <path
                d="M10.5 25.5C10.5 15.8 16.8 10 26 10C26 19.2 19.8 25.5 10.5 25.5Z"
                fill="#4ADE80"
                fillOpacity="0.35"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M10.5 25.5L19.5 16.5"
                stroke="#FEF08A"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="10.5" cy="25.5" r="2.2" fill="#FFFFFF" />
              <circle cx="25.5" cy="10.5" r="2.4" fill="#FBBF24" />
            </svg>
            <div className="min-w-0">
              <span className="font-display text-base font-extrabold tracking-tight text-[#11241A] dark:text-emerald-50 block leading-none">
                CarbonFlow
              </span>
              <span className="text-[11px] text-emerald-800/75 dark:text-emerald-300/75 font-medium mt-1 block truncate">
                Logística &amp; Natureza Viva
              </span>
            </div>
          </button>
        </div>

        {/* Modern Fluid Forest Pill Navigation */}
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
                    ? 'text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[#EAF4E7] dark:hover:bg-[#133327] hover:text-[#14532D] dark:hover:text-white'
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-[#15803D] shadow-subtle border border-[#14532D]/40 dark:bg-emerald-600 dark:border-emerald-400/30"
                  />
                )}

                <div className="relative z-10 flex items-center gap-2.5">
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      isActive
                        ? 'text-[#FDE68A]'
                        : 'text-emerald-700/70 dark:text-emerald-400/70'
                    )}
                  />
                  <span className="whitespace-nowrap">{item.label}</span>
                </div>

                {item.indicator && (
                  <span
                    className={cn(
                      'relative z-10 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold',
                      item.badgeColor ?? 'bg-[#FBBF24] text-[#11241A]'
                    )}
                  >
                    {item.indicator}
                  </span>
                )}
              </button>
            );
          })}

          {/* Mobile-only Settings shortcut */}
          <button
            type="button"
            onClick={() => onSelectTab('parameters')}
            aria-current={activeTab === 'parameters' ? 'page' : undefined}
            className={cn(
              'relative lg:hidden shrink-0 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer min-h-[40px]',
              activeTab === 'parameters'
                ? 'text-white font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-[#EAF4E7] dark:hover:bg-[#133327]'
            )}
          >
            {activeTab === 'parameters' && (
              <motion.span
                layoutId="sidebar-active-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-0 rounded-xl bg-[#15803D] shadow-subtle dark:bg-emerald-600"
              />
            )}
            <Settings2
              className={cn(
                'relative z-10 h-4 w-4 shrink-0',
                activeTab === 'parameters' ? 'text-[#FDE68A]' : 'text-emerald-700/70'
              )}
            />
            <span className="relative z-10 whitespace-nowrap">Configurações</span>
          </button>
        </nav>
      </div>

      {/* Desktop Footer: Settings + Cartoon Forest Canopy Card */}
      <div className="hidden lg:block p-3.5 space-y-3 border-t border-[#E5EFE1] dark:border-[#18382B]">
        <button
          type="button"
          onClick={() => onSelectTab('parameters')}
          aria-current={activeTab === 'parameters' ? 'page' : undefined}
          className={cn(
            'relative w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer',
            activeTab === 'parameters'
              ? 'text-white font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:bg-[#EAF4E7] dark:hover:bg-[#133327] hover:text-[#14532D] dark:hover:text-white'
          )}
        >
          {activeTab === 'parameters' && (
            <motion.span
              layoutId="sidebar-active-pill"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-0 rounded-xl bg-[#15803D] shadow-subtle dark:bg-emerald-600"
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-2.5">
            <Settings2
              className={cn(
                'h-4 w-4 shrink-0',
                activeTab === 'parameters'
                  ? 'text-[#FDE68A]'
                  : 'text-emerald-700/70 dark:text-emerald-400/70'
              )}
            />
            <span>Configurações</span>
          </span>
          <span
            className={cn(
              'relative z-10 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
              activeTab === 'parameters'
                ? 'bg-white/20 text-white'
                : 'bg-[#E6F4EA] dark:bg-[#15382B] text-[#14532D] dark:text-emerald-300'
            )}
          >
            {dataSourceMode === 'API' ? 'API' : 'Demo'}
          </span>
        </button>

        {/* Illustrated Nature Canopy Widget */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#0E2E20] to-[#091F16] text-white shadow-subtle border border-[#1B4A35]">
          <div className="p-4 pb-1.5 relative z-10">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-200">
                <Trees className="h-3.5 w-3.5 text-[#4ADE80]" />
                Natureza Protegida
              </span>
              <span className="h-2 w-2 rounded-full bg-[#4ADE80]" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="font-mono text-xl font-bold text-white">
                {formatNumber(totalEmissionsTon, 1)}
              </span>
              <span className="text-xs font-semibold text-[#86EFAC]">
                t CO₂e
              </span>
            </div>
            {activeSimulationsCount > 0 ? (
              <span className="mt-1 inline-block text-[11px] font-semibold text-[#FDE68A]">
                Recuperado: {formatCurrency(savedMoneyBRL)}
              </span>
            ) : (
              <span className="mt-1 inline-block text-[11px] text-emerald-200/80">
                Menos fumaça e desperdício
              </span>
            )}
          </div>

          <MiniForestCanopySvg className="w-full h-14 -mt-1 block" />
        </div>
      </div>
    </aside>
  );
};
