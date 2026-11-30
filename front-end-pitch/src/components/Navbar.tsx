import { useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { CarbonLogo } from './CarbonLogo';

interface NavbarProps {
  onOpenStory: () => void;
}

const APP_DEMO_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_APP_URL ??
  'http://localhost:5173';

const NAV_LINKS = [
  { href: '#problema', label: 'O Problema' },
  { href: '#arquitetura', label: 'Produto' },
  { href: '#setores', label: 'Setores' },
  { href: '#simulador', label: 'Calculadora de ROI' },
];

export function Navbar({ onOpenStory }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleOpenStory = () => {
    setMobileMenuOpen(false);
    onOpenStory();
  };

  return (
    <header className="fixed top-0 inset-x-0 z-40 h-16 border-b border-slate-900/10 bg-[#F7F6F2]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#inicio"
          className="flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded-md"
        >
          <CarbonLogo className="h-7 w-7 shrink-0" />
          <span>CarbonFlow</span>
          <span className="hidden sm:inline-block rounded border border-slate-900/15 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-slate-600">
            B2B Intelligence
          </span>
        </a>

        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="transition-colors duration-150 hover:text-slate-950 focus-visible:outline-none focus-visible:text-slate-950"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenStory}
            className="hidden sm:inline-flex items-center justify-center rounded-lg border border-slate-900/15 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer"
          >
            Resumo Executivo
          </button>

          <a
            href={APP_DEMO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 whitespace-nowrap"
          >
            <span>Abrir Plataforma</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-900/15 bg-white text-slate-900 transition-colors hover:bg-slate-100"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-b border-slate-900/10 bg-[#F7F6F2] px-4 py-4 space-y-3">
          <nav aria-label="Navegação móvel" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-900/5"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <button
            type="button"
            onClick={handleOpenStory}
            className="w-full rounded-lg border border-slate-900/15 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900"
          >
            Ver Resumo Executivo
          </button>
        </div>
      )}
    </header>
  );
}
