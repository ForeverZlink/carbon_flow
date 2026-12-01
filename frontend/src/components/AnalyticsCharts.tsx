import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Card, Skeleton, StatePanel } from '@/components/ui/primitives';
import { SupplierNode, MonthlyTrendPoint } from '@/types/carbon';
import { formatNumber } from '@/lib/utils';

interface AnalyticsChartsProps {
  suppliers: SupplierNode[];
  monthlyData: MonthlyTrendPoint[];
  causesData?: { name: string; value: number }[];
  economiaProjetadaTon: number;
  loading?: boolean;
}

const DONUT_COLORS = ['#DC2626', '#D97706', '#059669', '#64748B'];

const DEFAULT_MOTIVOS_DEVOLUCAO_IA = [
  { name: 'Atraso na Janela de Doca (> 4h)', value: 42 },
  { name: 'Oscilação de Frio no Baú (> 8°C)', value: 28 },
  { name: 'Maturação Avançada / Brix', value: 19 },
  { name: 'Divergência Cadastro EDI (CX/KG)', value: 11 },
];

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({
  suppliers,
  monthlyData,
  causesData,
  economiaProjetadaTon,
  loading = false,
}) => {
  const [chartView, setChartView] = useState<'stacked' | 'trend'>('stacked');

  const resolvedCauses =
    causesData !== undefined ? causesData : DEFAULT_MOTIVOS_DEVOLUCAO_IA;

  const supplierBarData = suppliers.map((s) => ({
    nome: `${s.cidade} (${s.taxaDevolucaoPct}%)`,
    alimentoAterro: Number(s.emissaoComprasTon.toFixed(1)),
    freteMorto: Number(s.emissaoFreteTon.toFixed(1)),
  }));

  const dynamicTrendData = monthlyData.map((pt, idx) => {
    const monthlySaving = idx >= 3 ? economiaProjetadaTon / 3 : 0;
    const totalOriginal = pt.comprasNfeTon + pt.freteCteTon;
    return {
      ...pt,
      totalOriginal: Number(totalOriginal.toFixed(1)),
      aposOtimizacaoTon: Number(
        Math.max(0, totalOriginal - monthlySaving).toFixed(1)
      ),
    };
  });

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 p-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
            <Skeleton className="h-8 w-44 rounded-xl" />
          </div>
          <div className="h-[250px] flex items-end justify-between gap-3 pt-6 px-2">
            {[55, 82, 40, 92, 68, 48].map((h, i) => (
              <Skeleton
                key={i}
                className="flex-1 rounded-t-xl"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </Card>
        <Card className="lg:col-span-5 p-6 space-y-6">
          <div className="space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <div className="h-[250px] flex flex-col items-center justify-center gap-4">
            <Skeleton className="h-36 w-36 rounded-full" />
            <div className="w-full space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left 7 Cols: Alimento Perdido vs Frete Morto */}
      <Card className="lg:col-span-7 p-6 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {chartView === 'stacked'
                ? 'Carbono por Rota: Alimento vs. Frete Morto'
                : 'Evolução Mensal (t CO2e)'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {chartView === 'stacked'
                ? 'Comparativo entre produção/aterro do alimento e diesel do retorno.'
                : 'Quebra histórica versus cenário com prevenção e escoamento.'}
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200/80 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800 p-1">
            {(['stacked', 'trend'] as const).map((mode) => {
              const active = chartView === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setChartView(mode)}
                  className={`relative px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'text-slate-950 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="analytics-chart-toggle"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-white dark:bg-slate-900 shadow-subtle"
                    />
                  )}
                  <span className="relative z-10">
                    {mode === 'stacked' ? 'Por Rota' : 'Evolução Mensal'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[250px] w-full">
          {chartView === 'stacked' ? (
            supplierBarData.length === 0 ? (
              <StatePanel
                variant="empty"
                title="Sem rotas auditadas"
                description="Os dados por rota aparecem assim que houver devoluções processadas."
                className="h-full"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={supplierBarData}
                  margin={{ top: 4, right: 10, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#E2E8F0"
                    strokeOpacity={0.5}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="nome"
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit=" t"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                    formatter={(value: number, name: string) => [
                      `${formatNumber(value, 1)} t CO2e`,
                      name,
                    ]}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                    iconType="circle"
                  />
                  <Bar
                    dataKey="alimentoAterro"
                    name="Alimento + Metano Aterro"
                    stackId="a"
                    fill="#047857"
                    barSize={34}
                  />
                  <Bar
                    dataKey="freteMorto"
                    name="Frete Morto (CT-e)"
                    stackId="a"
                    fill="#D97706"
                    radius={[4, 4, 0, 0]}
                    barSize={34}
                  />
                </BarChart>
              </ResponsiveContainer>
            )
          ) : dynamicTrendData.length === 0 ? (
            <StatePanel
              variant="empty"
              title="Sem histórico mensal"
              description="A série temporal será exibida quando houver auditorias registradas."
              className="h-full"
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={dynamicTrendData}
                margin={{ top: 4, right: 10, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="colorOpt" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#E2E8F0"
                  strokeOpacity={0.5}
                  vertical={false}
                />
                <XAxis
                  dataKey="mes"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  unit=" t"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                  formatter={(value: number, name: string) => [
                    `${formatNumber(value, 1)} t CO2e`,
                    name,
                  ]}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  iconType="circle"
                />
                <Area
                  type="monotone"
                  dataKey="totalOriginal"
                  name="Quebra Histórica"
                  stroke="#94A3B8"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                  fill="none"
                />
                <Area
                  type="monotone"
                  dataKey="aposOtimizacaoTon"
                  name="Após Prevenção / Escoamento"
                  stroke="#059669"
                  strokeWidth={2.2}
                  fillOpacity={1}
                  fill="url(#colorOpt)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Right 5 Cols: Motivos de Devolução extraídos via IA da tag <infCpl> */}
      <Card className="lg:col-span-5 p-6 flex flex-col justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Causas de Devolução (&lt;infCpl&gt;)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Classificação dos motivos de recusa na doca.
          </p>
        </div>

        {resolvedCauses.length === 0 ? (
          <StatePanel
            variant="empty"
            title="Sem causas classificadas"
            description="Quando houver devoluções auditadas, a distribuição dos motivos aparecerá aqui."
            className="my-auto"
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4 my-auto py-2">
            <div className="sm:col-span-5 h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={resolvedCauses}
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {resolvedCauses.map((entry, index) => (
                      <Cell
                        key={`cell-${entry.name}`}
                        fill={DONUT_COLORS[index % DONUT_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                    formatter={(value: number) => [
                      `${value}% das devoluções`,
                      'Incidência',
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="sm:col-span-7 space-y-2.5">
              {resolvedCauses.map((item, idx) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length],
                      }}
                    />
                    <span className="text-slate-600 dark:text-slate-300 truncate">
                      {item.name}
                    </span>
                  </div>
                  <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 shrink-0 ml-2">
                    {item.value}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
