"use client";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { addSiteArrangement, removeSiteArrangement, renameSiteArrangement, updateArrangement } from "@/app/actions/sites";
import { md } from "@/lib/dates";
import { SLOT_ROWS } from "@/lib/constants";

export type Arr = {
  id: number; name: string; col_no: number; row_no: number; status: string; due_date: string | null;
  memo: string; billing: boolean; manual: boolean; done_at: string | null; done_by_name: string | null;
};

const CATEGORY_BY_ITEM: Record<string, string> = {
  土採取: "土採取", 室内配合試験: "調査", 六価クロム抽出試験: "調査", 固化材注文: "手配", 水手配: "手配",
  自社施工手配: "手配", ワキタ手配: "手配",
};

export function ArrangementGrid({ items, siteId, siteTitle, today, editable, billingOk }: {
  items: Arr[]; siteId: number; siteTitle: string; today: string; editable: boolean; billingOk: boolean;
}) {
  const [, start] = useTransition();
  const [view, patch] = useOptimistic(items, (state: Arr[], p: { id: number; field: string; value: string }) =>
    state.map((a) => {
      if (a.id !== p.id) return a;
      const next = { ...a, [p.field]: p.value };
      if (p.field === "status" && p.value === "未着手") next.due_date = null; // 未着手は期限なし
      return next;
    }));
  const [error, setError] = useState("");
  const rows = Math.max(SLOT_ROWS, ...items.map((i) => i.row_no));

  function run(action: (fd: FormData) => Promise<{ error?: string } | void>, fields: Record<string, string | number>) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, String(v));
    start(async () => {
      const r = await action(fd);
      setError(r?.error ?? "");
    });
  }
  const used = new Set(view.map((a) => `${a.col_no}-${a.row_no}`));
  const empties = Array.from({ length: rows }, (_, r) => [1, 2, 3, 4].map((c) => ({ col: c, row: r + 1 })))
    .flat().filter((p) => !used.has(`${p.col}-${p.row}`));

  function update(id: number, field: string, value: string) {
    const fd = new FormData();
    fd.set("id", String(id));
    fd.set(field, value);
    start(async () => {
      patch({ id, field, value });
      const r = await updateArrangement(fd);
      setError(r?.error ?? "");
    });
  }

  return (
    <div>
      {error && <p className="msg error">{error}</p>}
      <div className="arr-grid" style={{ gridTemplateRows: `repeat(${rows}, auto)` }}>
        {view.map((a) => {
          const locked = !editable || (a.billing && !billingOk);
          const overdue = a.due_date && a.due_date < today && (a.status === "未着手" || a.status === "対応中");
          const cat = CATEGORY_BY_ITEM[a.name] ?? "手配";
          return (
            <div
              key={a.id}
              className={`arr s-${a.status} ${overdue ? "overdue" : ""}`}
              style={{ gridColumn: a.col_no, gridRow: a.row_no }}
            >
              <div className="arr-title">
                <input
                  type="checkbox"
                  aria-label={`「${a.name}」を完了にする`}
                  checked={a.status === "完了"}
                  disabled={locked || a.status === "対象外"}
                  onChange={(e) => update(a.id, "status", e.target.checked ? "完了" : "未着手")}
                />
                {locked ? (
                  <span>{a.name}</span>
                ) : (
                  <input
                    key={a.name}
                    className="arr-name"
                    defaultValue={a.name}
                    aria-label="手配項目名"
                    title="クリックして手配項目名を修正"
                    onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (!v) e.target.value = a.name;
                      else if (v !== a.name) {
                        const input = e.target;
                        const fd = new FormData();
                        fd.set("id", String(a.id));
                        fd.set("name", v);
                        start(async () => {
                          const r = await renameSiteArrangement(fd);
                          setError(r?.error ?? "");
                          if (r?.error) input.value = a.name; // 失敗したら元の名前に戻す
                        });
                      }
                    }}
                  />
                )}
                {a.billing && <span title="請求関連">￥</span>}
                {a.manual && <span className="arr-tag" title="この現場で追加・変更した項目">現場</span>}
              </div>
              {editable && !locked && (
                <button
                  type="button"
                  className="arr-remove"
                  title="この現場から外す"
                  aria-label={`「${a.name}」をこの現場から外す`}
                  onClick={() => confirm(`「${a.name}」をこの現場から外しますか？`) && run(removeSiteArrangement, { id: a.id })}
                >×</button>
              )}
              <div className="arr-line">
                <select value={a.status} disabled={locked} onChange={(e) => update(a.id, "status", e.target.value)}>
                  {["未着手", "対応中", "完了", "対象外"].map((s) => <option key={s}>{s}</option>)}
                </select>
                <input
                  key={`${a.status}-${a.due_date ?? ""}`}
                  type="date"
                  defaultValue={a.status === "未着手" ? "" : (a.due_date ?? "")}
                  disabled={locked || a.status === "未着手"}
                  title={a.status === "未着手" ? "未着手のときは期限なし（対応中にすると入力できます）" : "期限"}
                  onBlur={(e) => e.target.value !== (a.due_date ?? "") && update(a.id, "due_date", e.target.value)}
                />
              </div>
              {a.status === "完了" && a.done_at && (
                <div className="arr-done">✓ {md(a.done_at.slice(0, 10))} {a.done_by_name}</div>
              )}
              {overdue && <div className="arr-over">期限切れ（{md(a.due_date!)}）</div>}
              <input
                className="arr-memo"
                placeholder="メモ"
                defaultValue={a.memo}
                disabled={locked}
                onBlur={(e) => e.target.value !== a.memo && update(a.id, "memo", e.target.value)}
              />
              {editable && a.status !== "対象外" && (
                <Link
                  className="arr-add"
                  href={`/events/new?site=${siteId}&category=${encodeURIComponent(cat)}&title=${encodeURIComponent(
                    `${siteTitle} ${a.name}`,
                  )}&date=${a.due_date ?? today}&back=${encodeURIComponent(`/sites/${siteId}`)}`}
                >
                  ＋予定に追加
                </Link>
              )}
            </div>
          );
        })}
        {editable && empties.map((p) => (
          <form
            key={`e${p.col}-${p.row}`}
            className="arr arr-empty"
            style={{ gridColumn: p.col, gridRow: p.row }}
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.elements.namedItem("name") as HTMLInputElement;
              if (!input.value.trim()) return;
              run(addSiteArrangement, { site_id: siteId, name: input.value.trim(), col_no: p.col, row_no: p.row });
              input.value = "";
            }}
          >
            <input name="name" placeholder="＋手配項目を入力" aria-label={`${p.col}列${p.row}行に手配項目を追加`} />
            <button className="btn small">追加</button>
          </form>
        ))}
      </div>
    </div>
  );
}
