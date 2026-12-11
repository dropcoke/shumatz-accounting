import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Account, Category, Transaction } from '../types';
import {
  formatDateJP,
  formatSignedYen,
  formatYearMonthJP,
  formatYen,
  TRANSFER_CATEGORIES,
} from '../lib/accounting';
import { exportTransactionsCsv } from '../lib/csv';

interface Props {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  availableMonths: string[];
  initialMonthFilter: string;
  initialAccountFilter: string;
  initialCategoryFilter: string;
  initialQueryFilter: string;
  onClearExternalFilters: () => void;
  onOpenNewTx: () => void;
  onOpenTransfer: () => void;
  onEditTx: (tx: Transaction) => void;
  onDeleteTxs: (ids: string[]) => Promise<void>;
}

const PAGE_SIZE = 50;

export function TransactionsTab({
  transactions,
  accounts,
  categories,
  availableMonths,
  initialMonthFilter,
  initialAccountFilter,
  initialCategoryFilter,
  initialQueryFilter,
  onClearExternalFilters,
  onOpenNewTx,
  onOpenTransfer,
  onEditTx,
  onDeleteTxs,
}: Props) {
  const [monthFilter, setMonthFilter] = useState(initialMonthFilter);
  const [accountFilter, setAccountFilter] = useState(initialAccountFilter);
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [query, setQuery] = useState(initialQueryFilter);
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deletePairToo, setDeletePairToo] = useState(true);

  // 外部からのフィルタ変更を反映
  const [prevInitMonth, setPrevInitMonth] = useState(initialMonthFilter);
  const [prevInitAcc, setPrevInitAcc] = useState(initialAccountFilter);
  const [prevInitCat, setPrevInitCat] = useState(initialCategoryFilter);
  const [prevInitQuery, setPrevInitQuery] = useState(initialQueryFilter);
  if (initialMonthFilter !== prevInitMonth) {
    setPrevInitMonth(initialMonthFilter);
    setMonthFilter(initialMonthFilter);
    setPage(1);
  }
  if (initialAccountFilter !== prevInitAcc) {
    setPrevInitAcc(initialAccountFilter);
    setAccountFilter(initialAccountFilter);
    setPage(1);
  }
  if (initialCategoryFilter !== prevInitCat) {
    setPrevInitCat(initialCategoryFilter);
    setCategoryFilter(initialCategoryFilter);
    setPage(1);
  }
  if (initialQueryFilter !== prevInitQuery) {
    setPrevInitQuery(initialQueryFilter);
    setQuery(initialQueryFilter);
    setPage(1);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const minVal = minAmount.trim() !== '' ? Number(minAmount) : null;
    const maxVal = maxAmount.trim() !== '' ? Number(maxAmount) : null;
    const hasMin = minVal !== null && Number.isFinite(minVal);
    const hasMax = maxVal !== null && Number.isFinite(maxVal);

    return transactions
      .filter((tx) => {
        if (monthFilter && tx.yearMonth !== monthFilter) return false;
        if (accountFilter && tx.account !== accountFilter) return false;
        if (categoryFilter && tx.category !== categoryFilter) return false;
        if (hasMin || hasMax) {
          const amount = Math.max(Math.abs(tx.income), Math.abs(tx.expense));
          if (hasMin && amount < minVal!) return false;
          if (hasMax && amount > maxVal!) return false;
        }
        if (q) {
          const hay = `${tx.vendor} ${tx.detail} ${tx.category} ${tx.account}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        return (b.sourceRow ?? 0) - (a.sourceRow ?? 0) || b.id.localeCompare(a.id);
      });
  }, [transactions, monthFilter, accountFilter, categoryFilter, minAmount, maxAmount, query]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      income += tx.income;
      expense += tx.expense;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const hasFilters = Boolean(
    monthFilter || accountFilter || categoryFilter || query || minAmount || maxAmount,
  );

  const resetAllFilters = () => {
    setMonthFilter('');
    setAccountFilter('');
    setCategoryFilter('');
    setQuery('');
    setMinAmount('');
    setMaxAmount('');
    setPage(1);
    onClearExternalFilters();
  };

  const pairedTx = useMemo(() => {
    if (!deleteTarget?.transferGroupId) return null;
    return (
      transactions.find(
        (t) => t.transferGroupId === deleteTarget.transferGroupId && t.id !== deleteTarget.id,
      ) ?? null
    );
  }, [deleteTarget, transactions]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const ids = [deleteTarget.id];
    if (deletePairToo && pairedTx) {
      ids.push(pairedTx.id);
    }
    await onDeleteTxs(ids);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">取引一覧</h1>
          <p className="text-sm text-slate-500">
            全 {transactions.length.toLocaleString()} 件（表示中 {filtered.length.toLocaleString()} 件）
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportTransactionsCsv(
                filtered,
                monthFilter ? monthFilter : hasFilters ? 'filtered' : 'all',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            表示中をCSV出力
          </button>
          <button
            type="button"
            onClick={onOpenTransfer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-sm font-semibold text-sky-700 hover:bg-sky-100"
          >
            <ArrowRightLeft className="h-4 w-4" />
            振替登録
          </button>
          <button
            type="button"
            onClick={onOpenNewTx}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            取引を登録
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">すべての年月</option>
            {[...availableMonths].reverse().map((ym) => (
              <option key={ym} value={ym}>
                {formatYearMonthJP(ym)}
              </option>
            ))}
          </select>

          <select
            value={accountFilter}
            onChange={(e) => {
              setAccountFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">すべての口座</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">すべての科目</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="利用機関・内訳を検索..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Amount range filter */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">金額範囲:</span>
          <div className="relative">
            <span className="pointer-events-none absolute top-2 left-2.5 text-xs text-slate-400">
              ¥
            </span>
            <input
              type="number"
              min="0"
              step="100"
              placeholder="下限なし"
              value={minAmount}
              onChange={(e) => {
                setMinAmount(e.target.value);
                setPage(1);
              }}
              className="w-36 rounded-lg border border-slate-300 py-1.5 pr-2.5 pl-6 text-right text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <span className="text-xs text-slate-400">〜</span>
          <div className="relative">
            <span className="pointer-events-none absolute top-2 left-2.5 text-xs text-slate-400">
              ¥
            </span>
            <input
              type="number"
              min="0"
              step="100"
              placeholder="上限なし"
              value={maxAmount}
              onChange={(e) => {
                setMaxAmount(e.target.value);
                setPage(1);
              }}
              className="w-36 rounded-lg border border-slate-300 py-1.5 pr-2.5 pl-6 text-right text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div
          className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
            hasFilters
              ? 'border-indigo-200 bg-indigo-50/60'
              : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 tabular-nums">
            <div className="text-xs text-slate-500">
              {hasFilters ? 'フィルタ結果' : '表示中'}:{' '}
              <strong className="text-sm text-slate-900">{filtered.length.toLocaleString()}件</strong>
            </div>
            <div className="text-xs text-slate-500">
              収入合計:{' '}
              <strong className="text-sm text-emerald-600">{formatYen(totals.income)}</strong>
            </div>
            <div className="text-xs text-slate-500">
              支出合計:{' '}
              <strong className="text-sm text-rose-600">{formatYen(totals.expense)}</strong>
            </div>
            <div className="text-xs text-slate-500">
              差引合計:{' '}
              <strong
                className={`text-sm ${
                  totals.net >= 0 ? 'text-indigo-700' : 'text-rose-700'
                }`}
              >
                {formatSignedYen(totals.net)}
              </strong>
            </div>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 shadow-xs hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
              フィルタをクリア
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">日付</th>
                <th className="px-4 py-3">利用機関</th>
                <th className="px-4 py-3">科目</th>
                <th className="px-4 py-3">内訳</th>
                <th className="px-4 py-3">口座</th>
                <th className="px-4 py-3 text-right">収入</th>
                <th className="px-4 py-3 text-right">支出</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    条件に一致する取引がありません
                  </td>
                </tr>
              ) : (
                pageItems.map((tx) => {
                  const isTransfer = TRANSFER_CATEGORIES.has(tx.category);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-600 tabular-nums">
                        {formatDateJP(tx.date)}
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-2.5 font-medium text-slate-900">
                        {tx.vendor || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                            isTransfer
                              ? 'bg-sky-50 text-sky-700'
                              : tx.category === '残高'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {tx.transferGroupId && <ArrowRightLeft className="h-3 w-3" />}
                          {tx.category || '未分類'}
                        </span>
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-2.5 text-xs text-slate-500">
                        {tx.detail}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs font-medium text-slate-700">
                        {tx.account}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-emerald-600 tabular-nums">
                        {tx.income !== 0 ? formatYen(tx.income) : ''}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                        {tx.expense !== 0 ? formatYen(tx.expense) : ''}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTx(tx)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                            title="編集"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteTarget(tx);
                              setDeletePairToo(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="削除"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <div>
            {filtered.length === 0
              ? '0件'
              : `${((safePage - 1) * PAGE_SIZE + 1).toLocaleString()} 〜 ${Math.min(
                  safePage * PAGE_SIZE,
                  filtered.length,
                ).toLocaleString()} 件 / 全 ${filtered.length.toLocaleString()} 件`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              前へ
            </button>
            <span className="tabular-nums font-semibold">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium disabled:opacity-40"
            >
              次へ
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">取引を削除しますか？</h3>
            <p className="mt-2 text-sm text-slate-600">
              {formatDateJP(deleteTarget.date)} / {deleteTarget.vendor || deleteTarget.category} /{' '}
              {deleteTarget.account}（
              {deleteTarget.income ? `収入 ${formatYen(deleteTarget.income)}` : ''}
              {deleteTarget.expense ? `支出 ${formatYen(deleteTarget.expense)}` : ''}）
            </p>
            {pairedTx && (
              <label className="mt-3 flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
                <input
                  type="checkbox"
                  checked={deletePairToo}
                  onChange={(e) => setDeletePairToo(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  振替ペアの相手明細（<strong>{pairedTx.account}</strong>：
                  {pairedTx.income ? `入金 ${formatYen(pairedTx.income)}` : `出金 ${formatYen(pairedTx.expense)}`}
                  ）も一緒に削除する
                </span>
              </label>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                削除する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
