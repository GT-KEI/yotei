// ローカル確認用: PGlite（インストール不要の Postgres）を起動 → DB 初期化 → next dev
// データは .pglite フォルダに保存される。初期管理者は Grand-tec / Yamagata
import { spawn } from "node:child_process";
import net from "node:net";

const PORT = 54329;
const env = {
  ...process.env,
  DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres?sslmode=disable`,
  AUTH_SECRET: process.env.AUTH_SECRET || "local-dev-secret-0123456789abcdef",
  ADMIN_LOGIN_ID: "Grand-tec",
  ADMIN_PASSWORD: "Yamagata",
  DB_POOL_MAX: "1", // PGlite は単一接続のため
};
const node = process.execPath;
const children = [];
const run = (args, opts = {}) => {
  const c = spawn(node, args, { env, stdio: "inherit", ...opts });
  children.push(c);
  return c;
};
const stopAll = () => children.forEach((c) => c.kill());
process.on("SIGINT", () => { stopAll(); process.exit(0); });

// 二重起動の防止（同じ .pglite を2つのプロセスで開くとデータが壊れる）
const inUse = await new Promise((r) => {
  const s = net.connect(PORT, "127.0.0.1", () => { s.end(); r(true); });
  s.on("error", () => r(false));
});
if (inUse) {
  console.error("すでに起動しています。http://localhost:3000 を開いてください");
  process.exit(1);
}

run(["node_modules/@electric-sql/pglite-socket/dist/scripts/server.js", "--db=./.pglite", `--port=${PORT}`, "--max-connections=10"]);

// DB の起動待ち
for (let i = 0; ; i++) {
  const ok = await new Promise((r) => {
    const s = net.connect(PORT, "127.0.0.1", () => { s.end(); r(true); });
    s.on("error", () => r(false));
  });
  if (ok) break;
  if (i > 100) { console.error("DB が起動しませんでした"); stopAll(); process.exit(1); }
  await new Promise((r) => setTimeout(r, 300));
}

const setup = run(["scripts/setup-db.mjs"]);
const code = await new Promise((r) => setup.on("exit", r));
if (code !== 0) { stopAll(); process.exit(code); }

console.log("\n▶ http://localhost:3000 を開き、Grand-tec / Yamagata でログインしてください\n");
const dev = run(["node_modules/next/dist/bin/next", "dev"]);
dev.on("exit", (c) => { stopAll(); process.exit(c ?? 0); });
