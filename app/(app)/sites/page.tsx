import Link from "next/link";
import { sql } from "@/lib/db";
import { canEdit, requireUser } from "@/lib/auth";
import { siteSelect, type SiteRow } from "@/lib/sites";
import { SITE_STATUSES } from "@/lib/constants";
import { arrParam, parseArrs, parseStatuses, statusParam } from "@/lib/siteFilter";
import { addDays, md, mdw, today as getToday, ymdJa } from "@/lib/dates";
import { PrintButton } from "@/components/PrintButton";
import { SiteFilters } from "@/components/SiteFilters";

type Check = { id: number; site_id: number; name: string; status: string; due_date: string | null; memo: string };

export default async function SitesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const statuses = parseStatuses(sp.status); // 表示する現場の状態（初期値は完了以外）
  const withChecks = sp.view === "check"; // 現場ごとに手配チェックの行を表示
  const arrs = parseArrs(sp.arr); // 表示する手配の状態（初期値は未着手と対応中）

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
    and s.status = any(${statuses})
    order by s.start_date, s.id`;
  // 手配チェック（現場詳細と同じ並び。項目名なしは除く）
  const checks = withChecks && sites.length ? await sql<Check[]>`
    select a.id, a.site_id, i.name, a.status, a.due_date, a.memo
    from arrangements a join arrangement_items i on i.id = a.item_id
    where a.site_id in ${sql(sites.map((s) => s.id))} and not a.hidden and btrim(i.name, ' 　') <> ''
    order by a.site_id, coalesce(a.row_no, i.row_no), coalesce(a.col_no, i.col_no), a.id` : [];
  const checksOf = new Map<number, Check[]>();
  for (const c of checks) checksOf.set(c.site_id, [...(checksOf.get(c.site_id) ?? []), c]);
  const counts = await sql<{ status: string; n: number }[]>`
    select s.status, count(*)::int as n from sites s left join methods m on m.id = s.method_id
    where true ${where} group by s.status`;
  const statusLabel = statuses.length === SITE_STATUSES.length ? "すべて" : statuses.join("・") || "なし";
  const stParam = statusParam(statuses);
  const aParam = withChecks ? arrParam(arrs) : "";
  const viewHref = (check: boolean) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (stParam) p.set("status", stParam);
    if (check) p.set("view", "check");
    if (check && aParam) p.set("arr", aParam);
    return `/sites?${p}`;
  };

  return (
    <div className="print-page sites-print">
      {/* この画面を印刷・PDF出力するときだけ A4 縦にする */}
      <style>{"@page { size: A4 portrait; margin: 10mm; }"}</style>
      <div className="toolbar">
        <h1 className="title">現場一覧 <small className="muted">{sites.length}件</small></h1>
        <div className="group">
          <div className="seg" role="group" aria-label="表示の切り替え">
            <Link href={viewHref(false)} className={withChecks ? "" : "active"} aria-current={withChecks ? undefined : "true"}>一覧</Link>
            <Link href={viewHref(true)} className={withChecks ? "active" : ""} aria-current={withChecks ? "true" : undefined}>手配チェック付き</Link>
          </div>
          <PrintButton fileName={`現場一覧_${statusLabel}_${today}`} disabled={sites.length === 0} />
          {canEdit(u) && <Link className="btn primary" href="/sites/new">＋新規現場</Link>}
        </div>
      </div>
      <p className="print-only">
        状態：{statusLabel}{q && `　検索：${q}`}　出力日：{ymdJa(today)}
      </p>
      <form className="filters">
        <input name="q" defaultValue={q} placeholder="現場名・取引先・担当者・備考で検索" />
        {stParam && <input type="hidden" name="status" value={stParam} />}
        {withChecks && <input type="hidden" name="view" value="check" />}
        {aParam && <input type="hidden" name="arr" value={aParam} />}
        <button className="btn">検索</button>
      </form>
      <SiteFilters statuses={statuses} arrs={withChecks ? arrs : null}
        counts={Object.fromEntries(counts.map((c) => [c.status, c.n]))} />
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>開始日〜完了日</th><th>現場名</th><th>取引先・担当</th><th>工法・数量</th><th>手配</th><th>請求日</th><th>状態</th></tr>
          </thead>
            {sites.map((s) => {
              const pct = s.total_count ? Math.round((s.done_count / s.total_count) * 100) : 0;
              const rowCls = s.start_date >= today && s.start_date <= soon ? "row-soon" : "";
              const all = checksOf.get(s.id) ?? [];
              const list = all.filter((c) => arrs.includes(c.status));
              return (
                <tbody key={s.id}>
                <tr className={`${rowCls} ${withChecks ? "has-checks" : ""}`}>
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
                {withChecks && (
                  <tr className={`check-row ${rowCls}`}>
                    <td colSpan={7}>
                      <div className="check-chips">
                        {list.map((c) => {
                          const open = c.status === "未着手" || c.status === "対応中";
                          const over = open && c.due_date && c.due_date < today;
                          return (
                            <span key={c.id} className={`check-chip s-${c.status} ${over ? "overdue" : ""}`}
                              title={`${c.name}：${c.status}${c.due_date ? `（期限 ${mdw(c.due_date)}）` : ""}`}>
                              {c.status === "完了" && "✓ "}{c.name}
                              {open && c.due_date && <small> {over ? "期限切れ " : "〜"}{md(c.due_date)}</small>}
                              {c.memo.trim() && <span className="check-memo">{c.memo.trim()}</span>}
                            </span>
                          );
                        })}
                        {list.length === 0 && <span className="muted">{all.length ? "選んだ状態の手配はありません" : "手配項目はありません"}</span>}
                      </div>
                    </td>
                  </tr>
                )}
                </tbody>
              );
            })}
            {sites.length === 0 && <tbody><tr><td colSpan={7} className="muted">該当する現場はありません</td></tr></tbody>}
        </table>
      </div>
    </div>
  );
}
