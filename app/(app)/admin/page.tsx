import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { isAdmin, requireUser } from "@/lib/auth";
import { ROLES, SLOT_COLS, SLOT_ROWS } from "@/lib/constants";
import { dateTimeJa } from "@/lib/dates";
import { saveMethodItems, saveUser } from "@/app/actions/admin";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";

const TABS = { methodItems: "工法別手配", users: "利用者", logs: "操作履歴" } as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser();
  if (!isAdmin(u)) redirect("/");
  const sp = await searchParams;
  const tab = (sp.tab in TABS ? sp.tab : "methodItems") as keyof typeof TABS;

  return (
    <>
      <div className="toolbar"><h1 className="title">マスタ管理</h1></div>
      <div className="tabs">
        {Object.entries(TABS).map(([k, l]) => (
          <Link key={k} href={`/admin?tab=${k}`} className={k === tab ? "active" : ""}>{l}</Link>
        ))}
      </div>
      {tab === "methodItems" && <MethodItems />}
      {tab === "users" && <Users />}
      {tab === "logs" && <Logs />}
    </>
  );
}

async function MethodItems() {
  const methods = await sql<{ id: number; name: string; sort: number }[]>`
    select id, name, sort from methods order by sort, id`;
  const links = await sql<{ method_id: number; name: string; col_no: number; row_no: number }[]>`
    select mi.method_id, i.name, mi.col_no, mi.row_no from method_items mi join arrangement_items i on i.id = mi.item_id`;
  const defaults = await sql<{ name: string; col_no: number; row_no: number }[]>`
    select name, col_no, row_no from arrangement_items where active and row_no <= ${SLOT_ROWS}`;
  const slotMap = new Map(links.map((l) => [`${l.method_id}_${l.col_no}_${l.row_no}`, l.name]));
  const defMap = new Map(defaults.map((d) => [`${d.col_no}_${d.row_no}`, d.name]));
  const Slots = ({ k, value }: { k: string; value: (col: number, row: number) => string }) => (
    <div className="slots">
      {Array.from({ length: SLOT_ROWS }, (_, r) => r + 1).flatMap((row) => Array.from({ length: SLOT_COLS }, (_, c) => c + 1).map((col) => (
        <input key={`${col}_${row}`} name={`it_${k}_${col}_${row}`} defaultValue={value(col, row)}
          style={{ gridColumn: col, gridRow: row }} aria-label={`${k}：${col}列${row}行`} />
      )))}
    </div>
  );
  return (
    <section className="card">
      <h2>工法別手配</h2>
      <p className="hint">
        工法ごとに手配項目を16枠（4列×4行、現場画面の並びと同じ）に入力します。空欄の枠は使いません。現場で工法を選ぶと、その工法の手配項目が登録されます。
        手配の期限は、現場で「対応中」にしてから入力します（未着手は空欄）。
        保存すると進行中の現場にも反映されます（外した項目は「未着手・メモなし」のものだけ削除し、作業済みの記録は残します）。
        「複写」を押すと、その工法の手配項目を写した新しい工法「〇〇（複写）」が一番下にでき、名前を直して使えます。現場で使っていない工法は「削除」できます（複写・削除は保存を押さなくてもすぐ反映。先に他の変更を保存してください）。
      </p>
      <ActionForm action={saveMethodItems}>
        {/* Enter キーで送信したときは「保存」扱いにする（複写・削除ボタンより先に置く） */}
        <button type="submit" className="default-submit" tabIndex={-1} aria-hidden="true">保存</button>
        <div className="table-wrap">
          <table className="table method-items">
            <thead>
              <tr><th>並び順</th><th>工法</th><th>手配項目（16枠）</th><th></th></tr>
            </thead>
            <tbody>
              {methods.map((m) => (
                <tr key={m.id}>
                  <td><input type="number" name={`sort_${m.id}`} defaultValue={m.sort} className="num" aria-label="並び順" /></td>
                  <td><input name={`name_${m.id}`} defaultValue={m.name} required aria-label="工法名" /></td>
                  <td><Slots k={String(m.id)} value={(c, r) => slotMap.get(`${m.id}_${c}_${r}`) ?? ""} /></td>
                  <td className="nowrap"><button className="btn small" name="copy_method" value={m.id}
                    title="この工法の手配項目を写した新しい工法を作る">複写</button>{" "}
                    <ConfirmButton className="btn small danger" name="delete_method" value={m.id}
                    message={`「${m.name}」を削除しますか？（工法別手配も削除されます）`}>削除</ConfirmButton></td>
                </tr>
              ))}
              <tr className="new-row">
                <td><input type="number" name="sort_new" className="num" aria-label="並び順（新規）" /></td>
                <td><input name="name_new" placeholder="＋工法を追加" aria-label="追加する工法名" /></td>
                <td><Slots k="new" value={(c, r) => defMap.get(`${c}_${r}`) ?? ""} /></td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p><button className="btn primary">保存</button></p>
      </ActionForm>
    </section>
  );
}

async function Users() {
  const rows = await sql<{ id: number; login_id: string; name: string; role: string; active: boolean }[]>`
    select id, login_id, name, role, active from users order by active desc, id`;
  const roleSelect = (v?: string) => (
    <select name="role" defaultValue={v ?? "user"}>
      {Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
  return (
    <section className="card">
      <h2>利用者</h2>
      <p className="hint">IDの共用はしないでください。退職者は「有効」を外すと、すぐにログインできなくなります。</p>
      {rows.map((r) => (
        <ActionForm key={r.id} action={saveUser} className={`inline ${r.active ? "" : "inactive"}`}>
          <input type="hidden" name="id" value={r.id} />
          <code>{r.login_id}</code>
          <input name="name" defaultValue={r.name} required />
          {roleSelect(r.role)}
          <label className="check"><input type="checkbox" name="active" defaultChecked={r.active} />有効</label>
          <input type="password" name="password" placeholder="新パスワード（変更時のみ）" autoComplete="new-password" />
          <button className="btn small">保存</button>
        </ActionForm>
      ))}
      <h3>利用者を追加</h3>
      <ActionForm action={saveUser} className="inline" resetOnOk>
        <input name="login_id" placeholder="ログインID" required />
        <input name="name" placeholder="氏名" required />
        {roleSelect()}
        <input type="password" name="password" placeholder="初期パスワード（8文字以上）" required minLength={8} autoComplete="new-password" />
        <button className="btn primary small">追加</button>
      </ActionForm>
    </section>
  );
}

async function Logs() {
  const rows = await sql<{ id: number; at: Date; name: string | null; action: string; entity: string;
    entity_id: number | null; detail: Record<string, unknown> | null }[]>`
    select l.*, u.name from audit_logs l left join users u on u.id = l.user_id order by l.at desc limit 300`;
  return (
    <section className="card">
      <h2>操作履歴（最新300件）</h2>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>日時</th><th>操作者</th><th>操作</th><th>対象</th><th>内容</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="nowrap">{dateTimeJa(r.at)}</td>
                <td>{r.name}</td>
                <td>{r.action}</td>
                <td>{r.entity_id ? (r.entity === "sites" ? <Link href={`/sites/${r.entity_id}`}>現場 #{r.entity_id}</Link>
                  : r.entity === "events" ? <Link href={`/events/${r.entity_id}`}>予定 #{r.entity_id}</Link> : `${r.entity} #${r.entity_id}`) : r.entity}</td>
                <td><small>{r.detail ? Object.entries(r.detail).map(([k, v]) => `${k}: ${String(v)}`).join("、") : ""}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
