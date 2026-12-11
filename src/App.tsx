import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowRightLeft,
  BarChart3,
  LayoutDashboard,
  List,
  LogIn,
  LogOut,
  PieChart as PieChartIcon,
  Plus,
  Settings,
  Store,
  Tags,
  Wallet,
} from 'lucide-react';
import { auth, googleProvider, isFirebaseConfigured } from './lib/firebase';
import {
  addAccount,
  addCategory,
  applyPresetCategories,
  deleteTransactions,
  loadAppData,
  mergeVendors,
  resetLocalData,
  saveTransaction,
  saveTransfer,
  saveVendor,
  updateAccessConfig,
  updateCategoryBudget,
  updateDismissedMergePairs,
  type AppDataSnapshot,
} from './lib/store';
import {
  computeAccountBalances,
  computeBudgetSummary,
  computeMonthlySummary,
} from './lib/accounting';
import type { AccountType, CategoryKind, Transaction, TransferInput, Vendor } from './types';
import { DashboardTab } from './components/DashboardTab';
import { TransactionsTab } from './components/TransactionsTab';
import { BudgetTab } from './components/BudgetTab';
import { MonthlyTab } from './components/MonthlyTab';
import { CategorySummaryTab } from './components/CategorySummaryTab';
import { VendorsTab } from './components/VendorsTab';
import { SettingsTab } from './components/SettingsTab';
import { TransactionModal } from './components/TransactionModal';
import { TransferModal } from './components/TransferModal';
import { BootstrapScreen } from './components/BootstrapScreen';

type TabKey =
  | 'dashboard'
  | 'transactions'
  | 'budget'
  | 'monthly'
  | 'category-summary'
  | 'vendors'
  | 'settings';

const NAV_ITEMS: { key: TabKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'dashboard', label: 'ダッシュボード', icon: LayoutDashboard },
  { key: 'transactions', label: '取引一覧', icon: List },
  { key: 'budget', label: '予実管理', icon: PieChartIcon },
  { key: 'monthly', label: '月次サマリ', icon: BarChart3 },
  { key: 'category-summary', label: '科目サマリ', icon: Tags },
  { key: 'vendors', label: '利用機関', icon: Store },
  { key: 'settings', label: '出力・設定', icon: Settings },
];

