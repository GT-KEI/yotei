import Link from "next/link";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, mdw, startOfWeek, today as getToday } from "@/lib/dates";

type Row = { id: number; site_id: number; site_name: string; code: string; contractor: string | null; item: string;
  status: string; due_date: string | null; memo: string; start_date: string };

export default async function ArrangementsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser();
  const sp = await searchParams;
  const today = getToday();
  const weekEnd = addDays(startOfWeek(today), 6);
  const scope = sp.scope ?? "all";
  const rows = await sql<Row[]>`
    select a.id, a.site_id, s.name as site_name, s.code, s.contractor, i.name as item, a.status, a.due_date,
      a.memo, s.start_date
    from arrangements a join arrangement_items i on i.id = a.item_id join sites s on s.id = a.site_id
    where a.status in ('未着手','対応中') and not a.hidden
      ${scope === "week" ? sql`and a.due_date <= ${weekEnd}` : sql``}
      ${scope === "overdue" ? sql`and a.due_date < ${today}` : sql``}
    order by a.due_date nulls last, s.start_date, coalesce(a.col_no, i.col_no), coalesce(a.row_no, i.row_no)`;
  const overdue = rows.filter((r) => r.due_date && r.due_date < today).length;

  return (
    <>
      <div className="toolbar">
        <h1 className="title">未完了手配リスト <small className="muted">{rows.length}件（期限切れ {overdue}件）</small></h1>
        <div className="seg">
          {[["all", "すべて"], ["week", "今週期限まで"], ["overdue", "期限切れ"]].map(([k, l]) => (
            <Link key={k} href={`/arrangements?scope=${k}`} className={scope === k ? "active" : ""}>{l}</Link>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>期限</th><th>手配項目</th><th>現場</th><th>開始日</th><th>状態</th><th>メモ</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const cls = r.due_date && r.due_date < today ? "row-over" : r.due_date && r.due_date <= weekEnd ? "row-week" : "";
              return (
                <tr key={r.id} className={cls}>
                  <td className="nowrap">{r.due_date ? mdw(r.due_date) : "-"}</td>
                  <td><b>{r.item}</b></td>
                  <td><Link href={`/sites/${r.site_id}`}>{r.contractor} {r.site_name}</Link></td>
                  <td className="nowrap">{mdw(r.start_date)}</td>
                  <td>{r.status}</td>
                  <td>{r.memo}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={6} className="muted">未完了の手配はありません</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="hint">赤：期限切れ　黄：今週が期限。チェックは各現場の画面で行います。</p>
    </>
  );
}
