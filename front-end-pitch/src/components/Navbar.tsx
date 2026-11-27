import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { CarbonLogo } from './CarbonLogo';

interface NavbarProps {
  onOpenStory: () => void;
}

const NAV_LINKS = [
  { href: '#causa', label: 'A Causa' },
  { href: '#como-funciona', label: 'Como Funciona' },
  { href: '#simulador', label: 'Simulador' },
  { href: '#futuro', label: 'O Futuro' },
];

export function Navbar({ onOpenStory }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleOpenStory = () => {
    setMobileMenuOpen(false);
    onOpenStory();
  };

  return (
    <header className="fixed top-0 inset-x-0 z-40 h-16 border-b-2 border-[#111D18] bg-[#F5F2E9]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 md:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="#inicio"
          className="flex items-center gap-2 text-base sm:text-lg font-extrabold tracking-tight text-[#111D18] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-md"
        >
          <CarbonLogo className="h-7 w-7 sm:h-8 sm:w-8 shrink-0" />
          <span>CarbonEngine</span>
        </a>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#111D18]/80"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#111D18] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-[#EA580C] after:transition-transform after:duration-150 hover:after:scale-x-100 focus-visible:outline-none focus-visible:text-[#111D18]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenStory}
            className="inline-flex items-center justify-center rounded-lg border-2 border-[#111D18] bg-[#15803D] px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-bold text-white shadow-[3px_3px_0px_#111D18] transition-transform duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ver Apresentação
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border-2 border-[#111D18] bg-white text-[#111D18] transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b-2 border-[#111D18] bg-[#F5F2E9] px-4 py-4">
          <nav aria-label="Navegação móvel" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-bold text-[#111D18] transition-colors hover:bg-emerald-100"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
