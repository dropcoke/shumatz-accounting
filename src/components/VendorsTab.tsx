import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BarChart3,
  Download,
  GitMerge,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import type { Account, Category, Transaction, Vendor } from '../types';
import { formatYen } from '../lib/accounting';
import { exportVendorsCsv } from '../lib/csv';
import { VendorSummaryPanel } from './VendorSummaryPanel';

interface Props {
  vendors: Vendor[];
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  availableMonths: string[];
  defaultMonth: string;
  dismissedMergePairs: string[];
  onSaveVendor: (vendor: Omit<Vendor, 'id' | 'order'> & { id?: string; order?: number }) => Promise<void>;
  onMergeVendors: (sourceId: string, targetId: string) => Promise<number>;
  onDismissMergePair: (pairKey: string) => Promise<void>;
  onRestoreMergePair: (pairKey: string) => Promise<void>;
  onResetDismissedPairs: () => Promise<void>;
  onSelectVendor: (vendorName: string, yearMonth?: string) => void;
}

type SortKey = 'count' | 'expense' | 'name';

function normalizeForSimilarity(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-ー－―・._/()（）「」『』]/g, '');
}

function makePairKey(idA: string, idB: string): string {
  return [idA, idB].sort().join(':');
}

function detectSimilarPairs(
  vendors: Vendor[],
  statsByName: Map<string, { count: number; totalIncome: number; totalExpense: number }>,
  dismissedSet: Set<string>,
): { pairKey: string; source: Vendor; target: Vendor; reason: string }[] {
  const results: { pairKey: string; source: Vendor; target: Vendor; reason: string }[] = [];
  const used = new Set<string>();
  const normed = vendors.map((v) => ({
    vendor: v,
    key: normalizeForSimilarity(v.name),
    count: statsByName.get(v.name)?.count ?? 0,
  }));

  for (let i = 0; i < normed.length; i++) {
    const a = normed[i];
    if (a.key.length < 2) continue;
    for (let j = i + 1; j < normed.length; j++) {
      const b = normed[j];
      if (b.key.length < 2) continue;

      let reason = '';
      if (a.key.length >= 3 && b.key.includes(a.key)) {
        reason = '名称の一部一致';
      } else if (b.key.length >= 3 && a.key.includes(b.key)) {
        reason = '名称の一部一致';
      } else if (a.key.length >= 3 && b.key.length >= 3 && a.key.slice(0, 3) === b.key.slice(0, 3)) {
        reason = '先頭3文字が一致';
      }

      if (!reason) continue;
      const pairKey = makePairKey(a.vendor.id, b.vendor.id);
      if (used.has(pairKey) || dismissedSet.has(pairKey)) continue;
      used.add(pairKey);

      // 件数が多い方を統合先（target）にする
      const [source, target] = a.count >= b.count ? [b.vendor, a.vendor] : [a.vendor, b.vendor];
      results.push({ pairKey, source, target, reason });
    }
  }
  return results;
}

