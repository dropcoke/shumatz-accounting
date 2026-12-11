import { useState, type FormEvent } from 'react';
import {
  Cloud,
  Download,
  FileJson,
  HardDrive,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AccessConfig,
  Account,
  AccountBalanceRow,
  AccountType,
  BudgetRow,
  Category,
  CategoryKind,
  MonthlySummaryRow,
  Transaction,
  Vendor,
} from '../types';
import { isFirebaseConfigured } from '../lib/firebase';
import {
  exportAccountSummaryCsv,
  exportBudgetCsv,
  exportMonthlySummaryCsv,
  exportTransactionsCsv,
} from '../lib/csv';

interface Props {
  accounts: Account[];
  categories: Category[];
  vendors: Vendor[];
  transactions: Transaction[];
  accountBalances: AccountBalanceRow[];
  totalBalance: number;
  monthlySummary: MonthlySummaryRow[];
  currentMonth: string;
  expenseBudgetRows: BudgetRow[];
  incomeBudgetRows: BudgetRow[];
  accessConfig: AccessConfig;
  onAddAccount: (name: string, type: AccountType) => Promise<void>;
  onAddCategory: (name: string, kind: CategoryKind, monthlyBudget: number) => Promise<void>;
  onApplyPresetCategories: () => Promise<number>;
  onUpdateAllowedEmails: (emails: string[]) => Promise<void>;
  onResetLocal: () => Promise<void>;
}

