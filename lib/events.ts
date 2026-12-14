import "server-only";
import { sql } from "./db";
import type { User } from "./auth";
import type { Category } from "./constants";

/** カレンダー表示用の予定（他人の非公開予定は「不在」に置き換え済み） */
export type CalEvent = {
  id: number;
  start: string;
  end: string;
  time: string;
  category: Category;
  title: string;
  siteId: number | null;
  siteMain: boolean;
  cancelled: boolean;
  masked: boolean;
  assignees: string;
  todo?: boolean; // ToDoリストの項目（期限日に表示。id は ToDo の id）
};

/**
 * 未完了の ToDo を予定の形で返す（「個人」は本人のものだけ）。
 * 今日から期限日までの帯で表示する（期限切れは期限日だけ）。
 */
export async function getTodoEvents(user: User, from: string, to: string, today: string): Promise<CalEvent[]> {
  const rows = await sql<{ id: number; content: string; due_date: string; category: string }[]>`
    select id, content, due_date, category from todos
    where not done and due_date >= ${from} and least(${today}::date, due_date) <= ${to}
      and (category <> '個人' or created_by = ${user.id})
    order by due_date, id`;
  return rows.map((r) => ({
    id: r.id, start: r.due_date < today ? r.due_date : today, end: r.due_date, time: "", category: "打合せ他",
    title: r.content.split("\n")[0], siteId: null, siteMain: false, cancelled: false, masked: false,
    assignees: "", todo: true,
  }));
}

export async function getEvents(user: User, from: string, to: string, opts: { siteId?: number } = {}) {
  const rows = await sql<{
    id: number; start_date: string; end_date: string; start_time: string; category: Category; title: string;
    site_id: number | null; is_site_main: boolean; status: string; visibility: string; created_by: number | null;
    creator: string | null; assignees: string | null;
  }[]>`
    select e.*, u.name as creator,
      (select string_agg(au.name, '・' order by au.id) from event_assignees ea join users au on au.id = ea.user_id
        where ea.event_id = e.id) as assignees
    from events e left join users u on u.id = e.created_by
    where e.start_date <= ${to} and e.end_date >= ${from}
      ${opts.siteId ? sql`and e.site_id = ${opts.siteId}` : sql``}
    order by e.start_date, (e.end_date - e.start_date) desc, e.start_time, e.id`;

  return rows.map((r): CalEvent => {
    const masked = r.visibility === "private" && r.created_by !== user.id;
    return {
      id: r.id,
      start: r.start_date,
      end: r.end_date,
      time: masked ? "" : r.start_time,
      category: r.category,
      title: masked ? `${r.creator ?? ""} 不在` : r.title,
      siteId: masked ? null : r.site_id,
      siteMain: r.is_site_main,
      cancelled: r.status === "中止",
      masked,
      assignees: masked ? "" : r.assignees ?? "",
    };
  });
}
