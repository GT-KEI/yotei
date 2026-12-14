import { CATEGORIES, CATEGORY_STYLE, TODO_STYLE } from "@/lib/constants";

export function Legend() {
  return (
    <div className="legend">
      {CATEGORIES.map((c) => (
        <span key={c} className="chip" style={{ background: CATEGORY_STYLE[c].bg, color: CATEGORY_STYLE[c].fg }}>{c}</span>
      ))}
      <span className="chip" style={{ background: TODO_STYLE.bg, color: TODO_STYLE.fg }} title="ToDoリストの項目（期限日に表示）">ToDo</span>
    </div>
  );
}
