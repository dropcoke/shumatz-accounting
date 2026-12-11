import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';
import type {
  AccessConfig,
  Account,
  Category,
  SeedData,
  Transaction,
  TransferInput,
  Vendor,
} from '../types';

const IDB_NAME = 'accounting_template_local_v1';
const IDB_STORE = 'state';
const IDB_KEY = 'snapshot_v1';

export interface AppDataSnapshot {
  accounts: Account[];
  categories: Category[];
  vendors: Vendor[];
  transactions: Transaction[];
  accessConfig: AccessConfig;
  dismissedMergePairs: string[];
  needsBootstrap?: boolean;
}

/**
 * 任意で一括登録できる汎用的な基本科目プリセット（初期状態では自動投入せず、必要時のみ利用）
 */
export const PRESET_CATEGORIES: Omit<Category, 'id' | 'order'>[] = [
  { name: '食費', kind: 'expense', monthlyBudget: 0 },
  { name: '日用品', kind: 'expense', monthlyBudget: 0 },
  { name: '光熱費', kind: 'expense', monthlyBudget: 0 },
  { name: '通信費', kind: 'expense', monthlyBudget: 0 },
  { name: '住居・管理費', kind: 'expense', monthlyBudget: 0 },
  { name: '交通費', kind: 'expense', monthlyBudget: 0 },
  { name: '交際費', kind: 'expense', monthlyBudget: 0 },
  { name: '医療費', kind: 'expense', monthlyBudget: 0 },
  { name: '税金・保険', kind: 'expense', monthlyBudget: 0 },
  { name: '趣味・エンタメ', kind: 'expense', monthlyBudget: 0 },
  { name: '雑費', kind: 'expense', monthlyBudget: 0 },
  { name: '給与', kind: 'income', monthlyBudget: 0 },
  { name: '売上', kind: 'income', monthlyBudget: 0 },
  { name: 'その他収入', kind: 'income', monthlyBudget: 0 },
  { name: '移動', kind: 'transfer', monthlyBudget: 0 },
  { name: 'チャージ', kind: 'transfer', monthlyBudget: 0 },
  { name: 'クレジット支払', kind: 'transfer', monthlyBudget: 0 },
  { name: '残高', kind: 'balance', monthlyBudget: 0 },
];

export function createEmptySnapshot(): AppDataSnapshot {
  return {
    accounts: [],
    categories: [],
    vendors: [],
    transactions: [],
    accessConfig: {
      ownerEmails: [],
      allowedEmails: [],
      updatedAt: new Date().toISOString(),
    },
    dismissedMergePairs: [],
    needsBootstrap: false,
  };
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(IDB_STORE)) {
        database.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readIdbSnapshot(): Promise<AppDataSnapshot | null> {
  const database = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => resolve((req.result as AppDataSnapshot | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function writeIdbSnapshot(snapshot: AppDataSnapshot): Promise<void> {
  const database = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(snapshot, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAppData(): Promise<AppDataSnapshot> {
  if (isFirebaseConfigured && db) {
    const accessSnap = await getDoc(doc(db, 'config', 'access'));
    if (!accessSnap.exists()) {
      return {
        ...createEmptySnapshot(),
        needsBootstrap: true,
      };
    }

    const [accSnap, catSnap, vndSnap, txSnap, prefSnap] = await Promise.all([
      getDocs(collection(db, 'accounts')),
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'vendors')),
      getDocs(collection(db, 'transactions')),
      getDoc(doc(db, 'config', 'preferences')),
    ]);

    const accounts: Account[] = accSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Account, 'id'>),
    }));
    const categories: Category[] = catSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Category, 'id'>),
    }));
    const vendors: Vendor[] = vndSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Vendor, 'id'>),
    }));
    const transactions: Transaction[] = txSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Transaction, 'id'>),
    }));
    const accessConfig = accessSnap.data() as AccessConfig;
    const dismissedMergePairs: string[] = prefSnap.exists()
      ? ((prefSnap.data().dismissedMergePairs as string[] | undefined) ?? [])
      : [];

    return {
      accounts,
      categories,
      vendors,
      transactions,
      accessConfig,
      dismissedMergePairs,
      needsBootstrap: false,
    };
  }

  const cached = await readIdbSnapshot();
  if (cached) {
    return {
      ...cached,
      dismissedMergePairs: cached.dismissedMergePairs ?? [],
    };
  }

  const empty = createEmptySnapshot();
  await writeIdbSnapshot(empty);
  return empty;
}

