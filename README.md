# 収支管理アプリ（横展開用スターターテンプレート）

初期データなし（取引0件・口座0件・利用機関0件）から始められる、Firebase 対応の会計管理 Web アプリテンプレートです。
家族や別事業・別チーム向けにコピーしてそのまま横展開できます。

## 主な機能

- **口座サマリ & ダッシュボード**: 現金・銀行・クレジットカード・電子マネー別の残高管理（初回セットアップガイド付き）
- **取引登録・一覧**: 年月・口座・科目・フリーワード・金額範囲（下限〜上限）の絞り込み、フィルタ結果の合計金額表示、利用機関マスタからの科目・口座自動補完
- **一括振替登録**: `移動` / `チャージ` / `クレジット支払` を1回の入力で出金・入金の2明細として同時登録
- **予実管理**: 任意月の科目別 予算 vs 実績・構成比ドーナツグラフ・予算額インライン編集
- **月次サマリ**: 開始月からリセットなしの通算累計損益と月別収支推移グラフ
- **科目サマリ**: 月単位・年単位・全期間の科目別集計、見出しクリック昇順/降順ソート、上位ランキング棒グラフ、CSV 出力
- **利用機関サマリ & マスタ・名寄せ**: 月単位・年単位・全期間の利用機関別集計（見出しクリックソート・絞り込み合計・CSV 出力）と、類似表記の自動提案・統合・キャンセル除外・別名正規化
- **CSV / JSON 出力**: UTF-8 BOM 付き CSV（取引明細・月次サマリ・予実・口座・利用機関）および全データ JSON バックアップ
- **共有アクセス制御**: Google ログイン＋許可メールアドレスリスト（Firestore Security Rules で強制）

---

## ローカル起動（初期データなし・ローカルモード）

```bash
npm install
npm run dev
```

`http://localhost:5174` を開くと、空の状態からブラウザ内 IndexedDB でそのまま動作確認できます。

---

## 新しい Firebase プロジェクトへの横展開・デプロイ手順

1. **Firebase プロジェクトを作成・選択**
   ```bash
   npx -y firebase-tools@latest projects:create <YOUR_PROJECT_ID> --display-name "<APP_NAME>"
   npx -y firebase-tools@latest use <YOUR_PROJECT_ID>
   ```

2. **設定ファイル内のプレースホルダーを書き換え**
   - `firestore.rules`: `bootstrapOwnerEmail()` 内の `replace-with-owner-email@example.com` を初回オーナーの Google メールアドレス（小文字）へ変更
   - `firebase.json`: `YOUR_SUPPORT_EMAIL@example.com` と `YOUR_PROJECT_ID` を変更

3. **Web アプリを登録し `.env.local` を作成**
   ```bash
   npx -y firebase-tools@latest apps:create WEB "<APP_NAME> Web" --project <YOUR_PROJECT_ID>
   npx -y firebase-tools@latest apps:sdkconfig WEB <APP_ID> --project <YOUR_PROJECT_ID>
   ```
   取得した値を `.env.example` を参考に `.env.local` へ記入します。

4. **Firestore・Auth・Hosting をデプロイ**
   ```bash
   npx -y firebase-tools@latest deploy --only firestore,auth --project <YOUR_PROJECT_ID>
   npm run build
   npx -y firebase-tools@latest deploy --only hosting --project <YOUR_PROJECT_ID>
   ```

5. **初回セットアップ**
   - 公開 URL（`https://<YOUR_PROJECT_ID>.web.app`）を開き、オーナーの Google アカウントでログイン
   - 「空の状態から新規スタート（基本科目プリセットあり/なし選択可）」または「JSON バックアップから復元」を選んで開始
   - 共有メンバーはログイン後、アプリ内の「出力・設定」からいつでも追加・削除できます
