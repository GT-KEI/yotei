"use client";
import { useState } from "react";

export type MethodOption = { id: number; name: string; slots: string[] }; // slots: 1行目の1〜4列、2行目…の順に16個

/** 工法の選択と、選んだ工法の手配項目（工法別手配の16枠）のプレビュー */
export function MethodField({ methods, value, isNew }: { methods: MethodOption[]; value: number | null; isNew: boolean }) {
  const [id, setId] = useState(value ? String(value) : "");
  const m = methods.find((x) => String(x.id) === id);
  const changed = !isNew && id !== (value ? String(value) : "");
  return (
    <>
      <label>工法
        <select name="method_id" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">（未定）</option>
          {methods.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      <div className="method-preview">
        {m ? (
          <>
            <div className="method-preview-head">
              「{m.name}」の手配項目（工法別手配）
              <span className="muted">
                {isNew ? "保存すると、この手配項目が現場に登録されます" :
                  changed ? "保存すると、この手配項目に入れ替わります（作業済み・メモありの項目は残ります）" : ""}
              </span>
            </div>
            <div className="method-preview-grid">
              {m.slots.map((s, i) => <span key={i} className={s ? "" : "empty"}>{s || "－"}</span>)}
            </div>
          </>
        ) : (
          <div className="method-preview-head muted">工法が未定のため、手配項目は登録されません。工法を選ぶと、その工法の手配項目（工法別手配）が登録されます。</div>
        )}
      </div>
    </>
  );
}
