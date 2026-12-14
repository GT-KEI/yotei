"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { ROLES, SLOT_COLS, SLOT_ROWS } from "@/lib/constants";
import { errorMessage, int, str, type ActionResult } from "@/lib/form";
import { syncAllOpenSites } from "@/lib/sites";

export async function saveUser(fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = int(fd, "id");
  const name = str(fd, "name");
  const role = str(fd, "role");
  const password = str(fd, "password");
  if (!name) return { error: "氏名を入力してください" };
  if (!(role in ROLES)) return { error: "権限を選択してください" };
  if (password && password.length < 8) return { error: "パスワードは8文字以上にしてください" };
  try {
    if (id) {
      const active = fd.get("active") === "on";
      if (id === admin.id && (role !== "admin" || !active)) return { error: "自分自身の管理者権限・有効状態は変更できません" };
      await sql`update users set name = ${name}, role = ${role}, active = ${active}
        where id = ${id}`;
      if (password) await sql`update users set password_hash = ${await bcrypt.hash(password, 10)} where id = ${id}`;
    } else {
      const loginId = str(fd, "login_id");
      if (!loginId) return { error: "ログインIDを入力してください" };
      if (!password) return { error: "初期パスワードを入力してください" };
      await sql`insert into users (login_id, name, password_hash, role)
        values (${loginId}, ${name}, ${await bcrypt.hash(password, 10)}, ${role})`;
    }
  } catch (e) {
    return { error: errorMessage(e) };
  }
  await audit(admin, id ? "利用者変更" : "利用者追加", "users", id, { name, role });
  revalidatePath("/admin");
  return { ok: "保存しました" };
}

/** 4列×4行の16枠 */
const SLOTS = Array.from({ length: SLOT_ROWS }, (_, r) => r + 1)
  .flatMap((row) => Array.from({ length: SLOT_COLS }, (_, c) => ({ col: c + 1, row })));

/**
 * 工法別手配：工法（名前・並び順）と、工法ごとの手配項目（16枠の文字入力）をまとめて保存。
 * フィールド：name_{id} / sort_{id} / it_{id}_{列}_{行}、新規は name_new / sort_new / it_new_{列}_{行}
 * 「手配項目」に無い名前は自動で追加する。
 */
export async function saveMethodItems(fd: FormData): Promise<ActionResult> {
  const u = await requireAdmin();
  const delId = int(fd, "delete_method");
  if (delId) return deleteMethod(u, delId);
  const copyId = int(fd, "copy_method");
  if (copyId) return copyMethod(u, copyId);
  const methods = await sql<{ id: number; name: string }[]>`select id, name from methods`;
  for (const m of methods) if (!str(fd, `name_${m.id}`)) return { error: "工法名が空欄の行があります" };
  const newName = str(fd, "name_new");
  // 枠の入力を読み取り、同じ工法内の重複をチェック
  const slotsOf = (key: string, label: string) => {
    const list = SLOTS.map((s) => ({ ...s, name: str(fd, `it_${key}_${s.col}_${s.row}`) })).filter((s) => s.name);
    const dup = list.find((s, i) => list.findIndex((t) => t.name === s.name) !== i);
    if (dup) throw new Error(`「${label}」に「${dup.name}」が2回入力されています`);
    return list;
  };
  const added: string[] = [];
  try {
    const inputs = methods.map((m) => ({ id: m.id, slots: slotsOf(String(m.id), str(fd, `name_${m.id}`)) }));
    const newSlots = newName ? slotsOf("new", newName) : [];
    await sql.begin(async (tx) => {
      const items = await tx<{ id: number; name: string }[]>`select id, name from arrangement_items`;
      const byName = new Map(items.map((i) => [i.name, i.id]));
      const idOf = async (name: string, col: number, row: number) => {
        const id = byName.get(name);
        if (id) {
          await tx`update arrangement_items set active = true where id = ${id} and not active`;
          return id;
        }
        const [r] = await tx<{ id: number }[]>`
          insert into arrangement_items (name, col_no, row_no, offset_days) values (${name}, ${col}, ${row}, 0) returning id`;
        byName.set(name, r.id);
        added.push(name);
        return r.id;
      };
      const rows: { method_id: number; item_id: number; col_no: number; row_no: number }[] = [];
      for (const m of inputs) {
        await tx`update methods set name = ${str(fd, `name_${m.id}`)}, sort = ${int(fd, `sort_${m.id}`) ?? 0},
          active = true where id = ${m.id}`; // 「有効」の切り替えは廃止（すべて有効）
        for (const s of m.slots) rows.push({ method_id: m.id, item_id: await idOf(s.name, s.col, s.row), col_no: s.col, row_no: s.row });
      }
      if (newName) {
        const [r] = await tx<{ id: number }[]>`insert into methods (name, sort)
          values (${newName}, coalesce(${int(fd, "sort_new")}, (select coalesce(max(sort), 0) + 1 from methods))) returning id`;
        for (const s of newSlots) rows.push({ method_id: r.id, item_id: await idOf(s.name, s.col, s.row), col_no: s.col, row_no: s.row });
      }
      await tx`delete from method_items`;
      if (rows.length) await tx`insert into method_items ${tx(rows)}`;
      await syncAllOpenSites(tx);
    });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  await audit(u, "工法別手配変更", "method_items", null,
    newName || added.length ? { 工法追加: newName, 手配項目追加: added.join("、") } : undefined);
  revalidatePath("/", "layout");
  return {
    ok: "保存しました。進行中の現場の手配項目にも反映しました" +
      (added.length ? `（新しい手配項目「${added.join("、")}」を追加しました）` : ""),
  };
}

/** 工法を削除（工法別手配も消える）。現場で使われている工法は削除しない */
async function deleteMethod(u: Awaited<ReturnType<typeof requireAdmin>>, id: number): Promise<ActionResult> {
  const [m] = await sql<{ name: string; used: number }[]>`
    select name, (select count(*)::int from sites where method_id = ${id}) as used from methods where id = ${id}`;
  if (!m) return { error: "工法が見つかりません" };
  if (m.used) return { error: `「${m.name}」は${m.used}件の現場で使われているため削除できません` };
  await sql`delete from methods where id = ${id}`;
  await audit(u, `工法削除「${m.name}」`, "methods", id);
  revalidatePath("/", "layout");
  return { ok: `「${m.name}」を削除しました` };
}

/** 工法を複写（工法別手配の枠もそのまま写す）。名前は「〇〇（複写）」、並び順は最後 */
async function copyMethod(u: Awaited<ReturnType<typeof requireAdmin>>, id: number): Promise<ActionResult> {
  const [m] = await sql<{ name: string }[]>`select name from methods where id = ${id}`;
  if (!m) return { error: "工法が見つかりません" };
  const names = new Set((await sql<{ name: string }[]>`select name from methods`).map((r) => r.name));
  let name = `${m.name}（複写）`;
  for (let i = 2; names.has(name); i++) name = `${m.name}（複写${i}）`;
  const newId = await sql.begin(async (tx) => {
    const [r] = await tx<{ id: number }[]>`insert into methods (name, sort)
      values (${name}, (select coalesce(max(sort), 0) + 1 from methods)) returning id`;
    await tx`insert into method_items (method_id, item_id, col_no, row_no)
      select ${r.id}, item_id, col_no, row_no from method_items where method_id = ${id}`;
    return r.id;
  });
  await audit(u, `工法複写「${m.name}」→「${name}」`, "methods", newId);
  revalidatePath("/", "layout");
  return { ok: `「${m.name}」を複写して「${name}」を作りました。工法名を直して保存してください` };
}
