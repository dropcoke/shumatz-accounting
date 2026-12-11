import { useState, type ChangeEvent } from 'react';
import { CheckCircle2, CloudUpload, FileJson, LogOut, Sparkles } from 'lucide-react';
import type { Category, SeedData } from '../types';
import {
  bootstrapFirestoreData,
  PRESET_CATEGORIES,
  type AppDataSnapshot,
} from '../lib/store';

interface Props {
  userEmail: string;
  onComplete: (snapshot: AppDataSnapshot) => void;
  onSignOut: () => void;
}

export function BootstrapScreen({ userEmail, onComplete, onSignOut }: Props) {
  const [mode, setMode] = useState<'empty' | 'import'>('empty');
  const [includePresetCategories, setIncludePresetCategories] = useState(true);
  const [seed, setSeed] = useState<SeedData | null>(null);
  const [seedFileName, setSeedFileName] = useState('');
  const [extraEmails, setExtraEmails] = useState('');
  const [migrating, setMigrating] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, label: '' });
  const [error, setError] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SeedData;
      if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
        throw new Error('有効なバックアップ JSON 形式ではありません。');
      }
      setSeed(parsed);
      setSeedFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ファイルの読み込みに失敗しました。');
    }
  };

  const handleStart = async () => {
    setError('');
    setMigrating(true);
    try {
      const extras = extraEmails
        .split(/[,、\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      let payload: Pick<SeedData, 'accounts' | 'categories' | 'vendors' | 'transactions'>;
      if (mode === 'import') {
        if (!seed) return;
        payload = {
          accounts: seed.accounts,
          categories: seed.categories,
          vendors: seed.vendors ?? [],
          transactions: seed.transactions,
        };
      } else {
        const categories: Category[] = includePresetCategories
          ? PRESET_CATEGORIES.map((p, idx) => ({
              id: `cat-${idx + 1}`,
              ...p,
              order: idx + 1,
            }))
          : [];
        payload = {
          accounts: [],
          categories,
          vendors: [],
          transactions: [],
        };
      }

      const snapshot = await bootstrapFirestoreData(payload, userEmail, extras, (done, total, label) => {
        setProgress({ done, total, label });
      });
      onComplete(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : '初期セットアップに失敗しました。');
      setMigrating(false);
    }
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">初回セットアップ</h1>
              <p className="text-xs text-slate-500">オーナーアカウント: {userEmail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            ログアウト
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('empty')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'empty' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            空の状態から新規スタート
          </button>
          <button
            type="button"
            onClick={() => setMode('import')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'import' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            JSON バックアップから復元
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {mode === 'empty' ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">
                取引・口座・利用機関がすべて0件のクリーンな状態で開始します。
              </p>
              <label className="mt-3 flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  checked={includePresetCategories}
                  onChange={(e) => setIncludePresetCategories(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  一般的な基本科目（食費・日用品・光熱費・通信費・交通費・給与・売上・移動・チャージ・クレジット支払・残高など18種）を最初から登録しておく
                </span>
              </label>
            </div>
          ) : (
            <div>
              {seed ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs">
                  <div className="flex items-center gap-2 text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <div className="font-bold">選択済み: {seedFileName}</div>
                      <div className="mt-0.5 text-emerald-700">
                        口座 {seed.accounts.length}件 / 科目 {seed.categories.length}件 / 利用機関{' '}
                        {(seed.vendors ?? []).length}件 / 取引 {seed.transactions.length.toLocaleString()}件
                      </div>
                    </div>
                  </div>
                  <label className="shrink-0 cursor-pointer rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-700">
                    変更
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                  <FileJson className="h-8 w-8 text-slate-400" />
                  <span className="mt-2 text-sm font-semibold text-slate-700">
                    バックアップ JSON ファイルを選択
                  </span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              共有メンバーの Google メールアドレス（任意・後から設定画面で変更可能）
            </label>
            <input
              type="text"
              placeholder="例: member1@gmail.com, member2@gmail.com"
              value={extraEmails}
              onChange={(e) => setExtraEmails(e.target.value)}
              disabled={migrating}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {migrating && (
            <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-indigo-900">
                <span>{progress.label}</span>
                <span className="tabular-nums">
                  {progress.done.toLocaleString()} / {progress.total.toLocaleString()} ({pct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={(mode === 'import' && !seed) || migrating}
            onClick={() => void handleStart()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-40"
          >
            <CloudUpload className="h-4 w-4" />
            {migrating ? 'セットアップ中...' : 'この内容でセットアップを完了する'}
          </button>
        </div>
      </div>
    </div>
  );
}