export async function resetLocalData(): Promise<AppDataSnapshot> {
  const empty = createEmptySnapshot();
  await writeIdbSnapshot(empty);
  return empty;
}

export async function persistLocalSnapshot(snapshot: AppDataSnapshot): Promise<void> {
  if (!isFirebaseConfigured) {
    await writeIdbSnapshot(snapshot);
  }
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export async function bootstrapFirestoreData(
  seed: Pick<SeedData, 'accounts' | 'categories' | 'vendors' | 'transactions'>,
  ownerEmail: string,
  extraAllowedEmails: string[],
  onProgress?: (done: number, total: number, label: string) => void,
): Promise<AppDataSnapshot> {
  if (!db) throw new Error('Firebase が設定されていません。');

  const normalizedOwner = ownerEmail.trim().toLowerCase();
  const allowedEmails = [
    ...new Set([
      normalizedOwner,
      ...extraAllowedEmails.map((e) => e.trim().toLowerCase()).filter(Boolean),
    ]),
  ];

  const accessConfig: AccessConfig = {
    ownerEmails: [normalizedOwner],
    allowedEmails,
    updatedAt: new Date().toISOString(),
  };

  const total =
    1 +
    seed.accounts.length +
    seed.categories.length +
    (seed.vendors?.length ?? 0) +
    seed.transactions.length;
  let done = 0;

  onProgress?.(done, total, 'アクセス制御設定を作成中...');
  await setDoc(doc(db, 'config', 'access'), accessConfig);
  done += 1;

  const commitChunks = async <T extends { id: string }>(
    colName: string,
    items: T[],
    label: string,
  ) => {
    const BATCH_SIZE = 400;
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = writeBatch(db!);
      const chunk = items.slice(i, i + BATCH_SIZE);
      for (const item of chunk) {
        const { id, ...payload } = item;
        batch.set(doc(db!, colName, id), payload);
      }
      await batch.commit();
      done += chunk.length;
      onProgress?.(done, total, label);
    }
  };

  if (seed.accounts.length > 0) await commitChunks('accounts', seed.accounts, '口座マスタを作成中...');
  if (seed.categories.length > 0)
    await commitChunks('categories', seed.categories, '科目マスタを作成中...');
  if ((seed.vendors ?? []).length > 0)
    await commitChunks('vendors', seed.vendors ?? [], '利用機関マスタを作成中...');
  if (seed.transactions.length > 0)
    await commitChunks('transactions', seed.transactions, '取引データを移行中...');

  return {
    accounts: seed.accounts,
    categories: seed.categories,
    vendors: seed.vendors ?? [],
    transactions: seed.transactions,
    accessConfig,
    dismissedMergePairs: [],
    needsBootstrap: false,
  };
}

export async function applyPresetCategories(
  currentSnapshot: AppDataSnapshot,
): Promise<{ addedCount: number; nextSnapshot: AppDataSnapshot }> {
  const existingNames = new Set(currentSnapshot.categories.map((c) => c.name));
  let maxOrder = currentSnapshot.categories.reduce((m, c) => Math.max(m, c.order), 0);

  const toAdd: Category[] = [];
  for (const preset of PRESET_CATEGORIES) {
    if (existingNames.has(preset.name)) continue;
    maxOrder += 1;
    toAdd.push({
      id: generateId('cat'),
      ...preset,
      order: maxOrder,
    });
  }

  if (toAdd.length === 0) {
    return { addedCount: 0, nextSnapshot: currentSnapshot };
  }

  if (isFirebaseConfigured && db) {
    const batch = writeBatch(db);
    for (const cat of toAdd) {
      const { id, ...payload } = cat;
      batch.set(doc(db, 'categories', id), payload);
    }
    await batch.commit();
  }

  const nextSnapshot: AppDataSnapshot = {
    ...currentSnapshot,
    categories: [...currentSnapshot.categories, ...toAdd],
  };
  await persistLocalSnapshot(nextSnapshot);
  return { addedCount: toAdd.length, nextSnapshot };
}

export function resolveCanonicalVendorName(rawName: string, vendors: Vendor[]): string {
  const trimmed = rawName.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  for (const v of vendors) {
    if (v.name.toLowerCase() === lower) return v.name;
    if (v.aliases.some((a) => a.toLowerCase() === lower)) return v.name;
  }
  return trimmed;
}

