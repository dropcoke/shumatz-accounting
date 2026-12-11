import type {
  AccountBalanceRow,
  BudgetRow,
  CategorySummaryRow,
  MonthlySummaryRow,
  Transaction,
  Vendor,
  VendorSummaryRow,
} from '../types';

function escapeCsvCell(value: string | number | undefined | null): string {
  const s = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsvString(headers: string[], rows: (string | number | undefined | null)[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM を付与することで Excel / Google スプレッドシートの直接取り込みで文字化けを防ぐ
  return '\uFEFF' + lines.join('\r\n');
}

function triggerDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * 元の「収支」スプレッドシート互換フォーマットで取引明細をエクスポート
 */
export function exportTransactionsCsv(transactions: Transaction[], suffix = 'all'): void {
  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  const headers = ['年月', '日付', '利用機関', '科目', '内訳', '収入', '支出', '口座'];
  const rows = sorted.map((tx) => [
    tx.yearMonth.replace('-', '/'),
    tx.date.replace(/-/g, '/'),
    tx.vendor,
    tx.category,
    tx.detail,
    tx.income !== 0 ? tx.income : '',
    tx.expense !== 0 ? tx.expense : '',
    tx.account,
  ]);
  triggerDownload(toCsvString(headers, rows), `収支明細_${suffix}.csv`);
}

export function exportMonthlySummaryCsv(rows: MonthlySummaryRow[]): void {
  const headers = ['年月', '収入（実収入）', '支出（実質支出）', '月次収支', '累計損益（開始時〜）', '件数'];
  const data = rows.map((r) => [
    r.yearMonth.replace('-', '/'),
    r.realIncome,
    r.realExpense,
    r.netBalance,
    r.cumulativeProfit,
    r.txCount,
  ]);
  triggerDownload(toCsvString(headers, data), '月次サマリ.csv');
}

export function exportBudgetCsv(
  yearMonth: string,
  expenseRows: BudgetRow[],
  incomeRows: BudgetRow[],
): void {
  const headers = ['区分', '科目', '予算', '実績', '差額', '達成率(%)'];
  const data = [
    ...expenseRows.map((r) => ['支出', r.category.name, r.budget, r.actual, r.diff, r.ratio]),
    ...incomeRows.map((r) => ['収入', r.category.name, r.budget, r.actual, r.diff, r.ratio]),
  ];
  triggerDownload(toCsvString(headers, data), `予実_${yearMonth}.csv`);
}

export function exportAccountSummaryCsv(rows: AccountBalanceRow[], total: number): void {
  const headers = ['口座', '種別', '現在残高', '取引件数'];
  const data: (string | number)[][] = rows.map((r) => [
    r.account.name,
    r.account.type,
    r.balance,
    r.txCount,
  ]);
  data.push(['合計', '', total, rows.reduce((s, r) => s + r.txCount, 0)]);
  triggerDownload(toCsvString(headers, data), '口座サマリ.csv');
}

export function exportVendorsCsv(
  vendors: Vendor[],
  statsByName: Map<string, { count: number; totalIncome: number; totalExpense: number }>,
): void {
  const headers = ['利用機関名', '名寄せ別名', 'デフォルト科目', 'デフォルト口座', '取引件数', '収入合計', '支出合計'];
  const data = vendors.map((v) => {
    const st = statsByName.get(v.name) ?? { count: 0, totalIncome: 0, totalExpense: 0 };
    return [
      v.name,
      v.aliases.join(' / '),
      v.defaultCategory,
      v.defaultAccount,
      st.count,
      st.totalIncome,
      st.totalExpense,
    ];
  });
  triggerDownload(toCsvString(headers, data), '利用機関マスタ.csv');
}

export function exportCategorySummaryCsv(
  periodLabel: string,
  kindLabel: string,
  rows: CategorySummaryRow[],
): void {
  const headers = [
    '科目',
    '合計金額',
    '構成比(%)',
    '月平均',
    '件数',
    '1件平均',
    '期間予算',
    '予算差',
  ];
  const data = rows.map((r) => [
    r.categoryName,
    r.total,
    r.sharePercent,
    r.monthlyAverage,
    r.count,
    r.averagePerTx,
    r.periodBudget,
    r.budgetDiff,
  ]);
  triggerDownload(toCsvString(headers, data), `科目サマリ_${kindLabel}_${periodLabel}.csv`);
}

export function exportVendorSummaryCsv(
  periodLabel: string,
  kindLabel: string,
  rows: VendorSummaryRow[],
): void {
  const headers = ['利用機関', '主な科目', '合計金額', '構成比(%)', '月平均', '件数', '1件平均'];
  const data = rows.map((r) => [
    r.vendorName,
    r.primaryCategory,
    r.total,
    r.sharePercent,
    r.monthlyAverage,
    r.count,
    r.averagePerTx,
  ]);
  triggerDownload(toCsvString(headers, data), `利用機関サマリ_${kindLabel}_${periodLabel}.csv`);
}
