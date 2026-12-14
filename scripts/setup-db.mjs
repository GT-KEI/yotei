// DB の初期化: テーブル作成 + マスタ初期値 + 初期管理者
// 使い方: npm run db:setup （.env.local の DATABASE_URL / ADMIN_LOGIN_ID / ADMIN_PASSWORD を使用）
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { readFileSync } from "node:fs";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL が設定されていません（.env.local を確認してください）");
  process.exit(1);
}
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });

const schema = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");
await sql.unsafe(schema).simple();
console.log("テーブルを作成しました");

// 工法別手配の初期データ（db/seed-methods.json）。工法が1件もない新しいDBのときだけ登録する
// （既存のDBで削除・変更した工法を、再実行で戻さないため）
const seed = JSON.parse(readFileSync(new URL("../db/seed-methods.json", import.meta.url), "utf8"));
const [{ methodCount }] = await sql`select count(*)::int as "methodCount" from methods`;
if (methodCount === 0) {
  await sql.begin(async (tx) => {
    for (const it of seed.items) {
      await tx`insert into arrangement_items (name, col_no, row_no, offset_days, billing)
                values (${it.name}, ${it.col}, ${it.row}, 0, ${it.billing}) on conflict (name) do nothing`;
    }
    for (const m of seed.methods) {
      const [{ id }] = await tx`insert into methods (name, sort) values (${m.name}, ${m.sort})
        on conflict (name) do update set sort = excluded.sort returning id`;
      for (const sl of m.slots) {
        await tx`insert into method_items (method_id, item_id, col_no, row_no)
          select ${id}, i.id, ${sl.col}, ${sl.row} from arrangement_items i where i.name = ${sl.item}
          on conflict do nothing`;
      }
    }
  });
}
console.log("マスタの初期値を登録しました");

const [{ count }] = await sql`select count(*)::int as count from users`;
if (count === 0) {
  const loginId = process.env.ADMIN_LOGIN_ID || "Grand-tec";
  const password = process.env.ADMIN_PASSWORD || "Yamagata"; // 初期パスワード（ログイン後に変更すること）
  if (!password) {
    console.error("ADMIN_PASSWORD が未設定のため、管理者を作成しませんでした");
  } else {
    const hash = await bcrypt.hash(password, 10);
    await sql`insert into users (login_id, name, password_hash, role, can_billing)
              values (${loginId}, '管理者', ${hash}, 'admin', true)`;
    console.log(`管理者 ${loginId} を作成しました`);
  }
}

await sql.end();
