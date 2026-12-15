import "server-only";
import { sql, type Db } from "./db";

type Tx = Db;

export type SiteRow = {
  id: number;
  code: string;
  branch: string;
  name: string;
  contractor: string;
  contractor_name: string;
  contractor_person: string;
  method_id: number | null;
  method_name: string | null;
  spec: string;
  start_date: string;
  days: number;
  end_date: string;
  end_date_manual: boolean;
  billing_cutoff: string;
  notes: string;
  status: string;
  event_category: string;
  updated_at: Date;
  done_count: number;
  total_count: number;
};

export const siteSelect = () => sql`
  select s.*, s.contractor as contractor_name, m.name as method_name,
    (select count(*)::int from arrangements a join arrangement_items i on i.id = a.item_id
      where a.site_id = s.id and not a.hidden and btrim(i.name, ' 　') <> '' -- 項目名なしは数えない
        and a.status = '完了') as done_count,
    (select count(*)::int from arrangements a join arrangement_items i on i.id = a.item_id
      where a.site_id = s.id and not a.hidden and btrim(i.name, ' 　') <> ''
        and a.status <> '対象外') as total_count
  from sites s
  left join methods m on m.id = s.method_id`;

/** 現場の予定（カレンダーの「施工」または「調査」）を現場情報に合わせて作成・更新する */
export async function syncSiteEvent(db: Tx, siteId: number, userId: number) {
  const [s] = await db<{ name: string; start_date: string; end_date: string; event_category: string; contractor: string | null }[]>`
    select s.name, s.start_date, s.end_date, s.event_category, s.contractor
    from sites s where s.id = ${siteId}`;
  if (!s) return;
  const title = [s.contractor, s.name].filter(Boolean).join(" ");
  await db`
    insert into events (start_date, end_date, category, title, site_id, is_site_main, status, created_by, updated_by)
    values (${s.start_date}, ${s.end_date}, ${s.event_category}, ${title}, ${siteId}, true, '有効', ${userId}, ${userId})
    on conflict (site_id) where is_site_main do update set
      start_date = excluded.start_date, end_date = excluded.end_date, category = excluded.category, title = excluded.title,
      status = excluded.status, updated_by = excluded.updated_by, updated_at = now()`;
}

/** 未着手の手配は期限を空欄にする */
export async function recalcDueDates(db: Tx, siteId: number) {
  await db`
    update arrangements set due_date = null
    where site_id = ${siteId} and status = '未着手' and due_date is not null`;
}

/**
 * 現場の工法に合わせて手配項目をそろえる。
 * - 工法で使う項目のうち、無いものを追加（工法未定の現場には付けない）
 * - 使わなくなった項目は、未着手かつメモ空のものだけ削除（作業済みの記録は残す）
 */
export async function syncArrangements(db: Tx, siteId: number) {
  await db`
    insert into arrangements (site_id, item_id, col_no, row_no)
    select s.id, i.id, coalesce(mi.col_no, i.col_no), coalesce(mi.row_no, i.row_no)
    from sites s cross join arrangement_items i
    left join method_items mi on mi.method_id = s.method_id and mi.item_id = i.id
    where s.id = ${siteId} and i.active
      and mi.item_id is not null -- 工法未定の現場には自動で付けない
    on conflict (site_id, item_id) do nothing`;
  // 配置を工法の設定に合わせる
  await db`
    update arrangements a set col_no = mi.col_no, row_no = mi.row_no
    from sites s, method_items mi
    where a.site_id = ${siteId} and s.id = a.site_id and mi.method_id = s.method_id and mi.item_id = a.item_id
      and not a.manual and (a.col_no is distinct from mi.col_no or a.row_no is distinct from mi.row_no)`;
  await db`
    delete from arrangements a using sites s, arrangement_items i
    where a.site_id = ${siteId} and s.id = a.site_id and i.id = a.item_id
      and a.status = '未着手' and a.memo = '' and not a.manual
      and (not i.active or s.method_id is null or not exists (
        select 1 from method_items mi where mi.method_id = s.method_id and mi.item_id = i.id))`;
}

/** 進行中の全現場の手配項目をそろえる（工法別手配の設定変更時） */
export async function syncAllOpenSites(db: Tx) {
  const sites = await db<{ id: number }[]>`select id from sites where status <> '完了'`;
  for (const s of sites) await syncArrangements(db, s.id);
}

export async function nextSiteCode(db: Tx, start: string) {
  const year = start.slice(0, 4);
  const [{ n }] = await db<{ n: number }[]>`
    select coalesce(max(substring(code from 6)::int), 0) + 1 as n
    from sites where code like ${year + "-%"}`;
  return `${year}-${String(n).padStart(4, "0")}`;
}
