import Link from "next/link";
import { sql } from "@/lib/db";
import { canEdit, requireUser } from "@/lib/auth";
import { siteSelect, type SiteRow } from "@/lib/sites";
import { SITE_STATUSES } from "@/lib/constants";
import { addDays, mdw, today as getToday } from "@/lib/dates";

export default async function SitesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const status = (SITE_STATUSES as readonly string[]).includes(sp.status ?? "") ? sp.status! : "";

  const today = getToday();
  const soon = addDays(today, 7); // 開始日がこの日までなら強調
  const like = `%${q}%`;
  // 状態以外の絞込み条件
  const where = sql`
    ${q ? sql`and (s.name ilike ${like} or s.code ilike ${like} or s.contractor ilike ${like} or s.contractor_person ilike ${like}
      or s.spec ilike ${like} or s.notes ilike ${like} or m.name ilike ${like})` : sql``}`;
  const sites = await sql<SiteRow[]>`
    ${siteSelect()}
    where true ${where}
    ${status ? sql`and s.status = ${status}` : sql``}
    order by s.start_date, s.id`;
  const counts = await sql<{ status: string; n: number }[]>`
    select s.status, count(*)::int as n from sites s left join methods m on m.id = s.method_id
    where true ${where} group by s.status`;
  const cnt = new Map(counts.map((c) => [c.status, c.n]));
  const total = counts.reduce((t, c) => t + c.n, 0);
  const tabs = [
    { key: "", label: "すべて", n: total },
    ...SITE_STATUSES.map((st) => ({ key: st as string, label: st as string, n: cnt.get(st) ?? 0 })),
  ];
  const hrefOf = (st: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    p.set("status", st);
    return `/sites?${p}`;
  };

  return (
    <>
      <div className="toolbar">
        <h1 className="title">現場一覧 <small className="muted">{sites.length}件</small></h1>
        {canEdit(u) && <Link className="btn primary" href="/sites/new">＋新規現場</Link>}
      </div>
      <div className="tabs">
        {tabs.map((t) => (
          <Link key={t.key} href={hrefOf(t.key)} className={t.key === status ? "active" : ""}>
            {t.label} <small className="muted">{t.n}</small>
          </Link>
        ))}
      </div>
      <form className="filters">
        <input name="q" defaultValue={q} placeholder="現場名・取引先・担当者・備考で検索" />
        <input type="hidden" name="status" value={status} />
        <button className="btn">検索</button>
      </form>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>開始日〜完了日</th><th>現場名</th><th>取引先・担当</th><th>工法・数量</th><th>手配</th><th>請求日</th><th>状態</th></tr>
          </thead>
          <tbody>
            {sites.map((s) => {
              const pct = s.total_count ? Math.round((s.done_count / s.total_count) * 100) : 0;
              return (
                <tr key={s.id} className={s.start_date >= today && s.start_date <= soon ? "row-soon" : ""}>
                  <td className="nowrap">{mdw(s.start_date)}〜{s.end_date ? mdw(s.end_date) : ""}<br /><small>施工日数 {s.days}日</small></td>
                  <td><Link href={`/sites/${s.id}`}><b>{s.name}</b></Link><br /><small className="muted">{s.code}　{s.branch}</small></td>
                  <td>{s.contractor_name}<br /><small>{s.contractor_person}</small></td>
                  <td>{s.method_name}<br /><small>{s.spec}</small></td>
                  <td className="nowrap">
                    <div className="progress"><span style={{ width: `${pct}%` }} /></div>
                    <small>{s.done_count}/{s.total_count} 完了</small>
                  </td>
                  <td className="nowrap">{s.billing_cutoff || <span className="muted">未定</span>}</td>
                  <td><span className={`badge st-${s.status}`}>{s.status}</span></td>
                </tr>
              );
            })}
            {sites.length === 0 && <tr><td colSpan={7} className="muted">該当する現場はありません</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
