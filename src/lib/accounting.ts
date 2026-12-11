import type {
  Account,
  AccountBalanceRow,
  BudgetRow,
  Category,
  CategoryKind,
  CategorySummaryRow,
  MonthlySummaryRow,
  Transaction,
  VendorSummaryRow,
} from '../types';

export const INCOME_CATEGORIES = new Set(['売上', '給与', 'その他収入']);
export const TRANSFER_CATEGORIES = new Set(['クレジット支払', 'チャージ', '移動']);
export const BALANCE_CATEGORIES = new Set(['残高']);

function buildKindSets(categories?: Category[]) {
  const incomeSet = new Set(INCOME_CATEGORIES);
  const transferSet = new Set(TRANSFER_CATEGORIES);
  const balanceSet = new Set(BALANCE_CATEGORIES);

  if (categories) {
    for (const c of categories) {
      if (c.kind === 'income') incomeSet.add(c.name);
      else if (c.kind === 'transfer') transferSet.add(c.name);
      else if (c.kind === 'balance') balanceSet.add(c.name);
    }
  }
  return { incomeSet, transferSet, balanceSet };
}

export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
): { rows: AccountBalanceRow[]; total: number } {
  const sumByAccount = new Map<string, number>();
  const countByAccount = new Map<string, number>();

  for (const tx of transactions) {
    if (!tx.account) continue;
    sumByAccount.set(tx.account, (sumByAccount.get(tx.account) ?? 0) + (tx.income - tx.expense));
    countByAccount.set(tx.account, (countByAccount.get(tx.account) ?? 0) + 1);
  }

  const sorted = [...accounts].sort((a, b) => a.order - b.order);
  const rows: AccountBalanceRow[] = sorted.map((account) => ({
    account,
    balance: sumByAccount.get(account.name) ?? 0,
    txCount: countByAccount.get(account.name) ?? 0,
  }));

  const total = rows.reduce((acc, r) => acc + r.balance, 0);
  return { rows, total };
}

/**
 * 月次サマリを計算する。
 * 累計損益 (cumulativeProfit) はリセットせず、開始月からの通算累積和を算出する。
 */
export function computeMonthlySummary(
  transactions: Transaction[],
  categories?: Category[],
): MonthlySummaryRow[] {
  const { incomeSet, transferSet } = buildKindSets(categories);
  const byMonth = new Map<
    string,
    { realIncome: number; realExpense: number; txCount: number }
  >();

  for (const tx of transactions) {
    const ym = tx.yearMonth || tx.date.slice(0, 7);
    if (!ym) continue;
    const entry = byMonth.get(ym) ?? { realIncome: 0, realExpense: 0, txCount: 0 };
    entry.txCount += 1;

    if (incomeSet.has(tx.category)) {
      entry.realIncome += tx.income;
    }
    if (!transferSet.has(tx.category)) {
      entry.realExpense += tx.expense;
    }
    byMonth.set(ym, entry);
  }

  const months = [...byMonth.keys()].sort();
  if (months.length === 0) return [];

  const start = months[0];
  const end = months[months.length - 1];
  const allMonths: string[] = [];
  let [y, m] = start.split('-').map(Number);
  const [ey, em] = end.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    allMonths.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  let cumulative = 0;
  return allMonths.map((yearMonth) => {
    const entry = byMonth.get(yearMonth) ?? { realIncome: 0, realExpense: 0, txCount: 0 };
    const netBalance = entry.realIncome - entry.realExpense;
    cumulative += netBalance;
    return {
      yearMonth,
      realIncome: entry.realIncome,
      realExpense: entry.realExpense,
      netBalance,
      cumulativeProfit: cumulative,
      txCount: entry.txCount,
    };
  });
}

