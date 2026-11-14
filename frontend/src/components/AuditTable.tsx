import React, { useState, useMemo } from 'react';
import {
  Search,
  Sparkles,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
} from '@/components/ui/primitives';
import { FiscalAuditRecord, DocumentType, WeightStatus } from '@/types/carbon';
import {
  formatAccessKey,
  formatCurrency,
  formatInteger,
  formatNumber,
} from '@/lib/utils';

interface AuditTableProps {
  records: FiscalAuditRecord[];
  supplierFilterId: string | null;
  onClearSupplierFilter: () => void;
}

export const AuditTable: React.FC<AuditTableProps> = ({
  records,
  supplierFilterId,
  onClearSupplierFilter,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | DocumentType>('ALL');
  const [weightStatusFilter, setWeightStatusFilter] = useState<'ALL' | WeightStatus>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [inspectedRecord, setInspectedRecord] = useState<FiscalAuditRecord | null>(null);

  const pageSize = 7;

  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      if (supplierFilterId && rec.supplierId !== supplierFilterId) {
        return false;
      }
      if (typeFilter !== 'ALL' && rec.tipo !== typeFilter) {
        return false;
      }
      if (weightStatusFilter !== 'ALL' && rec.statusPeso !== weightStatusFilter) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        return (
          rec.emitenteRazaoSocial.toLowerCase().includes(q) ||
          rec.emitenteCnpj.toLowerCase().includes(q) ||
          rec.codigoCliente.toLowerCase().includes(q) ||
          rec.itemCode.toLowerCase().includes(q) ||
          rec.ncmCodigo.toLowerCase().includes(q) ||
          rec.insumoDescricao.toLowerCase().includes(q) ||
          rec.motivoQuebraExtraidoIa.toLowerCase().includes(q) ||
          rec.numeroDoc.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [records, supplierFilterId, typeFilter, weightStatusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, safeCurrentPage]);

  return (
    <>
      <Card className="overflow-hidden border-slate-200/70 shadow-none bg-white">
        {/* Clean Search & Filter Bar */}
        <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Buscar por Código Cliente, Código do Item, NCM, Cliente ou Motivo..."
              className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 bg-slate-50/60 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-600 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {supplierFilterId && (
              <Badge
                variant="emerald"
                className="py-1 px-2.5 cursor-pointer"
                onClick={onClearSupplierFilter}
              >
                Loja selecionada no mapa
                <X className="h-3 w-3 ml-1" />
              </Badge>
            )}

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(
                ['ALL', 'NF-e Devolução (finNFe=4)', 'CT-e Frete Morto'] as const
              ).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setTypeFilter(t);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${typeFilter === t
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900'
                    }`}
                >
                  {t === 'ALL'
                    ? 'Todos'
                    : t === 'NF-e Devolução (finNFe=4)'
                      ? 'NF-e Devolução'
                      : 'CT-e Frete Morto'}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(['ALL', 'Direto XML', 'IA (<infCpl>)'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => {
                    setWeightStatusFilter(st);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${weightStatusFilter === st
                      ? 'bg-white text-emerald-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900'
                    }`}
                >
                  {st === 'ALL' ? 'Todos' : st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Clean Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-medium text-slate-500">
                <th className="py-3 px-4">NF Devolução ↔ NF Venda (&lt;refNFe&gt;)</th>
                <th className="py-3 px-3">CFOP / Tipo</th>
                <th className="py-3 px-4">Cliente (Código Cliente)</th>
                <th className="py-3 px-4">Perecível (Código do Item / NCM)</th>
                <th className="py-3 px-3 text-right">Quebra (kg / % Dev)</th>
                <th className="py-3 px-4">Motivo Extraído via IA (&lt;infCpl&gt;)</th>
                <th className="py-3 px-3">Leitura Peso</th>
                <th className="py-3 px-3 text-right">Prejuízo (R$)</th>
                <th className="py-3 px-4 text-right">CO2e Total (kg)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Nenhum registro encontrado.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => setInspectedRecord(rec)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    {/* 1. Par NF-e Devolução <-> NF-e Venda */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-mono font-semibold text-slate-900 block">
                        Dev Nº {rec.numeroDoc}
                      </span>
                      <span className="font-mono text-[10px] text-emerald-700">
                        ↳ Ref Venda: {rec.numeroNfeVendaOriginal}
                      </span>
                    </td>

                    {/* 2. CFOP / Tipo */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <Badge
                        variant={
                          rec.tipo.includes('NF-e') ? 'crimson' : 'amber'
                        }
                        className="font-mono"
                      >
                        CFOP {rec.cfop}
                      </Badge>
                    </td>

                    {/* 3. Cliente (Código Cliente) */}
                    <td className="py-3.5 px-4 max-w-[200px]">
                      <div className="font-medium text-slate-900 truncate">
                        {rec.emitenteRazaoSocial}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        Cód. Cliente: {rec.codigoCliente} • {rec.origemCidadeUf}
                      </div>
                    </td>

                    {/* 4. Perecível (Código do Item / NCM) */}
                    <td className="py-3.5 px-4 max-w-[230px]">
                      <div className="text-slate-800 truncate">
                        {rec.insumoDescricao}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        Cód. Item: {rec.itemCode} • NCM {rec.ncmCodigo}
                      </div>
                    </td>

                    {/* 5. Peso Perdido & % Dev */}
                    <td className="py-3.5 px-3 text-right font-mono whitespace-nowrap">
                      <span className="font-semibold text-slate-900 block">
                        {formatInteger(rec.pesoKg)} kg
                      </span>
                      <span className="text-[10px] text-crimson-600 font-semibold">
                        {rec.taxaDevNotaPct}% Dev
                      </span>
                    </td>

                    {/* 6. Motivo Extraído via IA (<infCpl>) */}
                    <td className="py-3.5 px-4 max-w-[220px]">
                      <span className="text-slate-800 font-medium block truncate">
                        {rec.motivoQuebraExtraidoIa}
                      </span>
                      <span className="text-[10px] text-slate-400 block truncate">
                        {rec.fatorFonteCientifica}
                      </span>
                    </td>

                    {/* 7. Status Peso */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {rec.statusPeso === 'Direto XML' ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          Direto
                        </span>
                      ) : (
                        <Badge variant="sage">
                          <Sparkles className="h-3 w-3 text-emerald-700" />
                          IA (&lt;infCpl&gt;)
                        </Badge>
                      )}
                    </td>

                    {/* 8. Prejuízo (R$) */}
                    <td className="py-3.5 px-3 text-right font-mono text-crimson-600 font-medium whitespace-nowrap">
                      {formatCurrency(rec.valorNotaBRL)}
                    </td>

                    {/* 9. CO2e Emitido */}
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-emerald-800 whitespace-nowrap">
                      {formatNumber(rec.co2eEmitidoKg, 1)} kg
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Pagination Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Mostrando {paginatedRecords.length} de {filteredRecords.length} documentos (clique em uma linha para inspecionar a devolução)
          </span>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={safeCurrentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono px-2">
              {safeCurrentPage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={safeCurrentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Responsive XML & <refNFe> Inspector Modal */}
      <Dialog
        open={Boolean(inspectedRecord)}
        onOpenChange={(open) => !open && setInspectedRecord(null)}
      >
        <DialogContent className="max-w-2xl">
          {inspectedRecord && (
            <div className="space-y-4 min-w-0 w-full pr-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2 pr-6">
                  <Badge variant="crimson">
                    {inspectedRecord.tipo} • CFOP {inspectedRecord.cfop}
                  </Badge>
                  <Badge variant="sage">
                    Código Cliente: {inspectedRecord.codigoCliente} • Código do Item:{' '}
                    {inspectedRecord.itemCode}
                  </Badge>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 break-words">
                  {inspectedRecord.emitenteRazaoSocial}
                </h3>
                <p className="font-mono text-[11px] text-slate-500 mt-1 break-all">
                  Chave Devolução: {formatAccessKey(inspectedRecord.chaveAcesso)}
                </p>
                <p className="font-mono text-[11px] text-emerald-700 mt-0.5 break-all">
                  ↳ Chave Venda Referenciada (&lt;refNFe&gt;):{' '}
                  {formatAccessKey(inspectedRecord.chaveNfeOriginalRef)}
                </p>
              </div>

              {/* 3-Part Formula Box */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5 sm:p-4 space-y-2 text-xs min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 font-medium">
                  <span>Equação do Custo Climático e Financeiro da Quebra</span>
                  <span className="text-crimson-600 font-mono font-semibold">
                    Prejuízo: {formatCurrency(inspectedRecord.valorNotaBRL)}
                  </span>
                </div>
                <div className="font-mono text-xs sm:text-sm font-semibold text-slate-900 pt-1 break-words">
                  Alimento + Aterro ({formatNumber(inspectedRecord.co2eAlimentoAterroKg, 1)} kg CO2e) + Frete Morto ({formatNumber(inspectedRecord.co2eFreteMortoKg, 1)} kg CO2e) ={' '}
                  <span className="text-emerald-700">
                    {formatNumber(inspectedRecord.co2eEmitidoKg, 1)} kg CO2e
                  </span>
                </div>
                {inspectedRecord.notaIaSanitizacao && (
                  <p className="text-emerald-800 pt-1 break-words leading-relaxed">
                    <strong>Extração IA (&lt;infCpl&gt;):</strong>{' '}
                    {inspectedRecord.notaIaSanitizacao}
                  </p>
                )}
              </div>

              {/* Responsive XML Snippet with line wrapping */}
              <div className="rounded-xl bg-slate-900 p-3.5 sm:p-4 font-mono text-[11px] text-slate-200 w-full overflow-x-auto">
                <pre className="leading-relaxed whitespace-pre-wrap break-all">
                  {`<infNFe Id="NFe${inspectedRecord.chaveAcesso}" versao="4.00">
  <ide>
    <finNFe>4</finNFe> <!-- 4 = Devolução de Mercadoria -->
    <NFref>
      <refNFe>${inspectedRecord.chaveNfeOriginalRef}</refNFe>
    </NFref>
  </ide>
  <det nItem="1">
    <prod>
      <cProd>${inspectedRecord.itemCode}</cProd>
      <xProd>${inspectedRecord.insumoDescricao}</xProd>
      <NCM>${inspectedRecord.ncmCodigo.replace(/\D/g, '')}</NCM>
      <CFOP>${inspectedRecord.cfop}</CFOP>
    </prod>
  </det>
  <infAdic>
    <infCpl>${inspectedRecord.textoInfCplOriginal}</infCpl>
  </infAdic>
</infNFe>`}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
