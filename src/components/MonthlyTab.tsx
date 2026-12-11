import { useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonthlySummaryRow } from '../types';
import { formatSignedYen, formatYearMonthJP, formatYen } from '../lib/accounting';
import { exportMonthlySummaryCsv } from '../lib/csv';

interface Props {
  rows: MonthlySummaryRow[];
  onSelectMonth: (yearMonth: string) => void;
}

type RangeMode = 'all' | '24m' | '12m';

export function MonthlyTab({ rows, onSelectMonth }: Props) {
  const [range, setRange] = useState<RangeMode>('all');

  const chartData =
    range === '12m' ? rows.slice(-12) : range === '24m' ? rows.slice(-24) : rows;

  const totalIncome = rows.reduce((s, r) => s + r.realIncome, 0);
  const totalExpense = rows.reduce((s, r) => s + r.realExpense, 0);
  const finalCumulative = rows.length > 0 ? rows[rows.length - 1].cumulativeProfit : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">月次サマリ</h1>
          <p className="text-sm text-slate-500">
            開始月からの通算累計損益（リセットなし）と月別の収支推移
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportMonthlySummaryCsv(rows)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          月次サマリをCSV出力
        </button>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">通算 実収入（全{rows.length}ヶ月）</div>
          <div className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums">
            {formatYen(totalIncome)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">通算 実質支出</div>
          <div className="mt-2 text-2xl font-bold text-rose-600 tabular-nums">
            {formatYen(totalExpense)}
          </div>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 shadow-xs">
          <div className="text-xs font-semibold text-indigo-700">
            開始時からの通算累計損益
          </div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              finalCumulative >= 0 ? 'text-indigo-700' : 'text-rose-700'
            }`}
          >
            {formatSignedYen(finalCumulative)}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">月別収支 ＆ 通算累計損益グラフ</h2>
            <p className="text-xs text-slate-500">
              棒グラフ＝月次実収入・実質支出 / 折れ線＝開始時からの累計損益
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            {(
              [
                ['12m', '直近12ヶ月'],
                ['24m', '直近24ヶ月'],
                ['all', '全期間'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRange(k)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  range === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="yearMonth"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={(v: string) => v.slice(2).replace('-', '/')}
              />
              <YAxis
                yAxisId="monthly"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={(v: number) => `${Math.round(v / 10000)}万`}
              />
              <YAxis
                yAxisId="cumulative"
                orientation="right"
                tick={{ fontSize: 11, fill: '#4f46e5' }}
                tickFormatter={(v: number) => `${Math.round(v / 10000)}万`}
              />
              <ReferenceLine yAxisId="cumulative" y={0} stroke="#cbd5e1" />
              <Tooltip
                labelFormatter={(label: string) => formatYearMonthJP(label)}
                formatter={(value: number, name: string) => [formatYen(value), name]}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                yAxisId="monthly"
                dataKey="realIncome"
                name="実収入"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
              />
              <Bar
                yAxisId="monthly"
                dataKey="realExpense"
                name="実質支出"
                fill="#fb7185"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
              />
              <Line
                yAxisId="cumulative"
                type="monotone"
                dataKey="cumulativeProfit"
                name="累計損益（開始時〜）"
                stroke="#4f46e5"
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table (newest first) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-base font-bold text-slate-900">月別一覧（行クリックで該当月の取引を表示）</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">年月</th>
                <th className="px-4 py-3 text-right">実収入</th>
                <th className="px-4 py-3 text-right">実質支出</th>
                <th className="px-4 py-3 text-right">月次収支</th>
                <th className="px-4 py-3 text-right">累計損益（開始時〜）</th>
                <th className="px-4 py-3 text-right">件数</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...rows].reverse().map((row) => (
                <tr
                  key={row.yearMonth}
                  onClick={() => onSelectMonth(row.yearMonth)}
                  className="cursor-pointer transition hover:bg-indigo-50/40"
                >
                  <td className="px-4 py-2.5 font-semibold text-slate-900">
                    {formatYearMonthJP(row.yearMonth)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-emerald-600 tabular-nums">
                    {formatYen(row.realIncome)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-800 tabular-nums">
                    {formatYen(row.realExpense)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                      row.netBalance >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedYen(row.netBalance)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                      row.cumulativeProfit >= 0 ? 'text-indigo-700' : 'text-rose-700'
                    }`}
                  >
                    {formatSignedYen(row.cumulativeProfit)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-xs text-slate-400 tabular-nums">
                    {row.txCount}件
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