export async function saveTransaction(
  txInput: Omit<Transaction, 'id'> & { id?: string },
  currentSnapshot: AppDataSnapshot,
  userEmail?: string,
): Promise<{ saved: Transaction; nextSnapshot: AppDataSnapshot }> {
  const id = txInput.id ?? generateId('tx');
  const resolvedVendor = resolveCanonicalVendorName(txInput.vendor, currentSnapshot.vendors);

  const saved: Transaction = {
    id,
    date: txInput.date,
    yearMonth: txInput.date.slice(0, 7),
    vendor: resolvedVendor,
    category: txInput.category.trim(),
    detail: txInput.detail.trim(),
    income: Math.round(txInput.income || 0),
    expense: Math.round(txInput.expense || 0),
    account: txInput.account.trim(),
    ...(txInput.transferGroupId ? { transferGroupId: txInput.transferGroupId } : {}),
    ...(txInput.sourceRow !== undefined ? { sourceRow: txInput.sourceRow } : {}),
    ...(userEmail ? { createdBy: userEmail } : txInput.createdBy ? { createdBy: txInput.createdBy } : {}),
    updatedAt: new Date().toISOString(),
  };

  let vendors = currentSnapshot.vendors;
  let createdVendor: Vendor | null = null;
  if (resolvedVendor && !vendors.some((v) => v.name === resolvedVendor)) {
    const maxOrder = vendors.reduce((m, v) => Math.max(m, v.order), 0);
    createdVendor = {
      id: generateId('vnd'),
      name: resolvedVendor,
      aliases: [],
      defaultCategory: saved.category,
      defaultAccount: saved.account,
      order: maxOrder + 1,
    };
    vendors = [...vendors, createdVendor];
  }

  if (isFirebaseConfigured && db) {
    const { id: docId, ...payload } = saved;
    await setDoc(doc(db, 'transactions', docId), payload);
    if (createdVendor) {
      const { id: vId, ...vPayload } = createdVendor;
      await setDoc(doc(db, 'vendors', vId), vPayload);
    }
  }

  const exists = currentSnapshot.transactions.some((t) => t.id === id);
  const transactions = exists
    ? currentSnapshot.transactions.map((t) => (t.id === id ? saved : t))
    : [...currentSnapshot.transactions, saved];

  const nextSnapshot: AppDataSnapshot = { ...currentSnapshot, vendors, transactions };
  await persistLocalSnapshot(nextSnapshot);
  return { saved, nextSnapshot };
}

export async function saveTransfer(
  input: TransferInput,
  currentSnapshot: AppDataSnapshot,
  userEmail?: string,
): Promise<{ created: [Transaction, Transaction]; nextSnapshot: AppDataSnapshot }> {
  const groupId = generateId('trf');
  const now = new Date().toISOString();
  const amount = Math.abs(Math.round(input.amount));
  const yearMonth = input.date.slice(0, 7);
  const rawVendor = input.vendor.trim() || `${input.fromAccount} → ${input.toAccount}`;
  const vendor = resolveCanonicalVendorName(rawVendor, currentSnapshot.vendors);
  const detail = input.detail.trim();

  const outTx: Transaction = {
    id: generateId('tx'),
    date: input.date,
    yearMonth,
    vendor,
    category: input.category,
    detail: detail ? `${detail}（出金 → ${input.toAccount}）` : `→ ${input.toAccount}`,
    income: 0,
    expense: amount,
    account: input.fromAccount,
    transferGroupId: groupId,
    ...(userEmail ? { createdBy: userEmail } : {}),
    updatedAt: now,
  };

  const inTx: Transaction = {
    id: generateId('tx'),
    date: input.date,
    yearMonth,
    vendor,
    category: input.category,
    detail: detail ? `${detail}（入金 ← ${input.fromAccount}）` : `← ${input.fromAccount}`,
    income: amount,
    expense: 0,
    account: input.toAccount,
    transferGroupId: groupId,
    ...(userEmail ? { createdBy: userEmail } : {}),
    updatedAt: now,
  };

  if (isFirebaseConfigured && db) {
    const batch = writeBatch(db);
    const { id: outId, ...outPayload } = outTx;
    const { id: inId, ...inPayload } = inTx;
    batch.set(doc(db, 'transactions', outId), outPayload);
    batch.set(doc(db, 'transactions', inId), inPayload);
    await batch.commit();
  }

  const nextSnapshot: AppDataSnapshot = {
    ...currentSnapshot,
    transactions: [...currentSnapshot.transactions, outTx, inTx],
  };
  await persistLocalSnapshot(nextSnapshot);
  return { created: [outTx, inTx], nextSnapshot };
}