export function computeBudgetSummary(
  yearMonth: string,
  categories: Category[],
  transactions: Transaction[],
): {
  expenseRows: BudgetRow[];
  incomeRows: BudgetRow[];
  totalExpenseBudget: number;
  totalExpenseActual: number;
  totalIncomeBudget: number;
  totalIncomeActual: number;
} {
  const { incomeSet, transferSet, balanceSet } = buildKindSets(categories);
  const expenseMap = new Map<string, number>();
  const incomeMap = new Map<string, number>();

  for (const tx of transactions) {
    if ((tx.yearMonth || tx.date.slice(0, 7)) !== yearMonth) continue;
    if (incomeSet.has(tx.category)) {
      incomeMap.set(tx.category, (incomeMap.get(tx.category) ?? 0) + tx.income);
    } else if (!transferSet.has(tx.category) && !balanceSet.has(tx.category)) {
      expenseMap.set(tx.category, (expenseMap.get(tx.category) ?? 0) + tx.expense);
    }
  }

  const sorted = [...categories].sort((a, b) => a.order - b.order);

  const expenseRows: BudgetRow[] = sorted
    .filter((c) => c.kind === 'expense')
    .map((category) => {
      const budget = category.monthlyBudget;
      const actual = expenseMap.get(category.name) ?? 0;
      const diff = budget - actual;
      const ratio = budget > 0 ? Math.round((actual / budget) * 100) : actual > 0 ? 100 : 0;
      return { category, budget, actual, diff, ratio };
    });

  const incomeRows: BudgetRow[] = sorted
    .filter((c) => c.kind === 'income')
    .map((category) => {
      const budget = category.monthlyBudget;
      const actual = incomeMap.get(category.name) ?? 0;
      const diff = actual - budget;
      const ratio = budget > 0 ? Math.round((actual / budget) * 100) : actual > 0 ? 100 : 0;
      return { category, budget, actual, diff, ratio };
    });

  const totalExpenseBudget = expenseRows.reduce((s, r) => s + r.budget, 0);
  const totalExpenseActual = expenseRows.reduce((s, r) => s + r.actual, 0);
  const totalIncomeBudget = incomeRows.reduce((s, r) => s + r.budget, 0);
  const totalIncomeActual = incomeRows.reduce((s, r) => s + r.actual, 0);

  return {
    expenseRows,
    incomeRows,
    totalExpenseBudget,
    totalExpenseActual,
    totalIncomeBudget,
    totalIncomeActual,
  };
}

export type SummaryPeriodMode = 'month' | 'year' | 'all';
export type SummaryKindFilter = 'expense' | 'income';

export function computeCategorySummary(
  mode: SummaryPeriodMode,
  periodValue: string, // 'YYYY-MM' | 'YYYY' | ''
  kindFilter: SummaryKindFilter,
  categories: Category[],
  transactions: Transaction[],
): {
  rows: CategorySummaryRow[];
  grandTotal: number;
  totalCount: number;
  monthCount: number;
} {
  const { incomeSet, transferSet, balanceSet } = buildKindSets(categories);
  const catByName = new Map<string, Category>();
  for (const c of categories) {
    catByName.set(c.name, c);
  }

  const matchedMonths = new Set<string>();
  const agg = new Map<string, { total: number; count: number; kind: CategoryKind }>();

  for (const tx of transactions) {
    const ym = tx.yearMonth || tx.date.slice(0, 7);
    if (!ym) continue;
    if (mode === 'month' && ym !== periodValue) continue;
    if (mode === 'year' && !ym.startsWith(`${periodValue}-`)) continue;

    matchedMonths.add(ym);

    const catName = tx.category || '未分類';
    const isIncome = incomeSet.has(catName);
    const isTransfer = transferSet.has(catName);
    const isBalance = balanceSet.has(catName);

    if (kindFilter === 'income') {
      if (!isIncome) continue;
      const cur = agg.get(catName) ?? { total: 0, count: 0, kind: 'income' };
      cur.total += tx.income;
      cur.count += 1;
      agg.set(catName, cur);
    } else {
      if (isIncome || isTransfer || isBalance) continue;
      if (tx.expense === 0 && tx.income === 0) continue;
      const cur = agg.get(catName) ?? { total: 0, count: 0, kind: 'expense' };
      cur.total += tx.expense;
      cur.count += 1;
      agg.set(catName, cur);
    }
  }

  for (const c of categories) {
    if (c.kind !== kindFilter) continue;
    if (!agg.has(c.name)) {
      agg.set(c.name, { total: 0, count: 0, kind: c.kind });
    }
  }

  const monthCount = mode === 'month' ? 1 : Math.max(1, matchedMonths.size);
  let grandTotal = 0;
  let totalCount = 0;
  for (const v of agg.values()) {
    grandTotal += v.total;
    totalCount += v.count;
  }

  const rows: CategorySummaryRow[] = [...agg.entries()].map(([categoryName, st]) => {
    const master = catByName.get(categoryName);
    const periodBudget = (master?.monthlyBudget ?? 0) * monthCount;
    const budgetDiff =
      kindFilter === 'expense' ? periodBudget - st.total : st.total - periodBudget;
    return {
      categoryName,
      kind: st.kind,
      total: st.total,
      count: st.count,
      averagePerTx: st.count > 0 ? Math.round(st.total / st.count) : 0,
      monthlyAverage: Math.round(st.total / monthCount),
      sharePercent: grandTotal > 0 ? Math.round((st.total / grandTotal) * 1000) / 10 : 0,
      periodBudget,
      budgetDiff,
    };
  });

  return { rows, grandTotal, totalCount, monthCount };
}

