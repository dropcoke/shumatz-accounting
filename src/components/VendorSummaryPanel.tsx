import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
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
import type { Transaction, VendorSummaryRow } from '../types';
import {
  computeVendorSummary,
  formatYearMonthJP,
  formatYen,
  shiftYearMonth,
  type SummaryKindFilter,
  type SummaryPeriodMode,
} from '../lib/accounting';
import { exportVendorSummaryCsv } from '../lib/csv';

interface Props {
  transactions: Transaction[];
  availableMonths: string[];
  defaultMonth: string;
  onSelectVendor: (vendorName: string, yearMonth: string) => void;
}

type SortKey =
  | 'vendorName'
  | 'primaryCategory'
  | 'total'
  | 'sharePercent'
  | 'monthlyAverage'
  | 'count'
  | 'averagePerTx';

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

const PAGE_SIZE = 50;

export function VendorSummaryPanel({
  transactions,
  availableMonths,
  defaultMonth,
  onSelectVendor,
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
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('total');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);

  const periodValue =
    periodMode === 'month' ? selectedMonth : periodMode === 'year' ? selectedYear : '';

  const { rows, grandTotal, totalCount, monthCount } = useMemo(
    () => computeVendorSummary(periodMode, periodValue, kindFilter, transactions),
    [periodMode, periodValue, kindFilter, transactions],
  );

  const displayRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.vendorName.toLowerCase().includes(q) ||
            r.primaryCategory.toLowerCase().includes(q),
        )
      : rows;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'vendorName' || sortKey === 'primaryCategory') {
        cmp = a[sortKey].localeCompare(b[sortKey], 'ja');
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      if (cmp === 0) {
        return b.total - a.total || a.vendorName.localeCompare(b.vendorName, 'ja');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, query, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(displayRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = displayRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredSummary = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const r of displayRows) {
      total += r.total;
      count += r.count;
    }
    const sharePercent = grandTotal > 0 ? Math.round((total / grandTotal) * 1000) / 10 : 0;
    const monthlyAverage = Math.round(total / Math.max(1, monthCount));
    const averagePerTx = count > 0 ? Math.round(total / count) : 0;
    return { total, count, sharePercent, monthlyAverage, averagePerTx };
  }, [displayRows, grandTotal, monthCount]);

  const isFiltered = query.trim().length > 0;

  const topChartData = useMemo(
    () =>
      [...rows]
        .filter((r) => r.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10)
        .map((r) => ({ name: r.vendorName, total: r.total })),
    [rows],
  );

  const topVendor = topChartData[0];

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'vendorName' || key === 'primaryCategory' ? 'asc' : 'desc');
    }
    setPage(1);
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

  return (
    <div className="space-y-6">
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
                onClick={() => {
                  setPeriodMode(k);
                  setPage(1);
                }}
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
                onClick={() => {
                  setSelectedMonth(shiftYearMonth(selectedMonth, -1));
                  setPage(1);
                }}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                aria-label="前月"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setPage(1);
                }}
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
                onClick={() => {
                  setSelectedMonth(shiftYearMonth(selectedMonth, 1));
                  setPage(1);
                }}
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
                onClick={() => {
                  setSelectedYear(String(Number(selectedYear) - 1));
                  setPage(1);
                }}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                aria-label="前年"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={selectedYear}
                onChange={(e) => {
                  setSelectedYear(e.target.value);
                  setPage(1);
                }}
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
                onClick={() => {
                  setSelectedYear(String(Number(selectedYear) + 1));
                  setPage(1);
                }}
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
              onClick={() => {
                setKindFilter('expense');
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 transition ${
                kindFilter === 'expense'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              支出
            </button>
            <button
              type="button"
              onClick={() => {
                setKindFilter('income');
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 transition ${
                kindFilter === 'income'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              収入
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="利用機関・科目で絞り込み..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="w-52 rounded-lg border border-slate-300 py-1.5 pr-3 pl-9 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              exportVendorSummaryCsv(
                periodFileSuffix,
                kindFilter === 'expense' ? '支出' : '収入',
                displayRows,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            サマリCSV出力
          </button>
        </div>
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
            対象 {monthCount} ヶ月 / {rows.length.toLocaleString()} 利用機関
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
          <div className="text-xs font-semibold text-indigo-700">最多利用機関</div>
          <div className="mt-2 truncate text-2xl font-bold text-indigo-950">
            {topVendor ? topVendor.name : '—'}
          </div>
          <div className="mt-1 text-xs text-indigo-700 tabular-nums">
            {topVendor
              ? `${formatYen(topVendor.total)} (${
                  grandTotal > 0 ? ((topVendor.total / grandTotal) * 100).toFixed(1) : '0.0'
                }%)`
              : 'データなし'}
          </div>
        </div>
      </div>

      {/* Top 10 Horizontal Bar Chart */}
      {topChartData.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">
            {periodLabel} {kindFilter === 'expense' ? '支出' : '収入'} 上位利用機関ランキング
          </h2>
          <p className="text-xs text-slate-500">金額が大きい上位 {topChartData.length} 利用機関</p>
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
                  width={120}
                  tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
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

      {/* Sortable Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-bold text-slate-900">
              利用機関別サマリ（見出しクリックでソート）
            </h2>
            {isFiltered && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 tabular-nums">
                絞り込み合計: {formatYen(filteredSummary.total)}（
                {displayRows.length.toLocaleString()}機関 / {filteredSummary.count.toLocaleString()}
                件）
              </span>
            )}
          </div>
          <span className="text-xs text-slate-400">
            行クリックで該当利用機関の取引一覧を表示します
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs">
              <tr>
                <SortHeader columnKey="vendorName" label="利用機関" align="left" />
                <SortHeader columnKey="primaryCategory" label="主な科目" align="left" />
                <SortHeader columnKey="total" label="合計金額" />
                <SortHeader columnKey="sharePercent" label="構成比" />
                {periodMode !== 'month' && <SortHeader columnKey="monthlyAverage" label="月平均" />}
                <SortHeader columnKey="count" label="件数" />
                <SortHeader columnKey="averagePerTx" label="1件平均" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={periodMode !== 'month' ? 7 : 6}
                    className="px-4 py-12 text-center text-slate-400"
                  >
                    該当期間のデータがありません
                  </td>
                </tr>
              ) : (
                pageItems.map((row: VendorSummaryRow) => (
                  <tr
                    key={row.vendorName}
                    onClick={() =>
                      onSelectVendor(
                        row.vendorName === '（利用機関なし）' ? '' : row.vendorName,
                        periodMode === 'month' ? selectedMonth : '',
                      )
                    }
                    className="cursor-pointer transition hover:bg-indigo-50/40"
                  >
                    <td className="max-w-[220px] truncate px-4 py-2.5 font-semibold text-slate-900">
                      {row.vendorName}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {row.primaryCategory || '—'}
                      </span>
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
                  </tr>
                ))
              )}
            </tbody>
            {displayRows.length > 0 && (
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                <tr>
                  <td className="px-4 py-3">
                    {isFiltered ? `絞り込み合計（${displayRows.length.toLocaleString()}機関）` : '合計'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">—</td>
                  <td
                    className={`px-4 py-3 text-right tabular-nums ${
                      kindFilter === 'income' ? 'text-emerald-600' : 'text-slate-900'
                    }`}
                  >
                    {formatYen(filteredSummary.total)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs tabular-nums">
                    {filteredSummary.sharePercent.toFixed(1)}%
                  </td>
                  {periodMode !== 'month' && (
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatYen(filteredSummary.monthlyAverage)}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right tabular-nums">
                    {filteredSummary.count.toLocaleString()}件
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatYen(filteredSummary.averagePerTx)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <div>
            全 {displayRows.length.toLocaleString()} 件中{' '}
            {displayRows.length === 0
              ? '0'
              : `${(safePage - 1) * PAGE_SIZE + 1}〜${Math.min(
                  safePage * PAGE_SIZE,
                  displayRows.length,
                )}`}{' '}
            件表示
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium disabled:opacity-40"
            >
              前へ
            </button>
            <span className="font-semibold tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium disabled:opacity-40"
            >
              次へ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
