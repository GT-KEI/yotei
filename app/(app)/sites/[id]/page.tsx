import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { canBilling, canEdit, isAdmin, requireUser } from "@/lib/auth";
import { siteSelect, type SiteRow } from "@/lib/sites";
import { getEvents } from "@/lib/events";
import { dateTimeJa, mdw, today as getToday } from "@/lib/dates";
import { applyMethodItems, deleteSite } from "@/app/actions/sites";
import { ActionForm } from "@/components/ActionForm";
import { ArrangementGrid, type Arr } from "@/components/ArrangementGrid";
import { SiteForm } from "@/components/SiteForm";
import { CATEGORY_STYLE } from "@/lib/constants";

export default async function SitePage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [site] = await sql<SiteRow[]>`${siteSelect()} where s.id = ${id}`;
  if (!site) notFound();
  const arrs = await sql<Arr[]>`
    select a.id, i.name, coalesce(a.col_no, i.col_no) as col_no, coalesce(a.row_no, i.row_no) as row_no, a.status, a.due_date, a.memo, i.billing, a.manual,
      to_char(a.done_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD HH24:MI') as done_at, du.name as done_by_name
    from arrangements a join arrangement_items i on i.id = a.item_id left join users du on du.id = a.done_by
    where a.site_id = ${id} and not a.hidden order by 4, 3`;
  const events = await getEvents(u, "1900-01-01", "2999-12-31", { siteId: id });
  const today = getToday();
  const editable = canEdit(u);
  const siteTitle = [site.contractor_name, site.name].filter(Boolean).join(" ");

  return (
    <>
      <div className="head-row">
        <h1>
          <small className="muted">{site.code}　{site.branch}</small> {site.name}
          <span className={`badge st-${site.status}`}>{site.status}</span>
        </h1>
        <Link href="/sites">← 現場一覧</Link>
      </div>
      <p className="summary">
        {site.contractor_name}{site.contractor_person && `（${site.contractor_person}）`}　
        {site.event_category} {mdw(site.start_date)}〜{mdw(site.end_date)}　施工日数 {site.days}日　
        {site.method_name} {site.spec}　
        手配 <b>{site.done_count}/{site.total_count}</b> 完了
      </p>

      {/* 左：基本情報　右：手配チェック・関連予定（上下） */}
      <div className="cols site-cols">
        <section className="card">
          <h2>基本情報</h2>
          <SiteForm site={site} readOnly={!editable} billingOk={canBilling(u)}
            extra={isAdmin(u) && <button className="btn danger" form="delete-site">現場を削除</button>} />
          {/* 現場削除のフォーム（ボタンは保存の右に置き、form 属性でこのフォームを送信） */}
          {isAdmin(u) && (
            <ActionForm id="delete-site" action={deleteSite} confirm="この現場と関連する手配・予定をすべて削除します。よろしいですか？">
              <input type="hidden" name="id" value={id} />
            </ActionForm>
          )}
          <p className="meta">最終更新：{dateTimeJa(site.updated_at)}</p>
        </section>
        <div className="site-side">
          <section className="card">
            <div className="head-row">
              <h2>手配チェック</h2>
              {editable && site.method_id && (
                <ActionForm action={applyMethodItems} className="inline-form"
                  confirm={`「${site.method_name}」の工法別手配から手配項目を登録します。作業済み・メモありの項目は残ります。よろしいですか？`}>
                  <input type="hidden" name="id" value={id} />
                  <button className="btn small">工法別手配から登録</button>
                </ActionForm>
              )}
            </div>
            <ArrangementGrid items={arrs} siteId={id} siteTitle={siteTitle} today={today} editable={editable}
              billingOk={canBilling(u)} />
          </section>
          <section className="card">
            <div className="head-row">
              <h2>関連予定</h2>
              {editable && <Link className="btn small" href={`/events/new?site=${id}&title=${encodeURIComponent(siteTitle)}&back=${encodeURIComponent(`/sites/${id}`)}`}>＋予定</Link>}
            </div>
            {events.length === 0 && <p className="muted">予定はありません</p>}
            <ul className="simple">
              {events.map((e) => (
                <li key={e.id} className={e.cancelled ? "cancelled" : ""}>
                  <span className="chip" style={{ background: CATEGORY_STYLE[e.category].bg, color: CATEGORY_STYLE[e.category].fg }}>{e.category}</span>
                  <Link href={`/events/${e.id}`}>
                    {mdw(e.start)}{e.end !== e.start && `〜${mdw(e.end)}`} {e.time} {e.title}
                  </Link>
                  {e.cancelled && <span className="badge red">中止</span>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
