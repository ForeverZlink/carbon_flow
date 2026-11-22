import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, X, Check, ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/primitives';

export interface AutocompleteOption {
  id: string;
  label: string;
  subtitle?: string;
  badgeText?: string;
  badgeVariant?: 'emerald' | 'amber' | 'crimson' | 'slate';
  metaRight?: string;
  /** Texto adicional indexado na busca (chave 44 dígitos, cliente, produto, município, etc.) */
  searchText: string;
  /** Valor preenchido no input quando o modo é freeText (ex.: filtro de tabela) */
  filterValue?: string;
}

export interface NoteAutocompleteProps {
  options: AutocompleteOption[];
  /** Modo seleção (combobox): id selecionado atualmente */
  selectedId?: string;
  onSelect?: (option: AutocompleteOption) => void;
  /** Modo texto livre (filtro de busca com sugestões): valor controlado do texto */
  freeTextValue?: string;
  onFreeTextChange?: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  ariaLabel?: string;
  className?: string;
}

export const NoteAutocomplete: React.FC<NoteAutocompleteProps> = ({
  options,
  selectedId,
  onSelect,
  freeTextValue,
  onFreeTextChange,
  placeholder = 'Buscar nota por número, chave, cliente ou cidade...',
  emptyMessage = 'Nenhuma nota encontrada para essa busca.',
  ariaLabel = 'Buscar nota fiscal',
  className = '',
}) => {
  const isFreeTextMode = typeof onFreeTextChange === 'function';
  const [open, setOpen] = useState(false);
  const [localQuery, setLocalQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => (selectedId ? options.find((o) => o.id === selectedId) ?? null : null),
    [options, selectedId]
  );

  const query = isFreeTextMode ? freeTextValue ?? '' : localQuery;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 30);
    const terms = q.split(/\s+/).filter(Boolean);
    return options
      .filter((opt) => {
        const hay = `${opt.label} ${opt.subtitle ?? ''} ${opt.searchText}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 30);
  }, [options, query]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [query, open]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        if (!isFreeTextMode) {
          setLocalQuery('');
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isFreeTextMode]);

  const handleSelectOption = (opt: AutocompleteOption) => {
    if (isFreeTextMode) {
      onFreeTextChange?.(opt.filterValue ?? opt.label);
    }
    onSelect?.(opt);
    setLocalQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (e.key === 'Enter') {
      if (open && filteredOptions[highlightedIndex]) {
        e.preventDefault();
        handleSelectOption(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      if (!isFreeTextMode) {
        setLocalQuery('');
      }
      inputRef.current?.blur();
    }
  };

  const displayValue = isFreeTextMode
    ? query
    : open
    ? localQuery
    : selectedOption?.label ?? '';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          value={displayValue}
          onFocus={() => {
            setOpen(true);
            if (!isFreeTextMode) {
              setLocalQuery('');
            }
          }}
          onChange={(e) => {
            const val = e.target.value;
            if (isFreeTextMode) {
              onFreeTextChange?.(val);
            } else {
              setLocalQuery(val);
            }
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            !isFreeTextMode && selectedOption && open
              ? `Atual: ${selectedOption.label} — digite para filtrar...`
              : placeholder
          }
          className="w-full h-9 pl-9 pr-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15 transition-colors"
        />

        {(isFreeTextMode ? Boolean(query) : Boolean(localQuery)) ? (
          <button
            type="button"
            onClick={() => {
              if (isFreeTextMode) {
                onFreeTextChange?.('');
              } else {
                setLocalQuery('');
              }
              inputRef.current?.focus();
            }}
            aria-label="Limpar busca"
            className="absolute right-2.5 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              if (open) {
                setOpen(false);
                if (!isFreeTextMode) setLocalQuery('');
              } else {
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
            aria-label="Abrir lista de notas"
            className="absolute right-2.5 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 z-[600] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
            <span>
              {filteredOptions.length} de {options.length} nota(s)
            </span>
            <span>↑↓ navegar • Enter selecionar</span>
          </div>

          {filteredOptions.length === 0 ? (
            <div className="px-3.5 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
              {emptyMessage}
            </div>
          ) : (
            <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredOptions.map((opt, idx) => {
                const isSelected = !isFreeTextMode && opt.id === selectedId;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <li
                    key={opt.id}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectOption(opt);
                    }}
                    className={`px-3 py-2.5 cursor-pointer transition-colors flex items-center justify-between gap-2.5 ${
                      isHighlighted
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {opt.label}
                        </span>
                        {opt.badgeText && (
                          <Badge
                            variant={opt.badgeVariant ?? 'slate'}
                            className="text-[10px] py-0 px-1.5 shrink-0"
                          >
                            {opt.badgeText}
                          </Badge>
                        )}
                      </div>
                      {opt.subtitle && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {opt.subtitle}
                        </div>
                      )}
                    </div>

                    {opt.metaRight && (
                      <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        {opt.metaRight}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

