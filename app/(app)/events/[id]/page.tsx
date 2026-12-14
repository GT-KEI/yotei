import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "@/lib/db";
import { canEdit, isAdmin, requireUser } from "@/lib/auth";
import { dateTimeJa } from "@/lib/dates";
import { deleteEvent, setEventStatus } from "@/app/actions/events";
import { ActionForm } from "@/components/ActionForm";
import { EventForm, type EventValues } from "@/components/EventForm";

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [ev] = await sql<(EventValues & { id: number; status: string; created_by: number | null; creator: string | null;
    updater: string | null; updated_at: Date; site_code: string | null })[]>`
    select e.*, cu.name as creator, uu.name as updater, s.code as site_code,
      coalesce((select array_agg(user_id) from event_assignees where event_id = e.id), '{}') as assignees
    from events e left join users cu on cu.id = e.created_by left join users uu on uu.id = e.updated_by
    left join sites s on s.id = e.site_id where e.id = ${id}`;
  if (!ev) notFound();
  if (ev.visibility === "private" && ev.created_by !== u.id) {
    return <div className="card narrow"><h1>不在</h1><p>{ev.creator} さんの非公開の予定です。</p><Link href="/">戻る</Link></div>;
  }
  const editable = canEdit(u);
  const canDelete = !ev.is_site_main && (isAdmin(u) || (ev.visibility === "private" && ev.created_by === u.id));
  const cancelled = ev.status === "中止";

  return (
    <div className="card narrow">
      <div className="head-row">
        <h1>予定 {cancelled && <span className="badge red">中止</span>}</h1>
        <Link href={`/?date=${ev.start_date}`}>スケジュールへ</Link>
      </div>
      {ev.site_id && <p>関連現場：<Link href={`/sites/${ev.site_id}`}>{ev.site_code} を開く</Link></p>}
      <EventForm ev={ev} readOnly={!editable} />
      {editable && (
        <div className="actions">
          <ActionForm action={setEventStatus} confirm={cancelled ? undefined : "この予定を「中止」にしますか？（履歴は残ります）"}>
            <input type="hidden" name="id" value={ev.id} />
            <input type="hidden" name="status" value={cancelled ? "有効" : "中止"} />
            {!ev.is_site_main && <button className="btn">{cancelled ? "中止を取り消す" : "中止にする"}</button>}
          </ActionForm>
          {canDelete && (
            <ActionForm action={deleteEvent} confirm="この予定を完全に削除しますか？">
              <input type="hidden" name="id" value={ev.id} />
              <button className="btn danger">削除</button>
            </ActionForm>
          )}
        </div>
      )}
      <p className="meta">登録：{ev.creator ?? "-"}　最終更新：{ev.updater ?? "-"}（{dateTimeJa(ev.updated_at)}）</p>
    </div>
  );
}
