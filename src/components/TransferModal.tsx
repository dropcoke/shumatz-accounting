import { useState, type FormEvent } from 'react';
import { ArrowRight, ArrowRightLeft, X } from 'lucide-react';
import type { Account, TransferCategory, TransferInput } from '../types';
import { formatYen, getTodayIso } from '../lib/accounting';

interface Props {
  accounts: Account[];
  onClose: () => void;
  onSave: (input: TransferInput) => Promise<void>;
}

const TRANSFER_META: Record<
  TransferCategory,
  { hint: string; defaultFrom: string; defaultTo: string }
> = {
  移動: {
    hint: '銀行口座間や現金引き出しなど、口座間の資金移動を1回で出金・入金として登録します。',
    defaultFrom: '楽天銀行',
    defaultTo: '現金',
  },
  チャージ: {
    hint: 'SUICA・PayPay・楽天マネーなどへのチャージを出金元とチャージ先へ同時反映します。',
    defaultFrom: '楽天カード',
    defaultTo: 'SUICA',
  },
  クレジット支払: {
    hint: '銀行口座からクレジットカードへ引き落とし額を振り替え、カードのマイナス残高を相殺します。',
    defaultFrom: '楽天銀行',
    defaultTo: '楽天カード',
  },
};

export function TransferModal({ accounts, onClose, onSave }: Props) {
  const accountNames = accounts.map((a) => a.name);
  const pickAccount = (preferred: string, fallbackIndex: number) =>
    accountNames.includes(preferred)
      ? preferred
      : (accountNames[fallbackIndex] ?? accountNames[0] ?? '');

  const [category, setCategory] = useState<TransferCategory>('移動');
  const [date, setDate] = useState(getTodayIso());
  const [fromAccount, setFromAccount] = useState(() =>
    pickAccount(TRANSFER_META['移動'].defaultFrom, 0),
  );
  const [toAccount, setToAccount] = useState(() =>
    pickAccount(TRANSFER_META['移動'].defaultTo, 1),
  );
  const [amount, setAmount] = useState('');
  const [vendor, setVendor] = useState('');
  const [detail, setDetail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleCategoryChange = (next: TransferCategory) => {
    setCategory(next);
    const meta = TRANSFER_META[next];
    setFromAccount(pickAccount(meta.defaultFrom, 0));
    setToAccount(pickAccount(meta.defaultTo, 1));
  };

  const parsedAmount = Math.abs(Math.round(Number(amount) || 0));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (fromAccount === toAccount) {
      setError('出金元と入金先に異なる口座を選択してください。');
      return;
    }
    if (parsedAmount <= 0) {
      setError('1円以上の金額を入力してください。');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        date,
        category,
        fromAccount,
        toAccount,
        amount: parsedAmount,
        vendor,
        detail,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '振替の登録に失敗しました。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">一括振替登録</h2>
          </div>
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
            {(['移動', 'チャージ', 'クレジット支払'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  category === cat
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs leading-relaxed text-sky-800">
            {TRANSFER_META[category].hint}
          </p>

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                出金元（減る口座）
              </label>
              <select
                value={fromAccount}
                onChange={(e) => setFromAccount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="pb-2 text-slate-400">
              <ArrowRight className="h-5 w-5" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                入金先（増える口座）
              </label>
              <select
                value={toAccount}
                onChange={(e) => setToAccount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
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
              <label className="mb-1 block text-xs font-semibold text-slate-600">日付</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                振替金額（円）
              </label>
              <input
                type="number"
                required
                min="1"
                step="1"
                placeholder="例: 50000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-right text-sm font-semibold tabular-nums focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                利用機関（任意）
              </label>
              <input
                type="text"
                placeholder={`省略時: ${fromAccount} → ${toAccount}`}
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                メモ（任意）
              </label>
              <input
                type="text"
                placeholder="例: 12月分引き落とし"
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {parsedAmount > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="mb-1.5 font-semibold text-slate-600">
                登録される2件の明細プレビュー（月次収支には計上されません）
              </div>
              <div className="space-y-1 tabular-nums">
                <div className="flex items-center justify-between text-rose-700">
                  <span>
                    出金: <strong>{fromAccount}</strong>（{category}）
                  </span>
                  <span className="font-semibold">-{formatYen(parsedAmount)}</span>
                </div>
                <div className="flex items-center justify-between text-emerald-700">
                  <span>
                    入金: <strong>{toAccount}</strong>（{category}）
                  </span>
                  <span className="font-semibold">+{formatYen(parsedAmount)}</span>
                </div>
              </div>
            </div>
          )}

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
              className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {saving ? '登録中...' : '出金・入金を同時登録'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
