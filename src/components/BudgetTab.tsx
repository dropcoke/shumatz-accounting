import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Download, Pencil } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { BudgetRow } from '../types';
import {
  formatSignedYen,
  formatYearMonthJP,
  formatYen,
  shiftYearMonth,
} from '../lib/accounting';
import { exportBudgetCsv } from '../lib/csv';

interface Props {
  yearMonth: string;
  availableMonths: string[];
  expenseRows: BudgetRow[];
  incomeRows: BudgetRow[];
  totalExpenseBudget: number;
  totalExpenseActual: number;
  totalIncomeBudget: number;
  totalIncomeActual: number;
  onChangeMonth: (ym: string) => void;
  onUpdateBudget: (categoryId: string, newBudget: number) => Promise<void>;
}

const CHART_COLORS = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#64748b',
];

export function BudgetTab({
  yearMonth,
  availableMonths,
  expenseRows,
  incomeRows,
  totalExpenseBudget,
  totalExpenseActual,
  totalIncomeBudget,
  totalIncomeActual,
  onChangeMonth,
  onUpdateBudget,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState('');

  const pieData = [...expenseRows]
    .filter((r) => r.actual > 0)
    .sort((a, b) => b.actual - a.actual)
    .map((r) => ({ name: r.category.name, value: r.actual }));

  const expenseDiff = totalExpenseBudget - totalExpenseActual;
  const incomeDiff = totalIncomeActual - totalIncomeBudget;

  const startEdit = (row: BudgetRow) => {
    setEditingId(row.category.id);
    setDraftValue(String(row.budget));
  };

  const saveEdit = async (categoryId: string) => {
    const val = Math.max(0, Math.round(Number(draftValue) || 0));
    await onUpdateBudget(categoryId, val);
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">予実管理</h1>
          <p className="text-sm text-slate-500">
            科目ごとの予算と実績・構成比（予算額をクリックすると編集できます）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftYearMonth(yearMonth, -1))}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="前月"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <select
              value={yearMonth}
              onChange={(e) => onChangeMonth(e.target.value)}
              className="bg-transparent px-2 py-1 text-sm font-bold text-slate-900 focus:outline-none"
            >
              {[...new Set([...availableMonths, yearMonth])]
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
              onClick={() => onChangeMonth(shiftYearMonth(yearMonth, 1))}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="翌月"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => exportBudgetCsv(yearMonth, expenseRows, incomeRows)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            CSV出力
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">支出 予算 / 実績</div>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-slate-900">{formatYen(totalExpenseActual)}</span>
            <span className="text-sm text-slate-400">/ {formatYen(totalExpenseBudget)}</span>
          </div>
          <div className="mt-1 text-xs">
            残予算:{' '}
            <span
              className={`font-bold tabular-nums ${
                expenseDiff >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedYen(expenseDiff)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">収入 予算 / 実績</div>
          <div className="mt-2 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-bold text-emerald-600">{formatYen(totalIncomeActual)}</span>
            <span className="text-sm text-slate-400">/ {formatYen(totalIncomeBudget)}</span>
          </div>
          <div className="mt-1 text-xs">
            予算差:{' '}
            <span
              className={`font-bold tabular-nums ${
                incomeDiff >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedYen(incomeDiff)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">当月収支（実収入 - 実質支出）</div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              totalIncomeActual - totalExpenseActual >= 0 ? 'text-indigo-700' : 'text-rose-600'
            }`}
          >
            {formatSignedYen(totalIncomeActual - totalExpenseActual)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            予算上の想定収支: {formatSignedYen(totalIncomeBudget - totalExpenseBudget)}
          </div>
        </div>
      </div>

      {/* Main Grid: Table + Donut Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Expense Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-bold text-slate-900">支出科目 予実一覧</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">科目</th>
                    <th className="px-4 py-2.5 text-right">予算</th>
                    <th className="px-4 py-2.5 text-right">実績</th>
                    <th className="px-4 py-2.5 text-right">残額</th>
                    <th className="w-36 px-4 py-2.5">消化率</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenseRows.map((row) => {
                    const over = row.diff < 0;
                    const isEditing = editingId === row.category.id;
                    return (
                      <tr key={row.category.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          {row.category.name}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                autoFocus
                                min="0"
                                step="100"
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void saveEdit(row.category.id);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                className="w-24 rounded-md border border-indigo-400 px-2 py-1 text-right text-xs font-semibold focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void saveEdit(row.category.id)}
                                className="rounded-md bg-indigo-600 p-1 text-white"
                                aria-label="保存"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              className="group inline-flex items-center gap-1 text-slate-600 hover:text-indigo-600"
                            >
                              <span>{formatYen(row.budget)}</span>
                              <Pencil className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                          {formatYen(row.actual)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                            over ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {formatSignedYen(row.diff)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  over ? 'bg-rose-500' : 'bg-indigo-500'
                                }`}
                                style={{ width: `${Math.min(100, row.ratio)}%` }}
                              />
                            </div>
                            <span
                              className={`w-10 text-right text-xs font-semibold tabular-nums ${
                                over ? 'text-rose-600' : 'text-slate-500'
                              }`}
                            >
                              {row.ratio}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Income Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-bold text-slate-900">収入科目 予実一覧</h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">科目</th>
                  <th className="px-4 py-2.5 text-right">予算</th>
                  <th className="px-4 py-2.5 text-right">実績</th>
                  <th className="px-4 py-2.5 text-right">差額</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {incomeRows.map((row) => {
                  const isEditing = editingId === row.category.id;
                  return (
                    <tr key={row.category.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {row.category.name}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              autoFocus
                              min="0"
                              step="1000"
                              value={draftValue}
                              onChange={(e) => setDraftValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void saveEdit(row.category.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              className="w-24 rounded-md border border-indigo-400 px-2 py-1 text-right text-xs font-semibold focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void saveEdit(row.category.id)}
                              className="rounded-md bg-indigo-600 p-1 text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(row)}
                            className="group inline-flex items-center gap-1 text-slate-600 hover:text-indigo-600"
                          >
                            <span>{formatYen(row.budget)}</span>
                            <Pencil className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-emerald-600 tabular-nums">
                        {formatYen(row.actual)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                          row.diff >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedYen(row.diff)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pie Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">支出構成比</h2>
          <p className="text-xs text-slate-500">{formatYearMonthJP(yearMonth)} の科目別内訳</p>

          {pieData.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              この月の支出データはありません
            </div>
          ) : (
            <>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={92}
                      paddingAngle={2}
                    >
                      {pieData.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: number) => formatYen(val)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 space-y-2">
                {pieData.map((item, idx) => {
                  const pct =
                    totalExpenseActual > 0
                      ? ((item.value / totalExpenseActual) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <div key={item.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        <span className="font-medium text-slate-700">{item.name}</span>
                      </div>
                      <div className="tabular-nums text-slate-600">
                        <strong className="text-slate-900">{formatYen(item.value)}</strong> ({pct}%)
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
