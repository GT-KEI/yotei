# CLAUDE.md

## 応答ルール
- 返答は必ず日本語で、簡潔に行うこと。

## プロジェクト概要
- Webスケジュール管理アプリ（現場の手配管理＋予定管理）。
- 仕様は `Webスケジュール管理 要領書.docx`、元データ・様式は `スケジュール管理.xlsx` を参照すること。
- 画面・デプロイ手順は `README.md` を参照。

## 構成
- Next.js 16（App Router）+ TypeScript。**Next.js 16 は従来と API が異なる**ため、書く前に `node_modules/next/dist/docs/` を確認する（例：middleware → `proxy.ts`、`params`/`searchParams` は Promise）。
- DB：Postgres（`postgres` v4 パッケージ）。スキーマは `db/schema.sql`、初期化は `npm run db:setup`。
  - date 型は `'YYYY-MM-DD'` 文字列で扱う（`lib/dates.ts`）。
  - トランザクションは `sql.begin`。tx を受ける関数の型は `Db`（`lib/db.ts`）。
- 認証：ID/パスワード（bcryptjs）＋ JWT Cookie（jose）。権限は admin / user / viewer（`lib/auth.ts`）。請求関連も admin・user が入力できる。
- 更新処理は Server Actions（`app/actions/*`）。必ず中で権限チェックし、`audit()` で履歴を残す。
- 現場の施工日と「施工」予定は双方向に連動する（`lib/sites.ts` の `syncSiteEvent`、`app/actions/events.ts` の `syncSiteFromEvent`）。

## デプロイ要件
- Vercel にデプロイできる構成を保つこと。
  - `npm run build` が通る状態を保つ。
  - サーバー処理は Server Actions / Route Handlers で実装し、常駐プロセスやローカルファイルへの書き込みに依存しない。
  - データは外部の Postgres（Neon など）に保存する。
  - 秘密情報は環境変数（`.env.local`、Vercel の Environment Variables）で管理し、コミットしない。
