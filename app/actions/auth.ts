"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";
import { requireUser, audit } from "@/lib/auth";
import { str, type ActionResult } from "@/lib/form";

export async function login(fd: FormData): Promise<ActionResult> {
  const loginId = str(fd, "login_id");
  const password = str(fd, "password");
  const [u] = await sql<{ id: number; password_hash: string }[]>`
    select id, password_hash from users where login_id = ${loginId} and active`;
  if (!u || !(await bcrypt.compare(password, u.password_hash))) {
    return { error: "IDまたはパスワードが正しくありません" };
  }
  (await cookies()).set(SESSION_COOKIE, await signSession(u.id), sessionCookieOptions);
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function changePassword(fd: FormData): Promise<ActionResult> {
  const u = await requireUser();
  const current = str(fd, "current");
  const next = str(fd, "next");
  if (next.length < 8) return { error: "新しいパスワードは8文字以上にしてください" };
  if (next !== str(fd, "confirm")) return { error: "確認用パスワードが一致しません" };
  const [row] = await sql<{ password_hash: string }[]>`select password_hash from users where id = ${u.id}`;
  if (!(await bcrypt.compare(current, row.password_hash))) return { error: "現在のパスワードが正しくありません" };
  await sql`update users set password_hash = ${await bcrypt.hash(next, 10)} where id = ${u.id}`;
  await audit(u, "パスワード変更", "users", u.id);
  return { ok: "パスワードを変更しました" };
}
