"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql, type Db } from "@/lib/db";
import { audit, requireAdmin, requireEditor, type User } from "@/lib/auth";
import { addDays, diffDays, isDate } from "@/lib/dates";
import { CATEGORIES } from "@/lib/constants";
import { errorMessage, int, oneOf, str, type ActionResult } from "@/lib/form";
import { recalcDueDates } from "@/lib/sites";

type Ev = { id: number; start_date: string; end_date: string; site_id: number | null; is_site_main: boolean;
  visibility: string; created_by: number | null; title: string; category: string };

async function loadEditable(u: User, id: number | null) {
  const [e] = await sql<Ev[]>`select * from events where id = ${id}`;
  if (!e) throw new Error("予定が見つかりません");
  if (e.visibility === "private" && e.created_by !== u.id) throw new Error("他の人の非公開予定は変更できません");
  return e;
}

/** 現場の予定（施工・調査）が動いたら、現場の施工日も合わせる */
async function syncSiteFromEvent(tx: Db, siteId: number, start: string, end: string, userId: number) {
  await tx`update sites set start_date = ${start}, end_date = ${end}, updated_by = ${userId}, updated_at = now() where id = ${siteId}`;
  await recalcDueDates(tx, siteId);
}

export async function saveEvent(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const start = str(fd, "start_date");
  const end = str(fd, "end_date") || start;
  const title = str(fd, "title");
  const assignees = fd.getAll("assignees").map(Number).filter(Number.isInteger);
  if (!isDate(start)) return { error: "開始日を入力してください" };
  if (!isDate(end) || end < start) return { error: "完了日は開始日以降にしてください" };
  if (!title) return { error: "内容を入力してください" };

  let eventId: number;
  try {
    const current = id ? await loadEditable(u, id) : null;
    const category = current?.is_site_main ? current.category : oneOf(str(fd, "category"), CATEGORIES);
    if (!category) return { error: "区分を選択してください" };
    const values = {
      start_date: start,
      end_date: end,
      start_time: str(fd, "start_time"),
      category,
      title,
      site_id: current?.is_site_main ? current.site_id : int(fd, "site_id"),
      visibility: fd.get("visibility") === "private" ? "private" : "all",
      notes: str(fd, "notes"),
      updated_by: u.id,
    };
    eventId = await sql.begin(async (tx) => {
      let eid: number;
      if (current) {
        await tx`update events set ${tx(values)}, updated_at = now() where id = ${current.id}`;
        eid = current.id;
        if (current.is_site_main && current.site_id) await syncSiteFromEvent(tx, current.site_id, start, end, u.id);
      } else {
        const [r] = await tx<{ id: number }[]>`insert into events ${tx({ ...values, created_by: u.id })} returning id`;
        eid = r.id;
      }
      await tx`delete from event_assignees where event_id = ${eid}`;
      for (const uid of assignees) {
        await tx`insert into event_assignees (event_id, user_id) values (${eid}, ${uid}) on conflict do nothing`;
      }
      return eid;
    });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  await audit(u, id ? "予定更新" : "予定登録", "events", eventId, { title, start, end });
  revalidatePath("/", "layout");
  const back = str(fd, "back");
  redirect(back.startsWith("/") ? back : `/?date=${start}`);
}

/** カレンダー上のドラッグ移動 */
export async function moveEvent(id: number, newStart: string): Promise<ActionResult> {
  try {
    const u = await requireEditor();
    if (!isDate(newStart)) return { error: "日付が正しくありません" };
    const e = await loadEditable(u, id);
    const delta = diffDays(newStart, e.start_date);
    if (delta === 0) return;
    const end = addDays(e.end_date, delta);
    await sql.begin(async (tx) => {
      await tx`update events set start_date = ${newStart}, end_date = ${end}, updated_by = ${u.id}, updated_at = now()
        where id = ${id}`;
      if (e.is_site_main && e.site_id) await syncSiteFromEvent(tx, e.site_id, newStart, end, u.id);
    });
    await audit(u, "予定移動", "events", id, { title: e.title, from: e.start_date, to: newStart });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  revalidatePath("/", "layout");
}

/** 中止 / 再開（削除せず履歴を残す） */
export async function setEventStatus(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const status = str(fd, "status") === "中止" ? "中止" : "有効";
  try {
    const e = await loadEditable(u, id);
    await sql`update events set status = ${status}, updated_by = ${u.id}, updated_at = now() where id = ${id}`;
    await audit(u, status === "中止" ? "予定中止" : "予定再開", "events", id, { title: e.title });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  revalidatePath("/", "layout");
}

export async function deleteEvent(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  try {
    const e = await loadEditable(u, id);
    // 自分の非公開予定は本人が削除可。それ以外は管理者のみ
    const own = e.visibility === "private" && e.created_by === u.id;
    if (!own) await requireAdmin();
    if (e.is_site_main) return { error: "この予定は現場から管理します（不要な場合は現場を削除してください）" };
    await sql`delete from events where id = ${id}`;
    await audit(u, "予定削除", "events", id, { title: e.title, start: e.start_date });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  revalidatePath("/", "layout");
  redirect(`/`);
}
