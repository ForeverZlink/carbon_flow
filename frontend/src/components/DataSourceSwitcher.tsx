import React, { useState, useRef, useEffect } from 'react';
import {
  Database,
  Server,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import {
  ApiSourceMode,
  ApiStatusSnapshot,
  DEFAULT_API_BASE_URL,
  resetApiBaseUrl,
  setApiBaseUrl,
  setApiSourceMode,
  testarConexaoApi,
} from '@/api/carbonApi';
import { cn } from '@/lib/utils';

interface DataSourceSwitcherProps {
  status: ApiStatusSnapshot;
  onModeChanged: (mode: ApiSourceMode) => void;
  onRefreshData: () => void;
}

export const DataSourceSwitcher: React.FC<DataSourceSwitcherProps> = ({
  status,
  onModeChanged,
  onRefreshData,
}) => {
  const [open, setOpen] = useState(false);
  const [urlInput, setUrlInput] = useState(status.baseUrl);
  const [testing, setTesting] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setUrlInput(status.baseUrl);
  }, [status.baseUrl]);

  useEffect(() => {
    if (!open) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  const handleSelectMode = (mode: ApiSourceMode) => {
    if (mode !== status.mode) {
      setApiSourceMode(mode);
      onModeChanged(mode);
    }
  };

  const handleSaveUrlAndTest = async () => {
    setTesting(true);
    try {
      setApiBaseUrl(urlInput);
      if (status.mode !== 'API') {
        setApiSourceMode('API');
        onModeChanged('API');
      }
      await testarConexaoApi();
      onRefreshData();
    } finally {
      setTesting(false);
    }
  };

  const handleResetUrl = () => {
    const def = resetApiBaseUrl();
    setUrlInput(def);
    onRefreshData();
  };

  const isApi = status.mode === 'API';
  const dotColor = !isApi
    ? 'bg-slate-400 dark:bg-slate-500'
    : status.connectionState === 'online'
    ? 'bg-emerald-500'
    : status.connectionState === 'checking'
    ? 'bg-amber-400 animate-pulse'
    : 'bg-crimson-500';

  const statusText = !isApi
    ? 'Mock Local'
    : status.connectionState === 'online'
    ? 'API Online'
    : status.connectionState === 'checking'
    ? 'Conectando...'
    : status.connectionState === 'error'
    ? 'API Offline'
    : 'API .NET';

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5">
      {/* Seletor rápido segmentado: API Real | Mock */}
      <div
        role="group"
        aria-label="Selecionar fonte de dados"
        className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5"
      >
        <button
          type="button"
          onClick={() => handleSelectMode('API')}
          aria-pressed={isApi}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
            isApi
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-subtle'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          )}
        >
          <span className={cn('h-2 w-2 rounded-full shrink-0', isApi ? dotColor : 'bg-slate-300 dark:bg-slate-600')} />
          <span>API</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectMode('MOCK')}
          aria-pressed={!isApi}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
            !isApi
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-subtle'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          )}
        >
          <span>Mock</span>
        </button>
      </div>

      {/* Botão de detalhes / configuração da conexão */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Configurar fonte de dados e endereço da API"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-2.5 h-8 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
      >
        <span className={cn('h-2 w-2 rounded-full shrink-0', dotColor)} />
        <span className="hidden sm:inline">{statusText}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {/* Popover de configuração da Fonte de Dados */}
      {open && (
        <div className="absolute right-0 top-full mt-2 z-[950] w-[320px] sm:w-[360px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-elevated space-y-4 text-left">
          <div className="space-y-1">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Fonte de Dados do Aplicativo
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Alterne entre a API .NET real (sem fallback silencioso) e os dados
              mockados locais para demonstração.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSelectMode('API')}
              className={cn(
                'rounded-lg border p-2.5 text-left transition-colors cursor-pointer space-y-1',
                isApi
                  ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/40'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              )}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Server className="h-3.5 w-3.5 text-emerald-600" />
                API Back-end
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                Consome diretamente os endpoints /api/v1 do .NET.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleSelectMode('MOCK')}
              className={cn(
                'rounded-lg border p-2.5 text-left transition-colors cursor-pointer space-y-1',
                !isApi
                  ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/40'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              )}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Database className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
                Dados Mockados
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                Usa o conjunto demonstrativo local como antes.
              </p>
            </button>
          </div>

          {/* URL da API & Teste */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <label
                htmlFor="api-base-url-input"
                className="text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Endereço base da API (.NET)
              </label>
              {urlInput !== DEFAULT_API_BASE_URL && (
                <button
                  type="button"
                  onClick={handleResetUrl}
                  className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Padrão
                </button>
              )}
            </div>

            <input
              id="api-base-url-input"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="http://localhost:5250/api/v1"
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 font-mono text-[11px] text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none"
            />

            {isApi && status.connectionState === 'online' && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Conectado com sucesso em {status.baseUrl}</span>
              </div>
            )}

            {isApi && status.connectionState === 'error' && status.lastError && (
              <div className="flex items-start gap-1.5 text-[11px] text-crimson-600 dark:text-red-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span className="leading-snug">{status.lastError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpen(false)}
              >
                Fechar
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={testing}
                onClick={() => void handleSaveUrlAndTest()}
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5', testing && 'animate-spin')}
                />
                {testing ? 'Testando...' : 'Aplicar e Testar'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