export function computeVendorSummary(
  mode: SummaryPeriodMode,
  periodValue: string, // 'YYYY-MM' | 'YYYY' | ''
  kindFilter: SummaryKindFilter,
  transactions: Transaction[],
  categories?: Category[],
): {
  rows: VendorSummaryRow[];
  grandTotal: number;
  totalCount: number;
  monthCount: number;
} {
  const { incomeSet, transferSet, balanceSet } = buildKindSets(categories);
  const matchedMonths = new Set<string>();
  const agg = new Map<
    string,
    { total: number; count: number; catCounts: Map<string, number> }
  >();

  for (const tx of transactions) {
    const ym = tx.yearMonth || tx.date.slice(0, 7);
    if (!ym) continue;
    if (mode === 'month' && ym !== periodValue) continue;
    if (mode === 'year' && !ym.startsWith(`${periodValue}-`)) continue;

    matchedMonths.add(ym);

    const catName = tx.category || '未分類';
    const isIncome = incomeSet.has(catName);
    const isTransfer = transferSet.has(catName);
    const isBalance = balanceSet.has(catName);

    let amount = 0;
    if (kindFilter === 'income') {
      if (!isIncome) continue;
      amount = tx.income;
    } else {
      if (isIncome || isTransfer || isBalance) continue;
      if (tx.expense === 0 && tx.income === 0) continue;
      amount = tx.expense;
    }

    const vendorName = tx.vendor || '（利用機関なし）';
    let cur = agg.get(vendorName);
    if (!cur) {
      cur = { total: 0, count: 0, catCounts: new Map() };
      agg.set(vendorName, cur);
    }
    cur.total += amount;
    cur.count += 1;
    cur.catCounts.set(catName, (cur.catCounts.get(catName) ?? 0) + 1);
  }

  const monthCount = mode === 'month' ? 1 : Math.max(1, matchedMonths.size);
  let grandTotal = 0;
  let totalCount = 0;
  for (const v of agg.values()) {
    grandTotal += v.total;
    totalCount += v.count;
  }

  const rows: VendorSummaryRow[] = [...agg.entries()].map(([vendorName, st]) => {
    let primaryCategory = '';
    let maxCatCount = -1;
    for (const [c, n] of st.catCounts.entries()) {
      if (n > maxCatCount) {
        maxCatCount = n;
        primaryCategory = c;
      }
    }
    return {
      vendorName,
      primaryCategory,
      total: st.total,
      count: st.count,
      averagePerTx: st.count > 0 ? Math.round(st.total / st.count) : 0,
      monthlyAverage: Math.round(st.total / monthCount),
      sharePercent: grandTotal > 0 ? Math.round((st.total / grandTotal) * 1000) / 10 : 0,
    };
  });

  return { rows, grandTotal, totalCount, monthCount };
}

export function formatYen(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}¥${Math.abs(Math.round(amount)).toLocaleString('ja-JP')}`;
}

export function formatSignedYen(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded > 0) return `+¥${rounded.toLocaleString('ja-JP')}`;
  if (rounded < 0) return `-¥${Math.abs(rounded).toLocaleString('ja-JP')}`;
  return '¥0';
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export function formatDateJP(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}(${WEEKDAYS[dt.getDay()]})`;
}

export function formatYearMonthJP(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-');
  return `${y}年${Number(m)}月`;
}

export function shiftYearMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
