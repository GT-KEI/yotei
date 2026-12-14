"use server";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, requireEditor } from "@/lib/auth";
import { isDate } from "@/lib/dates";
import { TODO_CATEGORIES } from "@/lib/constants";
import type { User } from "@/lib/auth";
import { int, oneOf, str, type ActionResult } from "@/lib/form";

/** 「個人」のToDoは本人だけが操作できる */
async function canTouch(u: User, id: number | null) {
  const [t] = await sql<{ category: string; created_by: number | null }[]>`select category, created_by from todos where id = ${id}`;
  return !!t && (t.category !== "個人" || t.created_by === u.id);
}

/** ToDo の追加・編集（id があれば編集） */
export async function saveTodo(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const content = str(fd, "content");
  const due = str(fd, "due_date");
  const category = oneOf(str(fd, "category"), TODO_CATEGORIES);
  if (!content) return { error: "ToDoの内容を入力してください" };
  if (!category) return { error: "区分を選択してください" };
  if (due && !isDate(due)) return { error: "期限の日付が正しくありません" };
  if (id) {
    if (!(await canTouch(u, id))) return { error: "ToDoが見つかりません" };
    const r = await sql`update todos set content = ${content}, due_date = ${due || null}, category = ${category}, updated_by = ${u.id},
      updated_at = now() where id = ${id} returning id`;
    if (!r.length) return { error: "ToDoが見つかりません" };
  } else {
    await sql`insert into todos (content, due_date, category, created_by, updated_by)
      values (${content}, ${due || null}, ${category}, ${u.id}, ${u.id})`;
  }
  await audit(u, id ? "ToDo更新" : "ToDo追加", "todos", id, { category, content });
  revalidatePath("/todos");
}

/** 完了 / 未完了の切り替え */
export async function toggleTodo(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const done = str(fd, "done") === "1";
  if (!(await canTouch(u, id))) return { error: "ToDoが見つかりません" };
  const [t] = await sql<{ content: string }[]>`
    update todos set done = ${done}, done_at = ${done ? sql`now()` : null}, done_by = ${done ? u.id : null},
      updated_by = ${u.id}, updated_at = now()
    where id = ${id} returning content`;
  if (!t) return { error: "ToDoが見つかりません" };
  await audit(u, done ? "ToDo完了" : "ToDo未完了に戻す", "todos", id, { content: t.content });
  revalidatePath("/todos");
}

export async function deleteTodo(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  if (!(await canTouch(u, id))) return { error: "ToDoが見つかりません" };
  const [t] = await sql<{ content: string }[]>`delete from todos where id = ${id} returning content`;
  if (t) await audit(u, "ToDo削除", "todos", id, { content: t.content });
  revalidatePath("/todos");
}

/** 区分ごとに、完了したToDoをすべて削除（「個人」は自分の分だけ） */
export async function deleteDoneTodos(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  // 「全て」は全区分（個人は本人の分だけ）
  const all = str(fd, "category") === "全て";
  const category = all ? "全て" : oneOf(str(fd, "category"), TODO_CATEGORIES);
  if (!category) return { error: "区分が正しくありません" };
  const rows = await sql<{ id: number }[]>`
    delete from todos where done
      ${all ? sql`and (category <> '個人' or created_by = ${u.id})`
        : category === "個人" ? sql`and category = '個人' and created_by = ${u.id}` : sql`and category = ${category}`}
    returning id`;
  await audit(u, "ToDo完了分を一括削除", "todos", null, { category, count: rows.length });
  revalidatePath("/todos");
  return { ok: `${all ? "すべての区分" : `「${category}」`}の完了したToDoを${rows.length}件削除しました` };
}
