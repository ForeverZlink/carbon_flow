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
  { href: '#como-funciona', label: 'Como Funciona' },
  { href: '#setores', label: 'Onde Atua' },
  { href: '#simulador', label: 'Simulador' },
];

export function Navbar({ onOpenStory }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleOpenStory = () => {
    setMobileMenuOpen(false);
    onOpenStory();
  };

  return (
        <header className="fixed top-0 inset-x-0 z-40 px-4 pt-3 sm:px-6">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 px-4 sm:px-5 backdrop-blur-md shadow-[0_8px_30px_rgb(15,23,42,0.04)]">
            <a
              href="#inicio"
              className="flex items-center gap-2.5 text-base font-extrabold tracking-tight text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-none"
            >
              <CarbonLogo className="h-7 w-7 shrink-0" />
              <span>CarbonFlow</span>
            </a>

            <nav
              aria-label="Navegação principal"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
            >
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="transition-colors duration-150 hover:text-slate-950"
                >
                  {item.label}
                </a>
              ))}
            </nav>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenStory}
                  className="hidden sm:inline-flex items-center justify-center rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                >
                  Resumo em 1 min
                </button>

                <a
                  href={APP_DEMO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-slate-800 whitespace-nowrap"
                >
                  <span>Ver Demo ao Vivo</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((prev) => !prev)}
                  aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
                  aria-expanded={mobileMenuOpen}
                  className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900"
                >
                  {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mobileMenuOpen && (
                <div className="mx-auto mt-2 max-w-6xl md:hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-lg space-y-3">
                  <nav aria-label="Navegação móvel" className="flex flex-col gap-1">
                    {NAV_LINKS.map((item) => (
                      <a
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
                      >
                        {item.label}
                      </a>
                    ))}
                  </nav>
                  <button
                    type="button"
                    onClick={handleOpenStory}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-900"
                  >
                    Resumo Rápido (1 min)
                  </button>
                </div>
      )}
              </header>
            );
}
