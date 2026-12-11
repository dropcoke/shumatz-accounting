import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Category, CategorySummaryRow, Transaction } from '../types';
import {
  computeCategorySummary,
  formatSignedYen,
  formatYearMonthJP,
  formatYen,
  shiftYearMonth,
  type SummaryKindFilter,
  type SummaryPeriodMode,
} from '../lib/accounting';
import { exportCategorySummaryCsv } from '../lib/csv';

interface Props {
  categories: Category[];
  transactions: Transaction[];
  availableMonths: string[];
  defaultMonth: string;
  onSelectCategory: (categoryName: string, yearMonth: string) => void;
}

type SortKey =
  | 'categoryName'
  | 'total'
  | 'sharePercent'
  | 'monthlyAverage'
  | 'count'
  | 'averagePerTx'
  | 'periodBudget'
  | 'budgetDiff';

type SortDir = 'asc' | 'desc';

const BAR_COLORS = [
  '#4f46e5',
  '#6366f1',
  '#0ea5e9',
  '#14b8a6',
  '#10b981',
  '#f59e0b',
  '#f97316',
  '#f43f5e',
  '#8b5cf6',
  '#64748b',
];

export function CategorySummaryTab({
  categories,
  transactions,
  availableMonths,
  defaultMonth,
  onSelectCategory,
}: Props) {
  const availableYears = useMemo(
    () => [...new Set(availableMonths.map((ym) => ym.slice(0, 4)))].sort(),
    [availableMonths],
  );

  const [periodMode, setPeriodMode] = useState<SummaryPeriodMode>('year');
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [selectedYear, setSelectedYear] = useState(
    () => availableYears[availableYears.length - 1] ?? defaultMonth.slice(0, 4),
  );
  const [kindFilter, setKindFilter] = useState<SummaryKindFilter>('expense');
  const [hideZero, setHideZero] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>('total');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const periodValue =
    periodMode === 'month' ? selectedMonth : periodMode === 'year' ? selectedYear : '';

  const { rows, grandTotal, totalCount, monthCount } = useMemo(
    () =>
      computeCategorySummary(periodMode, periodValue, kindFilter, categories, transactions),
    [periodMode, periodValue, kindFilter, categories, transactions],
  );

  const displayRows = useMemo(() => {
    const filtered = hideZero ? rows.filter((r) => r.total !== 0 || r.count > 0) : rows;
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'categoryName') {
        cmp = a.categoryName.localeCompare(b.categoryName, 'ja');
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      if (cmp === 0) {
        cmp = b.total - a.total || a.categoryName.localeCompare(b.categoryName, 'ja');
        return cmp;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, hideZero, sortKey, sortDir]);

  const topChartData = useMemo(
    () =>
      [...rows]
        .filter((r) => r.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10)
        .map((r) => ({ name: r.categoryName, total: r.total })),
    [rows],
  );

  const topCategory = topChartData[0];

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'categoryName' ? 'asc' : 'desc');
    }
  };

  const periodLabel =
    periodMode === 'month'
      ? formatYearMonthJP(selectedMonth)
      : periodMode === 'year'
        ? `${selectedYear}年`
        : availableMonths.length > 0
          ? `${formatYearMonthJP(availableMonths[0])}〜${formatYearMonthJP(
              availableMonths[availableMonths.length - 1],
            )}`
          : '全期間';

  const periodFileSuffix =
    periodMode === 'month' ? selectedMonth : periodMode === 'year' ? selectedYear : 'all';

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-300" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-indigo-600" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-indigo-600" />
    );
  };

  const SortHeader = ({
    columnKey,
    label,
    align = 'right',
  }: {
    columnKey: SortKey;
    label: string;
    align?: 'left' | 'right';
  }) => {
    const active = sortKey === columnKey;
    return (
      <th className={`px-4 py-3 ${align === 'right' ? 'text-right' : 'text-left'}`}>
        <button
          type="button"
          onClick={() => handleSort(columnKey)}
          className={`inline-flex items-center gap-1 font-semibold transition hover:text-indigo-600 ${
            align === 'right' ? 'flex-row-reverse' : ''
          } ${active ? 'text-indigo-700' : 'text-slate-500'}`}
        >
          <span>{label}</span>
          {renderSortIcon(columnKey)}
        </button>
      </th>
    );
  };

  const shiftYear = (delta: number) => {
    const next = String(Number(selectedYear) + delta);
    setSelectedYear(next);
  };

  const totalBudget = displayRows.reduce((s, r) => s + r.periodBudget, 0);
  const totalBudgetDiff =
    kindFilter === 'expense' ? totalBudget - grandTotal : grandTotal - totalBudget;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">科目サマリ</h1>
          <p className="text-sm text-slate-500">
            {periodLabel}の科目別集計（見出しクリックで昇順・降順ソート／行クリックで明細表示）
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            exportCategorySummaryCsv(
              periodFileSuffix,
              kindFilter === 'expense' ? '支出' : '収入',
              displayRows,
            )
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          CSV出力
        </button>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          {/* Period Mode */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            {(
              [
                ['month', '月単位'],
                ['year', '年単位'],
                ['all', '全期間'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPeriodMode(k)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  periodMode === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Period Picker */}
          {periodMode === 'month' && (
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftYearMonth(selectedMonth, -1))}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                aria-label="前月"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent px-2 py-0.5 text-sm font-bold text-slate-900 focus:outline-none"
              >
                {[...new Set([...availableMonths, selectedMonth])]
                  .sort()
                  .reverse()
                  .map((ym) => (
                    <option key={ym} value={ym}>
                      {formatYearMonthJP(ym)}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => setSelectedMonth(shiftYearMonth(selectedMonth, 1))}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                aria-label="翌月"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {periodMode === 'year' && (
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => shiftYear(-1)}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                aria-label="前年"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="bg-transparent px-2 py-0.5 text-sm font-bold text-slate-900 focus:outline-none"
              >
                {[...new Set([...availableYears, selectedYear])]
                  .sort()
                  .reverse()
                  .map((y) => (
                    <option key={y} value={y}>
                      {y}年
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => shiftYear(1)}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                aria-label="翌年"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Expense / Income Toggle */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setKindFilter('expense')}
              className={`rounded-lg px-3 py-1.5 transition ${
                kindFilter === 'expense'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              支出科目
            </button>
            <button
              type="button"
              onClick={() => setKindFilter('income')}
              className={`rounded-lg px-3 py-1.5 transition ${
                kindFilter === 'income'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              収入科目
            </button>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
          <input
            type="checkbox"
            checked={hideZero}
            onChange={(e) => setHideZero(e.target.checked)}
          />
          実績ありの科目のみ表示
        </label>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            {periodLabel} {kindFilter === 'expense' ? '実質支出合計' : '実収入合計'}
          </div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              kindFilter === 'expense' ? 'text-rose-600' : 'text-emerald-600'
            }`}
          >
            {formatYen(grandTotal)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            対象 {monthCount} ヶ月 / {displayRows.length} 科目
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">月平均</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatYen(Math.round(grandTotal / Math.max(1, monthCount)))}
          </div>
          <div className="mt-1 text-xs text-slate-400">1ヶ月あたり平均額</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">取引件数 / 1件平均</div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {totalCount.toLocaleString()}件
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            1件平均: {formatYen(totalCount > 0 ? Math.round(grandTotal / totalCount) : 0)}
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-xs">
          <div className="text-xs font-semibold text-indigo-700">最多科目</div>
          <div className="mt-2 truncate text-2xl font-bold text-indigo-950">
            {topCategory ? topCategory.name : '—'}
          </div>
          <div className="mt-1 text-xs text-indigo-700 tabular-nums">
            {topCategory
              ? `${formatYen(topCategory.total)} (${
                  grandTotal > 0 ? ((topCategory.total / grandTotal) * 100).toFixed(1) : '0.0'
                }%)`
              : 'データなし'}
          </div>
        </div>
      </div>

      {/* Top 10 Horizontal Bar Chart */}
      {topChartData.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            {periodLabel} {kindFilter === 'expense' ? '支出' : '収入'} 上位科目ランキング
          </h2>
          <p className="text-xs text-slate-500">金額が大きい上位 {topChartData.length} 科目</p>
          <div className="mt-3 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topChartData}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v: number) =>
                    v >= 10000 ? `${Math.round(v / 10000)}万` : v.toLocaleString()
                  }
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={92}
                  tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }}
                />
                <Tooltip formatter={(val: number) => [formatYen(val), '合計金額']} />
                <Bar dataKey="total" radius={[0, 6, 6, 0]} maxBarSize={22}>
                  {topChartData.map((_, idx) => (
                    <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Sortable Category Summary Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-base font-bold text-slate-900">
            科目別一覧（見出しクリックでソート）
          </h2>
          <span className="text-xs text-slate-400">
            行クリックで該当科目の取引一覧を表示します
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs">
              <tr>
                <SortHeader columnKey="categoryName" label="科目" align="left" />
                <SortHeader columnKey="total" label="合計金額" />
                <SortHeader columnKey="sharePercent" label="構成比" />
                {periodMode !== 'month' && <SortHeader columnKey="monthlyAverage" label="月平均" />}
                <SortHeader columnKey="count" label="件数" />
                <SortHeader columnKey="averagePerTx" label="1件平均" />
                <SortHeader
                  columnKey="periodBudget"
                  label={periodMode === 'month' ? '月予算' : `期間予算(${monthCount}ヶ月)`}
                />
                <SortHeader columnKey="budgetDiff" label="予算差" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={periodMode !== 'month' ? 8 : 7}
                    className="px-4 py-12 text-center text-slate-400"
                  >
                    該当期間のデータがありません
                  </td>
                </tr>
              ) : (
                displayRows.map((row: CategorySummaryRow) => (
                  <tr
                    key={row.categoryName}
                    onClick={() =>
                      onSelectCategory(
                        row.categoryName === '未分類' ? '' : row.categoryName,
                        periodMode === 'month' ? selectedMonth : '',
                      )
                    }
                    className="cursor-pointer transition hover:bg-indigo-50/40"
                  >
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {row.categoryName}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                        kindFilter === 'income' ? 'text-emerald-600' : 'text-slate-900'
                      }`}
                    >
                      {formatYen(row.total)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <div className="inline-flex items-center gap-2">
                        <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 sm:block">
                          <div
                            className={`h-full rounded-full ${
                              kindFilter === 'income' ? 'bg-emerald-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${Math.min(100, row.sharePercent)}%` }}
                          />
                        </div>
                        <span className="w-11 text-xs font-medium text-slate-600">
                          {row.sharePercent.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    {periodMode !== 'month' && (
                      <td className="px-4 py-2.5 text-right text-slate-700 tabular-nums">
                        {formatYen(row.monthlyAverage)}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums">
                      {row.count.toLocaleString()}件
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600 tabular-nums">
                      {formatYen(row.averagePerTx)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-500 tabular-nums">
                      {formatYen(row.periodBudget)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                        row.budgetDiff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatSignedYen(row.budgetDiff)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {displayRows.length > 0 && (
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                <tr>
                  <td className="px-4 py-3">合計</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatYen(grandTotal)}</td>
                  <td className="px-4 py-3 text-right text-xs tabular-nums">100.0%</td>
                  {periodMode !== 'month' && (
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatYen(Math.round(grandTotal / Math.max(1, monthCount)))}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right tabular-nums">
                    {totalCount.toLocaleString()}件
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatYen(totalCount > 0 ? Math.round(grandTotal / totalCount) : 0)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatYen(totalBudget)}</td>
                  <td
                    className={`px-4 py-3 text-right tabular-nums ${
                      totalBudgetDiff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedYen(totalBudgetDiff)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