function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [data, setData] = useState<AppDataSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tab, setTab] = useState<TabKey>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [txMonthFilter, setTxMonthFilter] = useState('');
  const [txAccountFilter, setTxAccountFilter] = useState('');
  const [txCategoryFilter, setTxCategoryFilter] = useState('');
  const [txQueryFilter, setTxQueryFilter] = useState('');

  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (isFirebaseConfigured && !user) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    loadAppData()
      .then((snapshot) => {
        if (cancelled) return;
        setData(snapshot);
        const months = [
          ...new Set(snapshot.transactions.map((t) => t.yearMonth).filter(Boolean)),
        ].sort();
        const latest = months[months.length - 1] ?? getCurrentYearMonth();
        setSelectedMonth((prev) => prev || latest);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'データの読み込みに失敗しました。アクセス権限をご確認ください。',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const accounts = data?.accounts ?? [];
  const categories = data?.categories ?? [];
  const vendors = data?.vendors ?? [];
  const transactions = data?.transactions ?? [];

  const { rows: accountBalances, total: totalBalance } = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions],
  );

  const monthlySummary = useMemo(
    () => computeMonthlySummary(transactions, categories),
    [transactions, categories],
  );

  const availableMonths = useMemo(
    () => monthlySummary.map((m) => m.yearMonth),
    [monthlySummary],
  );

  const activeMonth =
    selectedMonth || availableMonths[availableMonths.length - 1] || getCurrentYearMonth();

  const currentMonthSummary = useMemo(
    () => monthlySummary.find((m) => m.yearMonth === activeMonth),
    [monthlySummary, activeMonth],
  );

  const latestCumulativeProfit =
    monthlySummary.length > 0 ? monthlySummary[monthlySummary.length - 1].cumulativeProfit : 0;

  const budgetSummary = useMemo(
    () => computeBudgetSummary(activeMonth, categories, transactions),
    [activeMonth, categories, transactions],
  );

  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            (b.sourceRow ?? 0) - (a.sourceRow ?? 0) ||
            b.id.localeCompare(a.id),
        )
        .slice(0, 10),
    [transactions],
  );

  const canCreateTx = accounts.length > 0 && categories.length > 0;
  const canCreateTransfer = accounts.length >= 2;

  const handleSaveTx = async (tx: Omit<Transaction, 'id'> & { id?: string }) => {
    if (!data) return;
    const { nextSnapshot } = await saveTransaction(tx, data, user?.email ?? undefined);
    setData(nextSnapshot);
  };

  const handleSaveTransfer = async (input: TransferInput) => {
    if (!data) return;
    const { nextSnapshot } = await saveTransfer(input, data, user?.email ?? undefined);
    setData(nextSnapshot);
  };

  const handleDeleteTxs = async (ids: string[]) => {
    if (!data) return;
    const nextSnapshot = await deleteTransactions(ids, data);
    setData(nextSnapshot);
  };

  const handleUpdateBudget = async (categoryId: string, newBudget: number) => {
    if (!data) return;
    const nextSnapshot = await updateCategoryBudget(categoryId, newBudget, data);
    setData(nextSnapshot);
  };

  const handleAddAccount = async (name: string, type: AccountType) => {
    if (!data) return;
    const nextSnapshot = await addAccount(name, type, data);
    setData(nextSnapshot);
  };

  const handleAddCategory = async (name: string, kind: CategoryKind, budget: number) => {
    if (!data) return;
    const nextSnapshot = await addCategory(name, kind, budget, data);
    setData(nextSnapshot);
  };

  const handleApplyPresetCategories = async (): Promise<number> => {
    if (!data) return 0;
    const { addedCount, nextSnapshot } = await applyPresetCategories(data);
    setData(nextSnapshot);
    return addedCount;
  };

  const handleSaveVendor = async (
    vendorInput: Omit<Vendor, 'id' | 'order'> & { id?: string; order?: number },
  ) => {
    if (!data) return;
    const nextSnapshot = await saveVendor(vendorInput, data);
    setData(nextSnapshot);
  };

  const handleMergeVendors = async (sourceId: string, targetId: string): Promise<number> => {
    if (!data) return 0;
    const { updatedTxCount, nextSnapshot } = await mergeVendors(sourceId, targetId, data);
    setData(nextSnapshot);
    return updatedTxCount;
  };

  const handleDismissMergePair = async (pairKey: string) => {
    if (!data) return;
    const nextSnapshot = await updateDismissedMergePairs(
      [...data.dismissedMergePairs, pairKey],
      data,
    );
    setData(nextSnapshot);
  };

  const handleRestoreMergePair = async (pairKey: string) => {
    if (!data) return;
    const nextSnapshot = await updateDismissedMergePairs(
      data.dismissedMergePairs.filter((k) => k !== pairKey),
      data,
    );
    setData(nextSnapshot);
  };

  const handleResetDismissedPairs = async () => {
    if (!data) return;
    const nextSnapshot = await updateDismissedMergePairs([], data);
    setData(nextSnapshot);
  };

  const handleUpdateAllowedEmails = async (emails: string[]) => {
    if (!data) return;
    const nextSnapshot = await updateAccessConfig(emails, data);
    setData(nextSnapshot);
  };

  const handleResetLocal = async () => {
    const nextSnapshot = await resetLocalData();
    setData(nextSnapshot);
  };

  if (isFirebaseConfigured && authReady && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white">
            <Wallet className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">収支管理</h1>
          <p className="mt-2 text-sm text-slate-500">
            許可された Google アカウントでログインしてください。
          </p>
          <button
            type="button"
            onClick={() => auth && void signInWithPopup(auth, googleProvider)}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <LogIn className="h-4 w-4" />
            Google アカウントでログイン
          </button>
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            {error ? error : '会計データを読み込み中...'}
          </p>
          {isFirebaseConfigured && user && error && (
            <button
              type="button"
              onClick={() => auth && void signOut(auth)}
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              別のアカウントでログイン
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isFirebaseConfigured && data.needsBootstrap && user?.email) {
    return (
      <BootstrapScreen
        userEmail={user.email}
        onComplete={(snapshot) => {
          setData(snapshot);
          const months = [
            ...new Set(snapshot.transactions.map((t) => t.yearMonth).filter(Boolean)),
          ].sort();
          const latest = months[months.length - 1] ?? getCurrentYearMonth();
          setSelectedMonth(latest);
        }}
        onSignOut={() => auth && void signOut(auth)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20 lg:flex lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900">収支管理</div>
            <div className="text-[11px] font-medium text-slate-400">
              {isFirebaseConfigured ? 'Firebase 同期中' : 'ローカルモード'}
            </div>
          </div>
        </div>

        <div className="space-y-1.5 p-3">
          <button
            type="button"
            disabled={!canCreateTx}
            onClick={() => {
              setEditingTx(null);
              setShowTxModal(true);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            取引を登録
          </button>
          <button
            type="button"
            disabled={!canCreateTransfer}
            onClick={() => setShowTransferModal(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-40"
          >
            <ArrowRightLeft className="h-4 w-4" />
            振替（移動/チャージ/カード）
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4 text-xs text-slate-500">
          {isFirebaseConfigured && user ? (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{user.email}</span>
              <button
                type="button"
                onClick={() => auth && void signOut(auth)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                title="ログアウト"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-100 p-2.5 text-[11px] leading-relaxed text-slate-600">
              <strong>ローカルモード</strong>
              <br />
              取引 {transactions.length.toLocaleString()} 件（ブラウザ保存）
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs lg:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="text-base font-bold text-slate-900">収支管理</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canCreateTransfer}
              onClick={() => setShowTransferModal(true)}
              className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 disabled:opacity-40"
            >
              振替
            </button>
            <button
              type="button"
              disabled={!canCreateTx}
              onClick={() => {
                setEditingTx(null);
                setShowTxModal(true);
              }}
              className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              + 登録
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
          {tab === 'dashboard' && (
            <DashboardTab
              accountBalances={accountBalances}
              totalBalance={totalBalance}
              categoryCount={categories.length}
              currentMonth={activeMonth}
              currentMonthSummary={currentMonthSummary}
              latestCumulativeProfit={latestCumulativeProfit}
              startMonth={availableMonths[0] ?? ''}
              expenseBudgetRows={budgetSummary.expenseRows}
              recentTransactions={recentTransactions}
              onOpenNewTx={() => {
                setEditingTx(null);
                setShowTxModal(true);
              }}
              onOpenTransfer={() => setShowTransferModal(true)}
              onSelectAccount={(accName) => {
                setTxAccountFilter(accName);
                setTxMonthFilter('');
                setTxCategoryFilter('');
                setTxQueryFilter('');
                setTab('transactions');
              }}
              onGoToBudget={() => setTab('budget')}
              onGoToTransactions={() => setTab('transactions')}
              onGoToSettings={() => setTab('settings')}
              onApplyPresetCategories={async () => {
                await handleApplyPresetCategories();
              }}
            />
          )}

          {tab === 'transactions' && (
            <TransactionsTab
              transactions={transactions}
              accounts={accounts}
              categories={categories}
              availableMonths={availableMonths}
              initialMonthFilter={txMonthFilter}
              initialAccountFilter={txAccountFilter}
              initialCategoryFilter={txCategoryFilter}
              initialQueryFilter={txQueryFilter}
              onClearExternalFilters={() => {
                setTxMonthFilter('');
                setTxAccountFilter('');
                setTxCategoryFilter('');
                setTxQueryFilter('');
              }}
              onOpenNewTx={() => {
                setEditingTx(null);
                setShowTxModal(true);
              }}
              onOpenTransfer={() => setShowTransferModal(true)}
              onEditTx={(tx) => {
                setEditingTx(tx);
                setShowTxModal(true);
              }}
              onDeleteTxs={handleDeleteTxs}
            />
          )}

          {tab === 'budget' && (
            <BudgetTab
              yearMonth={activeMonth}
              availableMonths={availableMonths}
              expenseRows={budgetSummary.expenseRows}
              incomeRows={budgetSummary.incomeRows}
              totalExpenseBudget={budgetSummary.totalExpenseBudget}
              totalExpenseActual={budgetSummary.totalExpenseActual}
              totalIncomeBudget={budgetSummary.totalIncomeBudget}
              totalIncomeActual={budgetSummary.totalIncomeActual}
              onChangeMonth={setSelectedMonth}
              onUpdateBudget={handleUpdateBudget}
            />
          )}

          {tab === 'monthly' && (
            <MonthlyTab
              rows={monthlySummary}
              onSelectMonth={(ym) => {
                setTxMonthFilter(ym);
                setTxAccountFilter('');
                setTxCategoryFilter('');
                setTxQueryFilter('');
                setTab('transactions');
              }}
            />
          )}

          {tab === 'category-summary' && (
            <CategorySummaryTab
              categories={categories}
              transactions={transactions}
              availableMonths={availableMonths}
              defaultMonth={activeMonth}
              onSelectCategory={(catName, ym) => {
                setTxMonthFilter(ym);
                setTxAccountFilter('');
                setTxCategoryFilter(catName);
                setTxQueryFilter('');
                setTab('transactions');
              }}
            />
          )}

          {tab === 'vendors' && (
            <VendorsTab
              vendors={vendors}
              transactions={transactions}
              categories={categories}
              accounts={accounts}
              availableMonths={availableMonths}
              defaultMonth={activeMonth}
              dismissedMergePairs={data.dismissedMergePairs}
              onSaveVendor={handleSaveVendor}
              onMergeVendors={handleMergeVendors}
              onDismissMergePair={handleDismissMergePair}
              onRestoreMergePair={handleRestoreMergePair}
              onResetDismissedPairs={handleResetDismissedPairs}
              onSelectVendor={(vendorName, ym = '') => {
                setTxMonthFilter(ym);
                setTxAccountFilter('');
                setTxCategoryFilter('');
                setTxQueryFilter(vendorName);
                setTab('transactions');
              }}
            />
          )}

          {tab === 'settings' && (
            <SettingsTab
              accounts={accounts}
              categories={categories}
              vendors={vendors}
              transactions={transactions}
              accountBalances={accountBalances}
              totalBalance={totalBalance}
              monthlySummary={monthlySummary}
              currentMonth={activeMonth}
              expenseBudgetRows={budgetSummary.expenseRows}
              incomeBudgetRows={budgetSummary.incomeRows}
              accessConfig={data.accessConfig}
              onAddAccount={handleAddAccount}
              onAddCategory={handleAddCategory}
              onApplyPresetCategories={handleApplyPresetCategories}
              onUpdateAllowedEmails={handleUpdateAllowedEmails}
              onResetLocal={handleResetLocal}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 border-t border-slate-200 bg-white lg:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex min-w-0 flex-col items-center justify-center px-0.5 py-2 text-[9px] font-semibold ${
                active ? 'text-indigo-600' : 'text-slate-500'
              }`}
            >
              <Icon className="mb-0.5 h-4 w-4 shrink-0" />
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {showTxModal && (
        <TransactionModal
          accounts={accounts}
          categories={categories}
          vendors={vendors}
          editing={editingTx}
          onClose={() => {
            setShowTxModal(false);
            setEditingTx(null);
          }}
          onSave={handleSaveTx}
        />
      )}

      {showTransferModal && (
        <TransferModal
          accounts={accounts}
          onClose={() => setShowTransferModal(false)}
          onSave={handleSaveTransfer}
        />
      )}
    </div>
  );
}