export function SettingsTab({
  accounts,
  categories,
  vendors,
  transactions,
  accountBalances,
  totalBalance,
  monthlySummary,
  currentMonth,
  expenseBudgetRows,
  incomeBudgetRows,
  accessConfig,
  onAddAccount,
  onAddCategory,
  onApplyPresetCategories,
  onUpdateAllowedEmails,
  onResetLocal,
}: Props) {
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('bank');
  const [newCatName, setNewCatName] = useState('');
  const [newCatKind, setNewCatKind] = useState<CategoryKind>('expense');
  const [newCatBudget, setNewCatBudget] = useState('0');
  const [newEmail, setNewEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const handleAddAcc = async (e: FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) return;
    await onAddAccount(newAccName, newAccType);
    setNewAccName('');
    flash('口座を追加しました');
  };

  const handleAddCat = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await onAddCategory(newCatName, newCatKind, Number(newCatBudget) || 0);
    setNewCatName('');
    setNewCatBudget('0');
    flash('科目を追加しました');
  };

  const handleAddEmail = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) return;
    await onUpdateAllowedEmails([...accessConfig.allowedEmails, cleaned]);
    setNewEmail('');
    flash('共有メンバーを追加しました');
  };

  const handleRemoveEmail = async (email: string) => {
    if (accessConfig.ownerEmails.includes(email)) return;
    await onUpdateAllowedEmails(accessConfig.allowedEmails.filter((e) => e !== email));
    flash('共有メンバーを削除しました');
  };

  const handleExportJsonBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      sourceSpreadsheetId: '',
      accounts,
      categories,
      vendors,
      transactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `accounting-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flash('JSON バックアップを出力しました');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">エクスポート・設定</h1>
          <p className="text-sm text-slate-500">
            口座・科目マスタ管理、共有メンバー設定、CSV・JSON バックアップ出力
          </p>
        </div>
        {statusMsg && (
          <div className="rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
            {statusMsg}
          </div>
        )}
      </div>

      {/* Master Data */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">口座マスタ追加</h2>
          <form onSubmit={handleAddAcc} className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              required
              placeholder="口座名（例: 現金、メイン銀行）"
              value={newAccName}
              onChange={(e) => setNewAccName(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <select
              value={newAccType}
              onChange={(e) => setNewAccType(e.target.value as AccountType)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="bank">銀行口座</option>
              <option value="cash">現金</option>
              <option value="credit">クレジットカード</option>
              <option value="emoney">電子マネー</option>
              <option value="other">その他</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              追加
            </button>
          </form>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {accounts.length === 0 ? (
              <span className="text-xs text-slate-400">口座がまだ登録されていません</span>
            ) : (
              accounts.map((a) => (
                <span
                  key={a.id}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {a.name}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">科目マスタ追加</h2>
            <button
              type="button"
              onClick={async () => {
                const count = await onApplyPresetCategories();
                flash(
                  count > 0
                    ? `基本科目プリセットを ${count} 件追加しました`
                    : '基本科目プリセットはすべて登録済みです',
                );
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Sparkles className="h-3.5 w-3.5" />
              基本科目を一括追加
            </button>
          </div>
          <form onSubmit={handleAddCat} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="科目名"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <select
              value={newCatKind}
              onChange={(e) => setNewCatKind(e.target.value as CategoryKind)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="expense">支出</option>
              <option value="income">収入</option>
              <option value="transfer">振替</option>
              <option value="balance">残高</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                step="1000"
                placeholder="月予算"
                value={newCatBudget}
                onChange={(e) => setNewCatBudget(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-right text-sm tabular-nums"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                追加
              </button>
            </div>
          </form>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {categories.length === 0 ? (
              <span className="text-xs text-slate-400">科目がまだ登録されていません</span>
            ) : (
              categories.map((c) => (
                <span
                  key={c.id}
                  className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                >
                  {c.name}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* CSV & JSON Export */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              スプレッドシート / CSV・JSON エクスポート
            </h2>
          </div>
          <button
            type="button"
            onClick={handleExportJsonBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <FileJson className="h-3.5 w-3.5" />
            全データ JSON バックアップ
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          UTF-8（BOM付き）で出力するため、Google スプレッドシートや Excel でそのまま文字化けなく開けます。
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => exportTransactionsCsv(transactions, 'all')}
            className="flex flex-col items-start rounded-xl border border-slate-200 p-4 text-left hover:border-indigo-300 hover:bg-indigo-50/40"
          >
            <span className="text-sm font-bold text-slate-900">全取引明細 CSV</span>
            <span className="mt-1 text-xs text-slate-500">
              スプレッドシート互換（{transactions.length.toLocaleString()}件）
            </span>
          </button>

          <button
            type="button"
            onClick={() => exportMonthlySummaryCsv(monthlySummary)}
            className="flex flex-col items-start rounded-xl border border-slate-200 p-4 text-left hover:border-indigo-300 hover:bg-indigo-50/40"
          >
            <span className="text-sm font-bold text-slate-900">月次サマリ CSV</span>
            <span className="mt-1 text-xs text-slate-500">
              月別収支・開始時からの累計損益
            </span>
          </button>

          <button
            type="button"
            onClick={() => exportBudgetCsv(currentMonth, expenseBudgetRows, incomeBudgetRows)}
            className="flex flex-col items-start rounded-xl border border-slate-200 p-4 text-left hover:border-indigo-300 hover:bg-indigo-50/40"
          >
            <span className="text-sm font-bold text-slate-900">予実サマリ CSV</span>
            <span className="mt-1 text-xs text-slate-500">
              {currentMonth} の科目別 予算・実績
            </span>
          </button>

          <button
            type="button"
            onClick={() => exportAccountSummaryCsv(accountBalances, totalBalance)}
            className="flex flex-col items-start rounded-xl border border-slate-200 p-4 text-left hover:border-indigo-300 hover:bg-indigo-50/40"
          >
            <span className="text-sm font-bold text-slate-900">口座サマリ CSV</span>
            <span className="mt-1 text-xs text-slate-500">
              全{accounts.length}口座の現在残高一覧
            </span>
          </button>
        </div>
      </div>

      {/* Sharing */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">共有メンバー（許可 Google アカウント）</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Firebase 本番モード時は、ここに登録された Google アカウント（メール認証済み）のみが Firestore データへアクセスできます。
        </p>

        <form onSubmit={handleAddEmail} className="mt-4 flex flex-wrap gap-2">
          <input
            type="email"
            required
            placeholder="member@gmail.com"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            メンバー追加
          </button>
        </form>

        <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {accessConfig.allowedEmails.length === 0 ? (
            <div className="px-4 py-3 text-xs text-slate-400">
              Firebase デプロイ・初回セットアップ完了後に許可アカウントがここに表示されます。
            </div>
          ) : (
            accessConfig.allowedEmails.map((email) => {
              const isOwner = accessConfig.ownerEmails.includes(email);
              return (
                <div key={email} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span className="font-medium text-slate-800">{email}</span>
                    {isOwner && (
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        オーナー
                      </span>
                    )}
                  </div>
                  {!isOwner && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveEmail(email)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="削除"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Mode Status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {isFirebaseConfigured ? (
              <Cloud className="mt-0.5 h-5 w-5 text-emerald-600" />
            ) : (
              <HardDrive className="mt-0.5 h-5 w-5 text-amber-600" />
            )}
            <div>
              <h2 className="text-base font-bold text-slate-900">
                現在の接続モード:{' '}
                {isFirebaseConfigured
                  ? 'Firebase 本番モード（Firestore 同期）'
                  : 'ローカルモード（ブラウザ IndexedDB）'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {isFirebaseConfigured
                  ? 'データは Cloud Firestore に保存され、許可された Google アカウント間で共有されます。'
                  : '初期データなしのローカルモードで動作しています。.env.local を設定してデプロイすると Firebase 本番モードに切り替わります。'}
              </p>
            </div>
          </div>

          {!isFirebaseConfigured && (
            <button
              type="button"
              onClick={async () => {
                await onResetLocal();
                flash('ローカルデータをすべて消去し、空の状態へ戻しました');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              全データを空に戻す
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
