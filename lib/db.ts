import "server-only";
import postgres, { type TransactionSql } from "postgres";

const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

function create() {
  const options = {
    prepare: false, // Neon / Supabase などのプーラー（transaction mode）対策
    max: Number(process.env.DB_POOL_MAX) || 3,
    idle_timeout: 20,
    types: {
      // date 型は 'YYYY-MM-DD' の文字列のまま扱う
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
    },
  };
  // 接続は最初のクエリ時に行われるため、ビルド時に DATABASE_URL が無くてもよい
  const url = process.env.DATABASE_URL;
  return url ? postgres(url, options) : postgres(options);
}

export const sql = globalForDb.sql ?? (globalForDb.sql = create());

/** トランザクション（sql.begin の tx）の型 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = TransactionSql<any>;
