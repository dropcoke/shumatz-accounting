export type AccountType = 'cash' | 'bank' | 'credit' | 'emoney' | 'other';
export type CategoryKind = 'expense' | 'income' | 'transfer' | 'balance';
export type TransferCategory = '移動' | 'チャージ' | 'クレジット支払';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  order: number;
  active: boolean;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  monthlyBudget: number;
  order: number;
}

export interface Vendor {
  id: string;
  name: string;
  aliases: string[];
  defaultCategory: string;
  defaultAccount: string;
  order: number;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  yearMonth: string; // YYYY-MM
  vendor: string;
  category: string;
  detail: string;
  income: number;
  expense: number;
  account: string;
  transferGroupId?: string;
  sourceRow?: number;
  createdBy?: string;
  updatedAt?: string;
}

export interface AccessConfig {
  ownerEmails: string[];
  allowedEmails: string[];
  updatedAt?: string;
}

export interface SeedData {
  exportedAt: string;
  sourceSpreadsheetId: string;
  accounts: Account[];
  categories: Category[];
  vendors: Vendor[];
  transactions: Transaction[];
}

export interface AccountBalanceRow {
  account: Account;
  balance: number;
  txCount: number;
}

export interface MonthlySummaryRow {
  yearMonth: string;
  realIncome: number;
  realExpense: number;
  netBalance: number;
  cumulativeProfit: number; // 開始時からの通算累計損益（リセットなし）
  txCount: number;
}

export interface BudgetRow {
  category: Category;
  budget: number;
  actual: number;
  diff: number; // 支出: 予算 - 実績（プラスが余裕）、収入: 実績 - 予算（プラスが上振れ）
  ratio: number; // 実績 / 予算 (%)
}

export interface CategorySummaryRow {
  categoryName: string;
  kind: CategoryKind;
  total: number;
  count: number;
  averagePerTx: number;
  monthlyAverage: number;
  sharePercent: number;
  periodBudget: number;
  budgetDiff: number;
}

export interface VendorSummaryRow {
  vendorName: string;
  primaryCategory: string;
  total: number;
  count: number;
  averagePerTx: number;
  monthlyAverage: number;
  sharePercent: number;
}

export interface TransferInput {
  date: string;
  category: TransferCategory;
  fromAccount: string;
  toAccount: string;
  amount: number;
  vendor: string;
  detail: string;
}
