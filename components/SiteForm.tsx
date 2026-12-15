import { sql } from "@/lib/db";
import { BRANCHES, CUTOFFS, SITE_EVENT_CATEGORIES, SITE_STATUSES, SLOT_COLS, SLOT_COUNT, SLOT_ROWS } from "@/lib/constants";
import { saveSite } from "@/app/actions/sites";
import { ActionForm } from "./ActionForm";
import { SiteDateFields } from "./SiteDateFields";
import { MethodField, type MethodOption } from "./MethodField";

export type SiteValues = {
  id?: number; branch: string; name: string; contractor: string; contractor_person: string; method_id: number | null;
  spec: string; start_date: string; days: number; end_date: string; end_date_manual: boolean;
  billing_cutoff: string; notes: string; status: string; event_category: string;
};

export async function SiteForm({ site, readOnly, billingOk, extra }: {
  site: SiteValues; readOnly?: boolean; billingOk: boolean;
  extra?: React.ReactNode; // 保存ボタンの右に並べるもの（現場削除など）
}) {
  // 入力候補：過去に入力した取引先名
  const contractors = await sql<{ name: string }[]>`
    select contractor as name from sites where contractor <> '' group by contractor order by max(updated_at) desc limit 200`;
  const methodRows = await sql<{ id: number; name: string }[]>`
    select id, name from methods where active or id = ${site.method_id} order by sort, id`;
  const links = await sql<{ method_id: number; name: string; col_no: number; row_no: number }[]>`
    select mi.method_id, i.name, mi.col_no, mi.row_no from method_items mi join arrangement_items i on i.id = mi.item_id
    where i.active`;
  const methods: MethodOption[] = methodRows.map((m) => {
    const slots = Array<string>(SLOT_COUNT).fill("");
    for (const l of links) if (l.method_id === m.id && l.row_no <= SLOT_ROWS) slots[(l.row_no - 1) * SLOT_COLS + (l.col_no - 1)] = l.name;
    return { ...m, slots };
  });
  return (
    <ActionForm action={saveSite} className="form">
      <fieldset disabled={readOnly} className="plain">
        {site.id && <input type="hidden" name="id" value={site.id} />}
        <div className="row">
          <label>現場分類 *
            <select name="branch" defaultValue={site.branch} required>{BRANCHES.map((b) => <option key={b}>{b}</option>)}</select>
          </label>
          <label className="grow">現場名 *<input name="name" defaultValue={site.name} required placeholder="〇〇様邸" /></label>
          <label>状態 *
            <select name="status" defaultValue={site.status}>{SITE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
        </div>
        <div className="row tight">
          <label className="grow">取引先 *
            <input name="contractor" defaultValue={site.contractor} required list="contractor-list" placeholder="〇〇建設" />
            <datalist id="contractor-list">
              {contractors.map((c) => <option key={c.name} value={c.name} />)}
            </datalist>
          </label>
          <label className="grow">取引先担当者<input name="contractor_person" defaultValue={site.contractor_person} /></label>
          <label>請求締日
            <select name="billing_cutoff" defaultValue={site.billing_cutoff} disabled={!billingOk && !readOnly}>
              <option value="">未定</option>
              {CUTOFFS.map((c) => <option key={c}>{c}</option>)}
            </select>
            {!billingOk && <input type="hidden" name="billing_cutoff" value={site.billing_cutoff} />}
          </label>
        </div>
        <div className="row">
          <label className="grow">仕様・数量等<input name="spec" defaultValue={site.spec} placeholder="φ600 5.5m×60本" /></label>
        </div>
        <div className="row">
          <SiteDateFields start={site.start_date} end={site.end_date} days={site.days} />
        </div>
        <div className="row">
          <label>スケジュール区分 *
            <select name="event_category" defaultValue={site.event_category} title="スケジュールに表示する予定の区分">
              {SITE_EVENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <MethodField methods={methods} value={site.method_id} isNew={!site.id} />
        </div>
        <label>備考<textarea name="notes" rows={4} defaultValue={site.notes} placeholder="立会い時刻、試験日程、給水方法など（日程未定の場合は「日程未確定」）" /></label>
        <p className="hint">完了日は開始日を変えると同じ日数だけずれます（施工日数とは連動しません）。保存すると、スケジュールの予定（施工または調査）も更新されます。</p>
        {(!readOnly || extra) && (
          <div className="btns">
            {!readOnly && <button className="btn primary">保存</button>}
            {extra}
          </div>
        )}
      </fieldset>
    </ActionForm>
  );
}
