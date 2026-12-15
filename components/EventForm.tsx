import { sql } from "@/lib/db";
import { CATEGORIES } from "@/lib/constants";
import { saveEvent } from "@/app/actions/events";
import { ActionForm } from "./ActionForm";

export type EventValues = {
  id?: number; start_date: string; end_date: string; start_time: string; category: string; title: string;
  site_id: number | null; visibility: string; notes: string; is_site_main?: boolean; assignees: number[];
};

export async function EventForm({ ev, back, readOnly }: { ev: EventValues; back?: string; readOnly?: boolean }) {
  const users = await sql<{ id: number; name: string }[]>`select id, name from users where active order by id`;
  const sites = await sql<{ id: number; code: string; name: string }[]>`
    select id, code, name from sites where status <> '完了' or id = ${ev.site_id}
    order by start_date desc`;
  return (
    <ActionForm action={saveEvent} className="form">
      <fieldset disabled={readOnly} className="plain">
        {ev.id && <input type="hidden" name="id" value={ev.id} />}
        {back && <input type="hidden" name="back" value={back} />}
        <div className="row">
          <label>開始日 *<input type="date" name="start_date" defaultValue={ev.start_date} required /></label>
          <label>完了日<input type="date" name="end_date" defaultValue={ev.end_date} /></label>
          <label>開始時刻<input name="start_time" defaultValue={ev.start_time} placeholder="例：AM8:30～（終日は空欄）" /></label>
        </div>
        <div className="row">
          <label>区分 *
            {ev.is_site_main ? (
              <input value={`${ev.category}（現場と連動）`} title="区分は現場の基本情報で変更します" disabled />
            ) : (
              <select name="category" defaultValue={ev.category} required>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            )}
          </label>
          <label className="grow">内容 *
            <input name="title" defaultValue={ev.title} required placeholder="例：〇〇建設 △△様邸 土採取 AM10:00～" />
          </label>
        </div>
        <div className="row">
          <label className="grow">関連現場
            {ev.is_site_main ? (
              <input value={sites.find((s) => s.id === ev.site_id)?.name ?? ""} disabled />
            ) : (
              <select name="site_id" defaultValue={ev.site_id ?? ""}>
                <option value="">（なし）</option>
                {sites.map((s) => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}
              </select>
            )}
          </label>
          <label>公開範囲
            <select name="visibility" defaultValue={ev.visibility}>
              <option value="all">全員</option>
              <option value="private">自分のみ（他の人には「不在」と表示）</option>
            </select>
          </label>
        </div>
        <div className="field">
          <span className="label">担当者</span>
          <div className="checks">
            {users.map((u) => (
              <label key={u.id} className="check">
                <input type="checkbox" name="assignees" value={u.id} defaultChecked={ev.assignees.includes(u.id)} />
                {u.name}
              </label>
            ))}
          </div>
        </div>
        <label>メモ<textarea name="notes" defaultValue={ev.notes} rows={3} /></label>
        {ev.is_site_main && <p className="hint">この予定の日付を変えると、現場の開始日・完了日も同じに更新されます。</p>}
        {!readOnly && <button className="btn primary">保存</button>}
      </fieldset>
    </ActionForm>
  );
}
