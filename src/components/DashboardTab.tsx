import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Plus,
  Settings,
  Smartphone,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  AccountBalanceRow,
  AccountType,
  BudgetRow,
  MonthlySummaryRow,
  Transaction,
} from '../types';
import {
  formatDateJP,
  formatSignedYen,
  formatYearMonthJP,
  formatYen,
  TRANSFER_CATEGORIES,
} from '../lib/accounting';
import { exportAccountSummaryCsv } from '../lib/csv';

interface Props {
  accountBalances: AccountBalanceRow[];
  totalBalance: number;
  categoryCount: number;
  currentMonth: string;
  currentMonthSummary: MonthlySummaryRow | undefined;
  latestCumulativeProfit: number;
  startMonth: string;
  expenseBudgetRows: BudgetRow[];
  recentTransactions: Transaction[];
  onOpenNewTx: () => void;
  onOpenTransfer: () => void;
  onSelectAccount: (accountName: string) => void;
  onGoToBudget: () => void;
  onGoToTransactions: () => void;
  onGoToSettings: () => void;
  onApplyPresetCategories: () => Promise<void>;
}

const TYPE_META: Record<AccountType, { label: string; icon: typeof Wallet; badge: string }> = {
  cash: { label: '現金', icon: Wallet, badge: 'bg-amber-50 text-amber-700' },
  bank: { label: '銀行口座', icon: Building2, badge: 'bg-indigo-50 text-indigo-700' },
  credit: { label: 'クレジットカード', icon: CreditCard, badge: 'bg-rose-50 text-rose-700' },
  emoney: { label: '電子マネー', icon: Smartphone, badge: 'bg-sky-50 text-sky-700' },
  other: { label: 'その他', icon: Wallet, badge: 'bg-slate-100 text-slate-700' },
};

