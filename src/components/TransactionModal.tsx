import { useState, type FormEvent } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { Account, Category, Transaction, Vendor } from '../types';
import { getTodayIso, INCOME_CATEGORIES, TRANSFER_CATEGORIES } from '../lib/accounting';

interface Props {
  accounts: Account[];
  categories: Category[];
  vendors: Vendor[];
  editing?: Transaction | null;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id'> & { id?: string }) => Promise<void>;
}

type Mode = 'expense' | 'income' | 'other';

function detectMode(tx?: Transaction | null): Mode {
  if (!tx) return 'expense';
  if (INCOME_CATEGORIES.has(tx.category) || (tx.income > 0 && tx.expense === 0 && !TRANSFER_CATEGORIES.has(tx.category) && tx.category !== '残高')) {
    return 'income';
  }
  if (TRANSFER_CATEGORIES.has(tx.category) || tx.category === '残高') {
    return 'other';
  }
  return 'expense';
}

export function TransactionModal({
  accounts,
  categories,
  vendors,
  editing,
  onClose,
  onSave,
}: Props) {
  const [mode, setMode] = useState<Mode>(() => detectMode(editing));
  const [date, setDate] = useState(editing?.date ?? getTodayIso());
  const [vendor, setVendor] = useState(editing?.vendor ?? '');
  const [autoFillHint, setAutoFillHint] = useState('');
  const [categoryTouched, setCategoryTouched] = useState(Boolean(editing));
  const [accountTouched, setAccountTouched] = useState(Boolean(editing));
  const [category, setCategory] = useState(() => {
    if (editing) return editing.category;
    const firstExp = categories.find((c) => c.kind === 'expense');
    return firstExp?.name ?? '食費';
  });
  const [detail, setDetail] = useState(editing?.detail ?? '');
  const [amount, setAmount] = useState(() => {
    if (!editing) return '';
    if (editing.expense !== 0 && editing.income === 0) return String(editing.expense);
    if (editing.income !== 0 && editing.expense === 0) return String(editing.income);
    return String(editing.expense || editing.income);
  });
  const [incomeManual, setIncomeManual] = useState(() =>
    editing && editing.income !== 0 ? String(editing.income) : '',
  );
  const [expenseManual, setExpenseManual] = useState(() =>
    editing && editing.expense !== 0 ? String(editing.expense) : '',
  );
  const [account, setAccount] = useState(
    editing?.account ?? accounts[0]?.name ?? '現金',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const filteredCategories = categories.filter((c) => {
    if (mode === 'expense') return c.kind === 'expense';
    if (mode === 'income') return c.kind === 'income';
    return c.kind === 'balance' || c.kind === 'transfer';
  });

  const handleModeChange = (next: Mode) => {
    setMode(next);
    const list = categories.filter((c) => {
      if (next === 'expense') return c.kind === 'expense';
      if (next === 'income') return c.kind === 'income';
      return c.kind === 'balance' || c.kind === 'transfer';
    });
    if (list.length > 0 && !list.some((c) => c.name === category)) {
      setCategory(list[0].name);
    }
  };

  const handleVendorChange = (value: string) => {
    setVendor(value);
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      setAutoFillHint('');
      return;
    }
    const matched = vendors.find(
      (v) => v.name.toLowerCase() === trimmed || v.aliases.some((a) => a.toLowerCase() === trimmed),
    );
    if (!matched) {
      setAutoFillHint('');
      return;
    }

    const hints: string[] = [];
    if (matched.name !== value.trim()) {
      hints.push(`正式名称「${matched.name}」で登録`);
    }
    if (!categoryTouched && matched.defaultCategory) {
      const catObj = categories.find((c) => c.name === matched.defaultCategory);
      if (catObj) {
        if (catObj.kind === 'income') setMode('income');
        else if (catObj.kind === 'expense') setMode('expense');
        else setMode('other');
        setCategory(catObj.name);
        hints.push(`科目: ${catObj.name}`);
      }
    }
    if (!accountTouched && matched.defaultAccount && accounts.some((a) => a.name === matched.defaultAccount)) {
      setAccount(matched.defaultAccount);
      hints.push(`口座: ${matched.defaultAccount}`);
    }
    setAutoFillHint(hints.length > 0 ? `マスタ自動補完 → ${hints.join(' / ')}` : '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    let income = 0;
    let expense = 0;
    if (mode === 'expense') {
      const val = Number(amount);
      if (!Number.isFinite(val) || val === 0) {
        setError('金額を入力してください。');
        return;
      }
      expense = Math.round(val);
    } else if (mode === 'income') {
      const val = Number(amount);
      if (!Number.isFinite(val) || val === 0) {
        setError('金額を入力してください。');
        return;
      }
      income = Math.round(val);
    } else {
      income = Math.round(Number(incomeManual) || 0);
      expense = Math.round(Number(expenseManual) || 0);
      if (income === 0 && expense === 0) {
        setError('収入または支出の金額を入力してください。');
        return;
      }
    }

    setSaving(true);
    try {
      await onSave({
        id: editing?.id,
        date,
        yearMonth: date.slice(0, 7),
        vendor,
        category,
        detail,
        income,
        expense,
        account,
        transferGroupId: editing?.transferGroupId,
        sourceRow: editing?.sourceRow,
        createdBy: editing?.createdBy,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存に失敗しました。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-bold text-slate-900">
            {editing ? '取引を編集' : '新しい取引を登録'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1">
            {(
              [
                ['expense', '支出'],
                ['income', '収入'],
                ['other', '残高・調整'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => handleModeChange(k)}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === k
                    ? k === 'expense'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : k === 'income'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">日付</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">口座</label>
              <select
                value={account}
                onChange={(e) => {
                  setAccount(e.target.value);
                  setAccountTouched(true);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">科目</label>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setCategoryTouched(true);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
                {editing &&
                  editing.category &&
                  !filteredCategories.some((c) => c.name === editing.category) && (
                    <option value={editing.category}>{editing.category}</option>
                  )}
              </select>
            </div>

            {mode !== 'other' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  金額（円）
                </label>
                <input
                  type="number"
                  required
                  step="1"
                  placeholder="例: 3500"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-right text-sm font-semibold tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">収入</label>
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    value={incomeManual}
                    onChange={(e) => setIncomeManual(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-right text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">支出</label>
                  <input
                    type="number"
                    step="1"
                    placeholder="0"
                    value={expenseManual}
                    onChange={(e) => setExpenseManual(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-right text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              利用機関（マスタ選択で科目・口座を自動補完）
            </label>
            <input
              type="text"
              list="vendor-suggestions"
              placeholder="例: Amazon、ローソン、ヨークフーズ"
              value={vendor}
              onChange={(e) => handleVendorChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <datalist id="vendor-suggestions">
              {vendors.map((v) => (
                <option key={v.id} value={v.name}>
                  {v.defaultCategory ? `${v.defaultCategory}` : ''}
                </option>
              ))}
            </datalist>
            {autoFillHint && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600">
                <Sparkles className="h-3 w-3" />
                {autoFillHint}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">内訳・メモ</label>
            <input
              type="text"
              placeholder="任意の補足メモ"
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? '保存中...' : editing ? '更新する' : '登録する'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
