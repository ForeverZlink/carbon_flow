import React, { useState } from 'react';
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
import { Card } from '@/components/ui/primitives';
import { SupplierNode, MonthlyTrendPoint } from '@/types/carbon';
import { formatNumber } from '@/lib/utils';

interface AnalyticsChartsProps {
  suppliers: SupplierNode[];
  monthlyData: MonthlyTrendPoint[];
  economiaProjetadaTon: number;
}

const DONUT_COLORS = ['#DC2626', '#D97706', '#059669', '#64748B'];

const MOTIVOS_DEVOLUCAO_IA = [
  { name: 'Atraso na Janela de Doca (> 4h)', value: 42 },
  { name: 'Oscilação de Frio no Baú (> 8°C)', value: 28 },
  { name: 'Maturação Avançada / Brix', value: 19 },
  { name: 'Divergência Cadastro EDI (CX/KG)', value: 11 },
];

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({
  suppliers,
  monthlyData,
  economiaProjetadaTon,
}) => {
  const [chartView, setChartView] = useState<'stacked' | 'trend'>('stacked');

  const supplierBarData = suppliers.map((s) => ({
    nome: `${s.cidade} (${s.taxaDevolucaoPct}% Dev)`,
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
        Math.max(10, totalOriginal - monthlySaving).toFixed(1)
      ),
    };
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left 7 Cols: Alimento Perdido vs Frete Morto */}
      <Card className="lg:col-span-7 p-6 border-slate-200/70 shadow-none flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {chartView === 'stacked'
                ? 'Carbono da Quebra por Rota: Alimento Descartado vs. Frete Morto'
                : 'Redução Mensal com Prevenção e Escoamento em Rota (t CO2e)'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {chartView === 'stacked'
                ? 'Perder o alimento (cultivo + metano em aterro) emite até 60x mais CO2e do que apenas o diesel do caminhão'
                : 'Comparativo entre a quebra histórica e o cenário com bloqueio preventivo + escoamento em 15 km'}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              onClick={() => setChartView('stacked')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                chartView === 'stacked'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Por Rota / Loja
            </button>
            <button
              onClick={() => setChartView('trend')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                chartView === 'trend'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Evolução Mensal
            </button>
          </div>
        </div>

        <div className="h-[250px] w-full">
          {chartView === 'stacked' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={supplierBarData}
                margin={{ top: 4, right: 10, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#F1F5F9"
                  vertical={false}
                />
                <XAxis
                  dataKey="nome"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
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
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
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
                  name="Alimento Perdido + Metano Aterro (NCM 07/08)"
                  stackId="a"
                  fill="#047857"
                  barSize={34}
                />
                <Bar
                  dataKey="freteMorto"
                  name="Frete Morto Ida e Volta (CT-e)"
                  stackId="a"
                  fill="#D97706"
                  radius={[4, 4, 0, 0]}
                  barSize={34}
                />
              </BarChart>
            </ResponsiveContainer>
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
                  stroke="#F1F5F9"
                  vertical={false}
                />
                <XAxis
                  dataKey="mes"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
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
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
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
                  name="Quebra Histórica (Sem Ação)"
                  stroke="#94A3B8"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                  fill="none"
                />
                <Area
                  type="monotone"
                  dataKey="aposOtimizacaoTon"
                  name="Impacto após Prevenção / Escoamento 15km"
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
      <Card className="lg:col-span-5 p-6 border-slate-200/70 shadow-none flex flex-col justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Causas de Devolução Lidas pela IA (&lt;infCpl&gt;)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Por que os supermercados estão recusando a carga na doca
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4 my-auto py-2">
          <div className="sm:col-span-5 h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={MOTIVOS_DEVOLUCAO_IA}
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {MOTIVOS_DEVOLUCAO_IA.map((entry, index) => (
                    <Cell
                      key={`cell-${entry.name}`}
                      fill={DONUT_COLORS[index % DONUT_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => [`${value}% das devoluções`, 'Incidência']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="sm:col-span-7 space-y-2.5">
            {MOTIVOS_DEVOLUCAO_IA.map((item, idx) => (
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
                  <span className="text-slate-600 truncate">{item.name}</span>
                </div>
                <div className="font-mono font-semibold text-slate-900 shrink-0 ml-2">
                  {item.value}%
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
};
