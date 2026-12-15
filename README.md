# Webスケジュール管理

「スケジュール管理.xlsx」（計画・スケジュール）をWeb化したアプリ。仕様は `Webスケジュール管理 要領書.docx`。

## 画面
| 画面 | URL | 内容 |
| --- | --- | --- |
| ログイン | `/login` | ID・パスワード |
| スケジュール | `/` | 月／週／日表示、5区分の色分け、ドラッグで日付変更、スマホはリスト表示、印刷（A4横） |
| ToDoリスト | `/todos` | 会社／検討＆見積／報告書／その他／個人（本人のみ）の区分別、期限・完了管理、区分別の印刷 |
| 現場一覧 | `/sites` | 開始日順、手配進捗、検索、状態の選択（初期値は完了以外）、手配チェック付き表示、印刷（PDF 保存も可） |
| 現場詳細 | `/sites/[id]` | 基本情報、手配12項目（4列×3行）、関連予定 |
| 予定登録・編集 | `/events/new`, `/events/[id]` | 区分・時刻・関連現場・担当者・公開範囲、中止 |
| 未完了手配リスト | `/arrangements` | 期限順、期限切れ赤・今週黄 |
| マスタ管理 | `/admin` | 工法別手配（工法と手配項目12枠）・利用者・操作履歴（管理者のみ） |

## Vercel へのデプロイ
1. このフォルダを GitHub に push し、Vercel で Import する（Framework は Next.js が自動選択される）。
2. Vercel の Storage（Marketplace）から **Neon（Postgres）** を作成してプロジェクトに接続する。`DATABASE_URL` が自動で設定される。
3. Settings → Environment Variables に `AUTH_SECRET`（32文字以上のランダム文字列）を追加し、再デプロイする。
4. 手元で DB を初期化する（テーブル作成・マスタ初期値・初期管理者）:
   ```bash
   cp .env.example .env.local   # DATABASE_URL を Neon の値に、初期管理者は Grand-tec / Yamagata（ADMIN_LOGIN_ID / ADMIN_PASSWORD で変更可）
   npm install
   npm run db:setup
   ```
5. デプロイ先の URL にアクセスし、管理者でログイン →「マスタ管理 → 利用者」で利用者を追加する。

## ローカル開発
いちばん簡単な方法（DB のインストール不要。データは `.pglite` フォルダに保存）:
```bash
npm install
npm run dev:local            # http://localhost:3000 （Grand-tec / Yamagata）
```

本番と同じ Postgres（Neon など）を使う場合:
```bash
npm install
cp .env.example .env.local   # 値を設定
npm run db:setup
npm run dev                  # http://localhost:3000
```

## 環境変数
| 名前 | 用途 |
| --- | --- |
| `DATABASE_URL` | Postgres 接続文字列（Neon / Supabase など） |
| `AUTH_SECRET` | ログインセッションの署名鍵 |
| `ADMIN_LOGIN_ID` / `ADMIN_PASSWORD` | `db:setup` で作る初期管理者 |
| `DB_POOL_MAX` | 任意。DB接続数（既定 3） |

## 補足
- 工法別手配の初期データは `db/seed-methods.json`。`db:setup` で、工法が1件もない新しいDBのときだけ登録する（既存DBは変更しない）。
- 手配の期限は自動設定しない。未着手のときは空欄で、対応中などにしてから入力する（未着手に戻すと空欄に戻る）。
- バックアップは Neon の自動バックアップ（ポイントインタイムリカバリ）を利用する。
- 既存Excelデータの取り込みは未実装（移行時に別途対応）。