export function VendorsTab({
  vendors,
  transactions,
  categories,
  accounts,
  availableMonths,
  defaultMonth,
  dismissedMergePairs,
  onSaveVendor,
  onMergeVendors,
  onDismissMergePair,
  onRestoreMergePair,
  onResetDismissedPairs,
  onSelectVendor,
}: Props) {
  const [subTab, setSubTab] = useState<'summary' | 'master'>('summary');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('count');
  const [onlyMerged, setOnlyMerged] = useState(false);
  const [page, setPage] = useState(1);

  const [editing, setEditing] = useState<Vendor | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [mergeSource, setMergeSource] = useState<Vendor | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [mergeSearch, setMergeSearch] = useState('');
  const [toast, setToast] = useState<{ msg: string; undoPairKey?: string } | null>(null);

  // Form state for create/edit modal
  const [formName, setFormName] = useState('');
  const [formAliases, setFormAliases] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formAccount, setFormAccount] = useState('');

  const showToast = (msg: string, undoPairKey?: string) => {
    setToast({ msg, undoPairKey });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 5000);
  };

  const statsByName = useMemo(() => {
    const map = new Map<string, { count: number; totalIncome: number; totalExpense: number }>();
    for (const tx of transactions) {
      if (!tx.vendor) continue;
      const st = map.get(tx.vendor) ?? { count: 0, totalIncome: 0, totalExpense: 0 };
      st.count += 1;
      st.totalIncome += tx.income;
      st.totalExpense += tx.expense;
      map.set(tx.vendor, st);
    }
    return map;
  }, [transactions]);

  const totalAliases = useMemo(
    () => vendors.reduce((s, v) => s + v.aliases.length, 0),
    [vendors],
  );
  const mergedMasterCount = useMemo(
    () => vendors.filter((v) => v.aliases.length > 0).length,
    [vendors],
  );

  const dismissedSet = useMemo(() => new Set(dismissedMergePairs), [dismissedMergePairs]);

  const similarPairs = useMemo(
    () => detectSimilarPairs(vendors, statsByName, dismissedSet),
    [vendors, statsByName, dismissedSet],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vendors
      .filter((v) => {
        if (onlyMerged && v.aliases.length === 0) return false;
        if (!q) return true;
        const hay = `${v.name} ${v.aliases.join(' ')} ${v.defaultCategory} ${v.defaultAccount}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const sa = statsByName.get(a.name) ?? { count: 0, totalExpense: 0, totalIncome: 0 };
        const sb = statsByName.get(b.name) ?? { count: 0, totalExpense: 0, totalIncome: 0 };
        if (sortBy === 'count') return sb.count - sa.count || a.name.localeCompare(b.name, 'ja');
        if (sortBy === 'expense')
          return sb.totalExpense - sa.totalExpense || a.name.localeCompare(b.name, 'ja');
        return a.name.localeCompare(b.name, 'ja');
      });
  }, [vendors, query, onlyMerged, sortBy, statsByName]);

  const PAGE_SIZE = 40;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredMasterTotals = useMemo(() => {
    let count = 0;
    let totalExpense = 0;
    let totalIncome = 0;
    for (const v of filtered) {
      const st = statsByName.get(v.name);
      if (!st) continue;
      count += st.count;
      totalExpense += st.totalExpense;
      totalIncome += st.totalIncome;
    }
    return { count, totalExpense, totalIncome };
  }, [filtered, statsByName]);

  const openCreate = () => {
    setEditing(null);
    setFormName('');
    setFormAliases('');
    setFormCategory(categories.find((c) => c.kind === 'expense')?.name ?? '');
    setFormAccount('');
    setShowCreateModal(true);
  };

  const openEdit = (v: Vendor) => {
    setEditing(v);
    setFormName(v.name);
    setFormAliases(v.aliases.join(', '));
    setFormCategory(v.defaultCategory);
    setFormAccount(v.defaultAccount);
    setShowCreateModal(true);
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    const aliases = formAliases
      .split(/[,、\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    await onSaveVendor({
      id: editing?.id,
      order: editing?.order,
      name: formName.trim(),
      aliases,
      defaultCategory: formCategory,
      defaultAccount: formAccount,
    });
    setShowCreateModal(false);
    showToast(editing ? `「${formName.trim()}」を更新しました` : `「${formName.trim()}」を追加しました`);
  };

  const openMerge = (source: Vendor) => {
    setMergeSource(source);
    setMergeTargetId('');
    setMergeSearch('');
  };

  const executeMerge = async (source: Vendor, target: Vendor) => {
    const count = await onMergeVendors(source.id, target.id);
    setMergeSource(null);
    showToast(`「${source.name}」を「${target.name}」へ名寄せしました（取引 ${count} 件を更新）`);
  };

  const handleDismissPair = async (pairKey: string, source: Vendor, target: Vendor) => {
    await onDismissMergePair(pairKey);
    showToast(`「${source.name}」と「${target.name}」を候補から除外しました`, pairKey);
  };

  const mergeCandidates = useMemo(() => {
    if (!mergeSource) return [];
    const q = mergeSearch.trim().toLowerCase();
    return vendors
      .filter((v) => v.id !== mergeSource.id)
      .filter((v) => {
        if (!q) return true;
        return `${v.name} ${v.aliases.join(' ')}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const ca = statsByName.get(a.name)?.count ?? 0;
        const cb = statsByName.get(b.name)?.count ?? 0;
        return cb - ca || a.name.localeCompare(b.name, 'ja');
      })
      .slice(0, 60);
  }, [mergeSource, mergeSearch, vendors, statsByName]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">利用機関</h1>
          <p className="text-sm text-slate-500">
            全 {vendors.length.toLocaleString()} マスタ（{mergedMasterCount} マスタに {totalAliases} 個の表記揺れを名寄せ済み）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
              <span>{toast.msg}</span>
              {toast.undoPairKey && (
                <button
                  type="button"
                  onClick={async () => {
                    const key = toast.undoPairKey!;
                    setToast(null);
                    await onRestoreMergePair(key);
                  }}
                  className="rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                >
                  元に戻す
                </button>
              )}
            </div>
          )}

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold shadow-xs">
            <button
              type="button"
              onClick={() => setSubTab('summary')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                subTab === 'summary'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              期間サマリ
            </button>
            <button
              type="button"
              onClick={() => setSubTab('master')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                subTab === 'master'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitMerge className="h-3.5 w-3.5" />
              マスタ・名寄せ
            </button>
          </div>

          {subTab === 'master' && (
            <>
              <button
                type="button"
                onClick={() => exportVendorsCsv(vendors, statsByName)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                マスタCSV出力
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                利用機関を追加
              </button>
            </>
          )}
        </div>
      </div>

      {subTab === 'summary' ? (
        <VendorSummaryPanel
          transactions={transactions}
          availableMonths={availableMonths}
          defaultMonth={defaultMonth}
          onSelectVendor={(vendorName, ym) => onSelectVendor(vendorName, ym)}
        />
      ) : (
        <>

      {/* Similar Pair Suggestions */}
      {(similarPairs.length > 0 || dismissedMergePairs.length > 0) && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-indigo-950">
                追加の名寄せ候補（残り {similarPairs.length} 件）
              </h2>
              <span className="text-xs text-indigo-700">
                同じ機関なら「統合」、別物なら「キャンセル」で除外できます
              </span>
            </div>
            {dismissedMergePairs.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await onResetDismissedPairs();
                  showToast('キャンセル済みの名寄せ候補をすべて復元しました');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                キャンセル済み ({dismissedMergePairs.length}件) を戻す
              </button>
            )}
          </div>
          {similarPairs.length === 0 ? (
            <div className="rounded-xl bg-white px-4 py-3 text-xs text-slate-500">
              現在表示中の名寄せ候補はありません。
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {similarPairs.slice(0, 6).map(({ pairKey, source, target, reason }) => {
                const sCount = statsByName.get(source.name)?.count ?? 0;
                const tCount = statsByName.get(target.name)?.count ?? 0;
                return (
                  <div
                    key={pairKey}
                    className="flex items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                        <span className="truncate">{source.name}</span>
                        <span className="text-[11px] font-normal text-slate-400">({sCount}件)</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                        <span className="truncate text-indigo-700">{target.name}</span>
                        <span className="text-[11px] font-normal text-slate-400">({tCount}件)</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{reason}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void executeMerge(source, target)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <GitMerge className="h-3.5 w-3.5" />
                        統合
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDismissPair(pairKey, source, target)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        title="別物として候補からキャンセル"
                      >
                        <X className="h-3.5 w-3.5" />
                        キャンセル
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Search & Controls */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="利用機関名・別名・デフォルト科目で検索..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="count">利用回数が多い順</option>
          <option value="expense">支出合計が多い順</option>
          <option value="name">名前順</option>
        </select>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
          <input
            type="checkbox"
            checked={onlyMerged}
            onChange={(e) => {
              setOnlyMerged(e.target.checked);
              setPage(1);
            }}
          />
          名寄せ済みのみ表示 ({mergedMasterCount})
        </label>
      </div>

      {/* Vendors Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">利用機関名（別名・名寄せ元）</th>
                <th className="px-4 py-3">デフォルト科目</th>
                <th className="px-4 py-3">主な口座</th>
                <th className="px-4 py-3 text-right">件数</th>
                <th className="px-4 py-3 text-right">支出合計</th>
                <th className="px-4 py-3 text-right">収入合計</th>
                <th className="px-4 py-3 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.map((v) => {
                const st = statsByName.get(v.name) ?? { count: 0, totalIncome: 0, totalExpense: 0 };
                return (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectVendor(v.name)}
                        className="font-semibold text-slate-900 hover:text-indigo-600 hover:underline"
                      >
                        {v.name}
                      </button>
                      {v.aliases.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {v.aliases.map((a) => (
                            <span
                              key={a}
                              className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700"
                            >
                              {a}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {v.defaultCategory || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {v.defaultAccount || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-700 tabular-nums">
                      {st.count.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-900 tabular-nums">
                      {st.totalExpense > 0 ? formatYen(st.totalExpense) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-emerald-600 tabular-nums">
                      {st.totalIncome > 0 ? formatYen(st.totalIncome) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openMerge(v)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          title="別の利用機関へ名寄せ（統合）"
                        >
                          <GitMerge className="h-3.5 w-3.5" />
                          名寄せ
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(v)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="編集"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {filtered.length > 0 && (
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                <tr>
                  <td colSpan={3} className="px-4 py-3">
                    {query.trim() || onlyMerged
                      ? `絞り込み合計（${filtered.length.toLocaleString()}マスタ）`
                      : `合計（${filtered.length.toLocaleString()}マスタ）`}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {filteredMasterTotals.count.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatYen(filteredMasterTotals.totalExpense)}
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-600 tabular-nums">
                    {formatYen(filteredMasterTotals.totalIncome)}
                  </td>
                  <td className="px-4 py-3" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <div>
            全 {filtered.length.toLocaleString()} 件中{' '}
            {filtered.length === 0
              ? '0'
              : `${(safePage - 1) * PAGE_SIZE + 1}〜${Math.min(safePage * PAGE_SIZE, filtered.length)}`}{' '}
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
        </>
      )}

      {/* Create / Edit Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Store className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">
                  {editing ? '利用機関マスタを編集' : '利用機関マスタを追加'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  正式名称{editing ? '（変更すると紐づく取引も一括更新）' : ''}
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    デフォルト科目（入力時自動選択）
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="">指定なし</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    デフォルト口座
                  </label>
                  <select
                    value={formAccount}
                    onChange={(e) => setFormAccount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="">指定なし</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  別名・表記揺れ（カンマ区切り・入力時に自動正規化）
                </label>
                <input
                  type="text"
                  placeholder="例: amazon, Amzon, アマゾン"
                  value={formAliases}
                  onChange={(e) => setFormAliases(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  保存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Merge Modal */}
      {mergeSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <GitMerge className="h-5 w-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">利用機関を名寄せ（統合）</h2>
              </div>
              <button
                type="button"
                onClick={() => setMergeSource(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                統合元: <strong className="text-slate-900">{mergeSource.name}</strong>（取引{' '}
                {statsByName.get(mergeSource.name)?.count ?? 0} 件）
                <br />
                統合先の利用機関を選ぶと、紐づく全取引の名称が一括で書き換わり、「{mergeSource.name}」は別名として保存されます。
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  統合先の利用機関を検索・選択
                </label>
                <input
                  type="text"
                  placeholder="統合先を絞り込み..."
                  value={mergeSearch}
                  onChange={(e) => setMergeSearch(e.target.value)}
                  className="mb-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                <div className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                  {mergeCandidates.map((cand) => {
                    const cCount = statsByName.get(cand.name)?.count ?? 0;
                    const selected = mergeTargetId === cand.id;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => setMergeTargetId(cand.id)}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${
                          selected ? 'bg-indigo-50 font-bold text-indigo-700' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{cand.name}</span>
                        <span className="text-xs text-slate-400 tabular-nums">{cCount}件</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMergeSource(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  キャンセル
                </button>
                <button
                  type="button"
                  disabled={!mergeTargetId}
                  onClick={() => {
                    const target = vendors.find((v) => v.id === mergeTargetId);
                    if (target) void executeMerge(mergeSource, target);
                  }}
                  className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                >
                  統合を実行
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
