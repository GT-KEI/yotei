"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { audit, canBilling, requireAdmin, requireEditor } from "@/lib/auth";
import { isDate } from "@/lib/dates";
import { ARR_STATUSES, BRANCHES, CUTOFFS, SITE_EVENT_CATEGORIES, SITE_STATUSES, SLOT_COLS, SLOT_ROWS } from "@/lib/constants";
import { errorMessage, int, oneOf, str, type ActionResult } from "@/lib/form";
import { nextSiteCode, syncArrangements, recalcDueDates, syncSiteEvent } from "@/lib/sites";

export async function saveSite(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const name = str(fd, "name");
  const contractor = str(fd, "contractor");
  const start = str(fd, "start_date");
  const days = int(fd, "days");
  const status = oneOf(str(fd, "status"), SITE_STATUSES) ?? "準備中";
  const branch = oneOf(str(fd, "branch"), BRANCHES);
  if (!branch) return { error: "現場分類を選択してください" };
  const cutoff = oneOf(str(fd, "billing_cutoff"), CUTOFFS) ?? "";
  const endInput = str(fd, "end_date");

  if (!name) return { error: "現場名を入力してください" };
  if (!contractor) return { error: "取引先を入力してください" };
  if (!isDate(start)) return { error: "開始日を入力してください" };
  if (!days || days < 1) return { error: "施工日数は1以上で入力してください" };
  if (endInput && (!isDate(endInput) || endInput < start)) return { error: "完了日は開始日以降の日付にしてください" };
  if (cutoff && !canBilling(u)) {
    // 請求締日は請求関連のため権限が必要（既存値の維持は許可）
    if (id) {
      const [cur] = await sql<{ billing_cutoff: string }[]>`select billing_cutoff from sites where id = ${id}`;
      if (cur?.billing_cutoff !== cutoff) return { error: "請求締日の変更権限がありません" };
    } else return { error: "請求締日の入力権限がありません" };
  }
  const end = endInput || start; // 施工日数とは連動しない
  const values = {
    name,
    contractor,
    contractor_person: str(fd, "contractor_person"),
    method_id: int(fd, "method_id"),
    spec: str(fd, "spec"),
    start_date: start,
    days,
    end_date: end,
    billing_cutoff: cutoff,
    notes: str(fd, "notes"),
    branch,
    status,
    event_category: oneOf(str(fd, "event_category"), SITE_EVENT_CATEGORIES) ?? "施工",
    updated_by: u.id,
  };

  let siteId: number;
  try {
    siteId = await sql.begin(async (tx) => {
      let sid: number;
      if (id) {
        const r = await tx`update sites set ${tx(values)}, updated_at = now() where id = ${id} returning id`;
        if (!r.length) throw new Error("現場が見つかりません");
        sid = id;
      } else {
        const code = await nextSiteCode(tx, start);
        const [r] = await tx<{ id: number }[]>`
          insert into sites ${tx({ ...values, code, created_by: u.id })} returning id`;
        sid = r.id;
      }
      await syncArrangements(tx, sid);
      await recalcDueDates(tx, sid);
      await syncSiteEvent(tx, sid, u.id);
      return sid;
    });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  await audit(u, id ? "現場更新" : "現場登録", "sites", siteId, { name, start, days, status });
  revalidatePath("/", "layout");
  redirect(`/sites/${siteId}`);
}

export async function deleteSite(fd: FormData): Promise<ActionResult> {
  const u = await requireAdmin();
  const id = int(fd, "id");
  const [s] = await sql<{ name: string }[]>`delete from sites where id = ${id} returning name`;
  if (s) await audit(u, "現場削除", "sites", id, { name: s.name });
  revalidatePath("/", "layout");
  redirect("/sites");
}

export async function updateArrangement(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const [a] = await sql<{ site_id: number; billing: boolean; name: string; status: string }[]>`
    select a.site_id, i.billing, i.name, a.status from arrangements a
    join arrangement_items i on i.id = a.item_id where a.id = ${id}`;
  if (!a) return { error: "手配が見つかりません" };
  if (a.billing && !canBilling(u)) return { error: `「${a.name}」は請求関連のため、許可された人だけが変更できます` };

  const status = fd.has("status") ? oneOf(str(fd, "status"), ARR_STATUSES) : null;
  const memo = fd.has("memo") ? str(fd, "memo") : null;
  const due = fd.has("due_date") ? str(fd, "due_date") : null;
  if (due && !isDate(due)) return { error: "期限の日付が正しくありません" };

  const next = status ?? a.status;
  if (due && next === "未着手") return { error: "未着手のときは期限を入力できません" };

  if (status && status !== a.status) {
    await sql`update arrangements set status = ${status},
      due_date = ${status === "未着手" ? null : sql`due_date`},
      done_at = ${status === "完了" ? sql`now()` : null}, done_by = ${status === "完了" ? u.id : null}
      where id = ${id}`;
    await audit(u, `手配「${a.name}」→${status}`, "arrangements", id, { site_id: a.site_id });
  }
  if (memo !== null) await sql`update arrangements set memo = ${memo} where id = ${id}`;
  if (due !== null) await sql`update arrangements set due_date = ${due || null} where id = ${id}`;
  revalidatePath("/", "layout");
}

/** 現場の工法に合わせて、工法別手配（マスタ）から手配項目を登録し直す */
export async function applyMethodItems(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const [s] = await sql<{ name: string }[]>`select name from sites where id = ${id}`;
  if (!s) return { error: "現場が見つかりません" };
  await sql.begin(async (tx) => {
    // 現場で外した工法の項目を戻す
    // （その枠が現場で入力した項目に使われている場合は戻さない）
    await tx`update arrangements a set hidden = false, col_no = coalesce(mi.col_no, i.col_no), row_no = coalesce(mi.row_no, i.row_no)
      from sites s cross join arrangement_items i
      left join method_items mi on mi.method_id = s.method_id and mi.item_id = i.id
      where a.site_id = ${id} and a.hidden and s.id = a.site_id and i.id = a.item_id
        and mi.item_id is not null
        and not exists (select 1 from arrangements b join arrangement_items bi on bi.id = b.item_id
          where b.site_id = a.site_id and not b.hidden
            and coalesce(b.col_no, bi.col_no) = coalesce(mi.col_no, i.col_no)
            and coalesce(b.row_no, bi.row_no) = coalesce(mi.row_no, i.row_no))`;
    await syncArrangements(tx, id!);
    await recalcDueDates(tx, id!);
  });
  await audit(u, "工法別手配から手配登録", "sites", id, { name: s.name });
  revalidatePath("/", "layout");
  return { ok: "工法別手配から手配項目を登録しました" };
}

/** 現場の空いている枠に手配項目を追加（名前で入力。初めての名前は手配項目に追加） */
export async function addSiteArrangement(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const siteId = int(fd, "site_id");
  const name = str(fd, "name");
  const col = int(fd, "col_no");
  const row = int(fd, "row_no");
  if (!name) return { error: "手配項目名を入力してください" };
  if (!col || col < 1 || col > SLOT_COLS || !row || row < 1 || row > SLOT_ROWS) return { error: "枠の位置が正しくありません" };
  try {
    await sql.begin(async (tx) => {
      const [s] = await tx<{ id: number }[]>`select id from sites where id = ${siteId}`;
      if (!s) throw new Error("現場が見つかりません");
      let [item] = await tx<{ id: number; billing: boolean }[]>`select id, billing from arrangement_items where name = ${name}`;
      if (!item) {
        [item] = await tx<{ id: number; billing: boolean }[]>`
          insert into arrangement_items (name, col_no, row_no, offset_days) values (${name}, ${col}, ${row}, 0)
          returning id, billing`;
      } else if (item.billing && !canBilling(u)) {
        throw new Error(`「${name}」は請求関連のため、許可された人だけが追加できます`);
      }
      const [taken] = await tx`select 1 from arrangements a join arrangement_items i on i.id = a.item_id
        where a.site_id = ${siteId} and not a.hidden and a.item_id <> ${item.id}
          and coalesce(a.col_no, i.col_no) = ${col} and coalesce(a.row_no, i.row_no) = ${row}`;
      if (taken) throw new Error("その枠は使われています");
      const [exists] = await tx<{ hidden: boolean }[]>`
        select hidden from arrangements where site_id = ${siteId} and item_id = ${item.id}`;
      if (exists && !exists.hidden) throw new Error(`「${name}」はこの現場に既にあります`);
      await tx`
        insert into arrangements (site_id, item_id, col_no, row_no, manual)
        select s.id, ${item.id}, ${col}, ${row}, true
        from sites s, arrangement_items i where s.id = ${siteId} and i.id = ${item.id}
        on conflict (site_id, item_id) do update set hidden = false, manual = true,
          col_no = excluded.col_no, row_no = excluded.row_no`;
    });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  await audit(u, `手配追加「${name}」`, "sites", siteId);
  revalidatePath("/", "layout");
}

/** 現場から手配項目を外す（現場で追加した項目は削除、工法の項目は非表示にして再追加されないようにする） */
export async function removeSiteArrangement(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const [a] = await sql<{ site_id: number; name: string; manual: boolean; billing: boolean }[]>`
    select a.site_id, i.name, a.manual, i.billing from arrangements a join arrangement_items i on i.id = a.item_id
    where a.id = ${id}`;
  if (!a) return;
  if (a.billing && !canBilling(u)) return { error: `「${a.name}」は請求関連のため、許可された人だけが外せます` };
  if (a.manual) await sql`delete from arrangements where id = ${id}`;
  else await sql`update arrangements set hidden = true where id = ${id}`;
  await audit(u, `手配削除「${a.name}」`, "sites", a.site_id);
  revalidatePath("/", "layout");
}

/** 現場の手配項目名を直接修正（この現場だけ。状態・期限・メモはそのまま） */
export async function renameSiteArrangement(fd: FormData): Promise<ActionResult> {
  const u = await requireEditor();
  const id = int(fd, "id");
  const name = str(fd, "name");
  if (!name) return { error: "手配項目名を入力してください" };
  let oldName = "";
  try {
    await sql.begin(async (tx) => {
      const [a] = await tx<{ site_id: number; item_id: number; manual: boolean; name: string; billing: boolean }[]>`
        select a.site_id, a.item_id, a.manual, i.name, i.billing
        from arrangements a join arrangement_items i on i.id = a.item_id where a.id = ${id}`;
      if (!a) throw new Error("手配が見つかりません");
      oldName = a.name;
      if (a.name === name) return;
      if (a.billing && !canBilling(u)) throw new Error(`「${a.name}」は請求関連のため、許可された人だけが変更できます`);
      let [item] = await tx<{ id: number; billing: boolean }[]>`select id, billing from arrangement_items where name = ${name}`;
      if (!item) {
        [item] = await tx<{ id: number; billing: boolean }[]>`
          insert into arrangement_items (name, col_no, row_no, offset_days)
          select ${name}, coalesce(a.col_no, i.col_no), coalesce(a.row_no, i.row_no), 0
          from arrangements a join arrangement_items i on i.id = a.item_id where a.id = ${id}
          returning id, billing`;
      } else if (item.billing && !canBilling(u)) {
        throw new Error(`「${name}」は請求関連のため、許可された人だけが使えます`);
      }
      const [dup] = await tx<{ hidden: boolean }[]>`
        select hidden from arrangements where site_id = ${a.site_id} and item_id = ${item.id}`;
      if (dup && !dup.hidden) throw new Error(`「${name}」はこの現場に既にあります`);
      if (dup) await tx`delete from arrangements where site_id = ${a.site_id} and item_id = ${item.id}`;
      // 位置を固定したうえで項目を差し替え、この現場で追加した項目扱いにする
      await tx`update arrangements a set item_id = ${item.id}, manual = true,
          col_no = coalesce(a.col_no, i.col_no), row_no = coalesce(a.row_no, i.row_no)
        from arrangement_items i where a.id = ${id} and i.id = ${a.item_id}`;
      // 元が工法の項目なら、外した扱いで残して再追加されないようにする
      if (!a.manual) {
        await tx`insert into arrangements (site_id, item_id, hidden) values (${a.site_id}, ${a.item_id}, true)
          on conflict do nothing`;
      }
    });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  if (oldName !== name) await audit(u, `手配名変更「${oldName}」→「${name}」`, "arrangements", id);
  revalidatePath("/", "layout");
}