export async function deleteTransactions(
  txIds: string[],
  currentSnapshot: AppDataSnapshot,
): Promise<AppDataSnapshot> {
  const idSet = new Set(txIds);
  if (isFirebaseConfigured && db) {
    if (txIds.length === 1) {
      await deleteDoc(doc(db, 'transactions', txIds[0]));
    } else {
      const batch = writeBatch(db);
      for (const id of txIds) {
        batch.delete(doc(db, 'transactions', id));
      }
      await batch.commit();
    }
  }

  const nextSnapshot: AppDataSnapshot = {
    ...currentSnapshot,
    transactions: currentSnapshot.transactions.filter((t) => !idSet.has(t.id)),
  };
  await persistLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export async function updateCategoryBudget(
  categoryId: string,
  monthlyBudget: number,
  currentSnapshot: AppDataSnapshot,
): Promise<AppDataSnapshot> {
  const rounded = Math.max(0, Math.round(monthlyBudget));
  const target = currentSnapshot.categories.find((c) => c.id === categoryId);
  if (!target) return currentSnapshot;

  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'categories', categoryId), { monthlyBudget: rounded });
  }

  const categories = currentSnapshot.categories.map((c) =>
    c.id === categoryId ? { ...c, monthlyBudget: rounded } : c,
  );
  const nextSnapshot: AppDataSnapshot = { ...currentSnapshot, categories };
  await persistLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export async function addAccount(
  name: string,
  type: Account['type'],
  currentSnapshot: AppDataSnapshot,
): Promise<AppDataSnapshot> {
  const trimmed = name.trim();
  if (!trimmed) return currentSnapshot;
  const maxOrder = currentSnapshot.accounts.reduce((m, a) => Math.max(m, a.order), 0);
  const acc: Account = {
    id: generateId('acc'),
    name: trimmed,
    type,
    order: maxOrder + 1,
    active: true,
  };
  if (isFirebaseConfigured && db) {
    const { id, ...payload } = acc;
    await setDoc(doc(db, 'accounts', id), payload);
  }
  const nextSnapshot: AppDataSnapshot = {
    ...currentSnapshot,
    accounts: [...currentSnapshot.accounts, acc],
  };
  await persistLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export async function addCategory(
  name: string,
  kind: Category['kind'],
  monthlyBudget: number,
  currentSnapshot: AppDataSnapshot,
): Promise<AppDataSnapshot> {
  const trimmed = name.trim();
  if (!trimmed) return currentSnapshot;
  const maxOrder = currentSnapshot.categories.reduce((m, c) => Math.max(m, c.order), 0);
  const cat: Category = {
    id: generateId('cat'),
    name: trimmed,
    kind,
    monthlyBudget: Math.max(0, Math.round(monthlyBudget)),
    order: maxOrder + 1,
  };
  if (isFirebaseConfigured && db) {
    const { id, ...payload } = cat;
    await setDoc(doc(db, 'categories', id), payload);
  }
  const nextSnapshot: AppDataSnapshot = {
    ...currentSnapshot,
    categories: [...currentSnapshot.categories, cat],
  };
  await persistLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export async function saveVendor(
  vendorInput: Omit<Vendor, 'id' | 'order'> & { id?: string; order?: number },
  currentSnapshot: AppDataSnapshot,
): Promise<AppDataSnapshot> {
  const name = vendorInput.name.trim();
  if (!name) return currentSnapshot;

  const aliases = [
    ...new Set(vendorInput.aliases.map((a) => a.trim()).filter((a) => a && a !== name)),
  ].slice(0, 50);
  const existing = vendorInput.id
    ? currentSnapshot.vendors.find((v) => v.id === vendorInput.id)
    : undefined;

  const maxOrder = currentSnapshot.vendors.reduce((m, v) => Math.max(m, v.order), 0);
  const saved: Vendor = {
    id: existing?.id ?? generateId('vnd'),
    name,
    aliases,
    defaultCategory: vendorInput.defaultCategory.trim(),
    defaultAccount: vendorInput.defaultAccount.trim(),
    order: existing?.order ?? vendorInput.order ?? maxOrder + 1,
  };

  const renamedFrom = existing && existing.name !== name ? existing.name : null;
  let transactions = currentSnapshot.transactions;
  const affectedTxs: Transaction[] = [];
  if (renamedFrom) {
    const now = new Date().toISOString();
    transactions = currentSnapshot.transactions.map((tx) => {
      if (tx.vendor !== renamedFrom) return tx;
      const updated = { ...tx, vendor: name, updatedAt: now };
      affectedTxs.push(updated);
      return updated;
    });
  }

  if (isFirebaseConfigured && db) {
    const { id: vId, ...vPayload } = saved;
    await setDoc(doc(db, 'vendors', vId), vPayload);
    const BATCH_SIZE = 400;
    for (let i = 0; i < affectedTxs.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      for (const tx of affectedTxs.slice(i, i + BATCH_SIZE)) {
        const { id: txId, ...txPayload } = tx;
        batch.set(doc(db, 'transactions', txId), txPayload);
      }
      await batch.commit();
    }
  }

  const vendors = existing
    ? currentSnapshot.vendors.map((v) => (v.id === saved.id ? saved : v))
    : [...currentSnapshot.vendors, saved];

  const nextSnapshot: AppDataSnapshot = { ...currentSnapshot, vendors, transactions };
  await persistLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export async function mergeVendors(
  sourceVendorId: string,
  targetVendorId: string,
  currentSnapshot: AppDataSnapshot,
): Promise<{ updatedTxCount: number; nextSnapshot: AppDataSnapshot }> {
  if (sourceVendorId === targetVendorId) {
    return { updatedTxCount: 0, nextSnapshot: currentSnapshot };
  }
  const source = currentSnapshot.vendors.find((v) => v.id === sourceVendorId);
  const target = currentSnapshot.vendors.find((v) => v.id === targetVendorId);
  if (!source || !target) {
    return { updatedTxCount: 0, nextSnapshot: currentSnapshot };
  }

  const mergedAliases = [
    ...new Set([...target.aliases, source.name, ...source.aliases].filter((a) => a && a !== target.name)),
  ].slice(0, 50);

  const updatedTarget: Vendor = {
    ...target,
    aliases: mergedAliases,
    defaultCategory: target.defaultCategory || source.defaultCategory,
    defaultAccount: target.defaultAccount || source.defaultAccount,
  };

  const now = new Date().toISOString();
  const affectedTxs: Transaction[] = [];
  const transactions = currentSnapshot.transactions.map((tx) => {
    if (tx.vendor !== source.name) return tx;
    const updated = { ...tx, vendor: target.name, updatedAt: now };
    affectedTxs.push(updated);
    return updated;
  });

  if (isFirebaseConfigured && db) {
    const { id: targetId, ...targetPayload } = updatedTarget;
    await setDoc(doc(db, 'vendors', targetId), targetPayload);
    await deleteDoc(doc(db, 'vendors', source.id));

    const BATCH_SIZE = 400;
    for (let i = 0; i < affectedTxs.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      for (const tx of affectedTxs.slice(i, i + BATCH_SIZE)) {
        const { id: txId, ...txPayload } = tx;
        batch.set(doc(db, 'transactions', txId), txPayload);
      }
      await batch.commit();
    }
  }

  const vendors = currentSnapshot.vendors
    .filter((v) => v.id !== source.id)
    .map((v) => (v.id === updatedTarget.id ? updatedTarget : v));

  const nextSnapshot: AppDataSnapshot = { ...currentSnapshot, vendors, transactions };
  await persistLocalSnapshot(nextSnapshot);
  return { updatedTxCount: affectedTxs.length, nextSnapshot };
}

export async function updateDismissedMergePairs(
  pairs: string[],
  currentSnapshot: AppDataSnapshot,
): Promise<AppDataSnapshot> {
  const unique = [...new Set(pairs.filter(Boolean))].slice(0, 500);
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'config', 'preferences'), {
      dismissedMergePairs: unique,
      updatedAt: new Date().toISOString(),
    });
  }
  const nextSnapshot: AppDataSnapshot = {
    ...currentSnapshot,
    dismissedMergePairs: unique,
  };
  await persistLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}

export async function updateAccessConfig(
  allowedEmails: string[],
  currentSnapshot: AppDataSnapshot,
): Promise<AppDataSnapshot> {
  const normalized = [...new Set(allowedEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const nextConfig: AccessConfig = {
    ...currentSnapshot.accessConfig,
    allowedEmails: normalized,
    updatedAt: new Date().toISOString(),
  };
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, 'config', 'access'), {
      allowedEmails: nextConfig.allowedEmails,
      ownerEmails: nextConfig.ownerEmails,
      updatedAt: nextConfig.updatedAt,
    });
  }
  const nextSnapshot: AppDataSnapshot = { ...currentSnapshot, accessConfig: nextConfig };
  await persistLocalSnapshot(nextSnapshot);
  return nextSnapshot;
}
