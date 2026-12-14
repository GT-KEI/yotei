import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "./db";
import { SESSION_COOKIE, verifySession } from "./session";
import type { Role } from "./constants";

export type User = { id: number; login_id: string; name: string; role: Role };

export const getUser = cache(async (): Promise<User | null> => {
  const uid = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!uid) return null;
  const [u] = await sql<User[]>`
    select id, login_id, name, role from users where id = ${uid} and active`;
  return u ?? null;
});

export async function requireUser(): Promise<User> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export const canEdit = (u: User) => u.role === "admin" || u.role === "user";
export const isAdmin = (u: User) => u.role === "admin";
// 請求関連も編集できる人（管理者・一般）なら入力可
export const canBilling = canEdit;

export async function requireEditor(): Promise<User> {
  const u = await requireUser();
  if (!canEdit(u)) throw new Error("権限がありません");
  return u;
}

export async function requireAdmin(): Promise<User> {
  const u = await requireUser();
  if (!isAdmin(u)) throw new Error("管理者のみ操作できます");
  return u;
}

export async function audit(
  u: User, action: string, entity: string, entityId: number | null, detail?: Record<string, unknown>,
) {
  await sql`insert into audit_logs (user_id, action, entity, entity_id, detail)
            values (${u.id}, ${action}, ${entity}, ${entityId}, ${detail ? sql.json(detail as never) : null})`;
}