export function DashboardTab({
  accountBalances,
  totalBalance,
  categoryCount,
  currentMonth,
  currentMonthSummary,
  latestCumulativeProfit,
  startMonth,
  expenseBudgetRows,
  recentTransactions,
  onOpenNewTx,
  onOpenTransfer,
  onSelectAccount,
  onGoToBudget,
  onGoToTransactions,
  onGoToSettings,
  onApplyPresetCategories,
}: Props) {
  const topBudgets = [...expenseBudgetRows]
    .filter((r) => r.budget > 0 || r.actual > 0)
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 6);

  const hasAccounts = accountBalances.length > 0;
  const hasCategories = categoryCount > 0;
  const hasTransactions = recentTransactions.length > 0;
  const showOnboarding = !hasAccounts || !hasCategories || !hasTransactions;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">ダッシュボード</h1>
          <p className="text-sm text-slate-500">
            口座残高・{formatYearMonthJP(currentMonth)}の収支・通算損益のサマリ
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={accountBalances.length < 2}
            onClick={onOpenTransfer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-40"
          >
            <ArrowRightLeft className="h-4 w-4" />
            振替登録
          </button>
          <button
            type="button"
            disabled={!hasAccounts || !hasCategories}
            onClick={onOpenNewTx}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            取引を登録
          </button>
        </div>
      </div>

      {/* Onboarding Guide when empty */}
      {showOnboarding && (
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">はじめましょう（初期セットアップ）</h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            初期データなしのクリーンな状態です。以下の3ステップですぐに会計管理を始められます。
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-600">STEP 1</span>
                {hasAccounts && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">口座を追加する</div>
              <p className="mt-1 text-xs text-slate-500">
                現金・銀行口座・クレジットカードなどを登録します（現在 {accountBalances.length} 件）。
              </p>
              <button
                type="button"
                onClick={onGoToSettings}
                className="mt-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Settings className="h-3.5 w-3.5" />
                設定で口座を追加
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-600">STEP 2</span>
                {hasCategories && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">科目を準備する</div>
              <p className="mt-1 text-xs text-slate-500">
                一般的な基本科目（18種）を一括追加するか、設定から自由に作成できます（現在 {categoryCount} 件）。
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void onApplyPresetCategories()}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  基本科目を一括追加
                </button>
                <button
                  type="button"
                  onClick={onGoToSettings}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  手動で追加
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-600">STEP 3</span>
                {hasTransactions && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">初期残高・取引を登録</div>
              <p className="mt-1 text-xs text-slate-500">
                口座の期首残高（科目: 残高）や日々の収入・支出を登録しましょう。
              </p>
              <button
                type="button"
                disabled={!hasAccounts || !hasCategories}
                onClick={onOpenNewTx}
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                最初の取引を登録
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">総資産残高（全口座合計）</div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatYen(totalBalance)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            登録口座 {accountBalances.length} 件（クレカ未払分を含む純残高）
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            {formatYearMonthJP(currentMonth)} 実収入
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-emerald-600 tabular-nums">
            {formatYen(currentMonthSummary?.realIncome ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-400">収入科目の合計</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            {formatYearMonthJP(currentMonth)} 実質支出
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-rose-600 tabular-nums">
            {formatYen(currentMonthSummary?.realExpense ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            当月収支:{' '}
            <span
              className={`font-semibold tabular-nums ${
                (currentMonthSummary?.netBalance ?? 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedYen(currentMonthSummary?.netBalance ?? 0)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-700">通算累計損益（開始時〜）</span>
            <TrendingUp className="h-4 w-4 text-indigo-600" />
          </div>
          <div
            className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
              latestCumulativeProfit >= 0 ? 'text-indigo-700' : 'text-rose-700'
            }`}
          >
            {formatSignedYen(latestCumulativeProfit)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {startMonth ? `${formatYearMonthJP(startMonth)}からの通算累計` : '取引を登録すると集計されます'}
          </div>
        </div>
      </div>

      {/* Account Summary Grid */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">口座サマリ</h2>
            <p className="text-xs text-slate-500">口座をクリックすると該当口座の取引履歴を表示します</p>
          </div>
          {hasAccounts && (
            <button
              type="button"
              onClick={() => exportAccountSummaryCsv(accountBalances, totalBalance)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              CSV出力
            </button>
          )}
        </div>

        {!hasAccounts ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">
            まだ口座が登録されていません。「出力・設定」から口座を追加してください。
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {accountBalances.map((row) => {
              const meta = TYPE_META[row.account.type] ?? TYPE_META.other;
              const Icon = meta.icon;
              return (
                <button
                  key={row.account.id}
                  type="button"
                  onClick={() => onSelectAccount(row.account.name)}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/30"
                >
                  <div className="flex items-center gap-3">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${meta.badge}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">{row.account.name}</div>
                      <div className="text-xs text-slate-400">
                        {meta.label}・{row.txCount.toLocaleString()}件
                      </div>
                    </div>
                  </div>
                  <div
                    className={`text-base font-bold tabular-nums ${
                      row.balance < 0 ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    {formatYen(row.balance)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom 2 columns: Budget Highlights & Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {formatYearMonthJP(currentMonth)} 予実ハイライト
            </h2>
            <button
              type="button"
              onClick={onGoToBudget}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              すべて見る →
            </button>
          </div>
          {topBudgets.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              予算または当月の支出実績がまだありません
            </div>
          ) : (
            <div className="space-y-3">
              {topBudgets.map((row) => {
                const over = row.diff < 0;
                const width = Math.min(100, row.ratio);
                return (
                  <div key={row.category.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">{row.category.name}</span>
                      <span className="tabular-nums text-slate-600">
                        <strong className={over ? 'text-rose-600' : 'text-slate-900'}>
                          {formatYen(row.actual)}
                        </strong>{' '}
                        / {formatYen(row.budget)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${over ? 'bg-rose-500' : 'bg-indigo-500'}`}
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">直近の取引</h2>
            <button
              type="button"
              onClick={onGoToTransactions}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              取引一覧へ →
            </button>
          </div>
          {recentTransactions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              まだ取引データがありません
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => {
                const isTransfer = TRANSFER_CATEGORIES.has(tx.category);
                const net = tx.income - tx.expense;
                return (
                  <div key={tx.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="min-w-0 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-slate-900">
                          {tx.vendor || tx.category || '（未分類）'}
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                            isTransfer
                              ? 'bg-sky-50 text-sky-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {tx.category || '未分類'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {formatDateJP(tx.date)} ・ {tx.account}
                        {tx.detail ? ` ・ ${tx.detail}` : ''}
                      </div>
                    </div>
                    <div
                      className={`shrink-0 font-bold tabular-nums ${
                        net > 0 ? 'text-emerald-600' : net < 0 ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {formatSignedYen(net)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
