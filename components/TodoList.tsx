"use client";
import { useOptimistic, useState, useTransition } from "react";
import { deleteDoneTodos, deleteTodo, saveTodo, toggleTodo } from "@/app/actions/todos";
import { mdw } from "@/lib/dates";
import { TODO_CATEGORIES } from "@/lib/constants";

const ALL = "全て";

export type Todo = {
  id: number; content: string; due_date: string | null; done: boolean; category: string;
  creator: string | null; done_by_name: string | null;
};

export function TodoList({ todos, today, editable }: { todos: Todo[]; today: string; editable: boolean }) {
  const [, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [tab, setTab] = useState<string>(ALL);
  const [view, patch] = useOptimistic(todos, (state: Todo[], p: { id: number; done?: boolean; remove?: boolean }) =>
    p.remove ? state.filter((t) => t.id !== p.id) : state.map((t) => (t.id === p.id ? { ...t, done: !!p.done } : t)));

  const call = (action: (fd: FormData) => Promise<{ error?: string } | void>, fields: Record<string, string>,
    optimistic?: { id: number; done?: boolean; remove?: boolean }, after?: () => void) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    start(async () => {
      if (optimistic) patch(optimistic);
      const r = await action(fd);
      setError(r?.error ?? "");
      if (!r?.error) after?.();
    });
  };

  const inTab = tab === ALL ? view : view.filter((t) => t.category === tab);
  const open = inTab.filter((t) => !t.done);
  const done = inTab.filter((t) => t.done);
  const openCount = (c: string) => view.filter((t) => (c === ALL || t.category === c) && !t.done).length;
  const weekLater = new Date(Date.parse(today + "T00:00:00Z") + 7 * 86400000).toISOString().slice(0, 10);

  const row = (t: Todo) => {
    const overdue = !t.done && t.due_date && t.due_date < today;
    const soon = !t.done && !overdue && t.due_date && t.due_date <= weekLater;
    if (editing === t.id) {
      return (
        <li key={t.id} className="todo editing">
          <form
            className="todo-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              call(saveTodo, { id: String(t.id), content: String(f.get("content") ?? ""), due_date: String(f.get("due_date") ?? ""),
                category: String(f.get("category") ?? t.category) },
                undefined, () => setEditing(null));
            }}
          >
            <input name="content" defaultValue={t.content} required autoFocus aria-label="ToDoの内容" />
            <input type="date" name="due_date" defaultValue={t.due_date ?? ""} aria-label="期限" />
            <select name="category" defaultValue={t.category} aria-label="区分">
              {TODO_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <button className="btn primary small">保存</button>
            <button type="button" className="btn small" onClick={() => setEditing(null)}>取消</button>
          </form>
        </li>
      );
    }
    return (
      <li key={t.id} className={`todo ${t.done ? "done" : ""} ${overdue ? "overdue" : ""} ${soon ? "soon" : ""}`}>
        <input
          type="checkbox"
          checked={t.done}
          disabled={!editable}
          aria-label={`「${t.content}」を完了にする`}
          onChange={(e) => call(toggleTodo, { id: String(t.id), done: e.target.checked ? "1" : "0" }, { id: t.id, done: e.target.checked })}
        />
        {tab === ALL && <span className="todo-cat">{t.category}</span>}
        <span className="todo-text">{t.content}</span>
        {t.due_date && <span className="todo-due">{overdue ? "期限切れ " : ""}{mdw(t.due_date)}</span>}
        <small className="muted">{t.done ? `完了：${t.done_by_name ?? ""}` : t.creator}</small>
        {editable && (
          <span className="todo-ops">
            <button type="button" className="link" onClick={() => setEditing(t.id)}>編集</button>
            <button
              type="button"
              className="link danger"
              onClick={() => confirm(`「${t.content}」を削除しますか？`) && call(deleteTodo, { id: String(t.id) }, { id: t.id, remove: true })}
            >削除</button>
          </span>
        )}
      </li>
    );
  };

  return (
    <section className="card todos">
      <div className="head-row">
        <span />
        {done.length > 0 && (
          <span className="todo-done-ops">
            <button type="button" className="link" onClick={() => setShowDone(!showDone)}>
              {showDone ? "完了を隠す" : `完了を表示（${done.length}件）`}
            </button>
            {editable && (
              <button
                type="button"
                className="btn small danger"
                onClick={() => {
                  if (!confirm(`${tab === ALL ? "すべての区分" : `「${tab}」`}の完了したToDoをすべて削除しますか？（元に戻せません）`)) return;
                  const fd = new FormData();
                  fd.set("category", tab);
                  start(async () => {
                    const r = await deleteDoneTodos(fd);
                    setError(r?.error ?? "");
                    setNotice(r?.ok ?? "");
                    if (!r?.error) setShowDone(false);
                  });
                }}
              >完了を全削除</button>
            )}
          </span>
        )}
      </div>
      <div className="tabs todo-tabs">
        {[ALL, ...TODO_CATEGORIES].map((c) => (
          <button key={c} type="button" className={c === tab ? "active" : ""} onClick={() => { setTab(c); setEditing(null); setNotice(""); }}>
            {c}{openCount(c) > 0 && <span className="count">{openCount(c)}</span>}
          </button>
        ))}
      </div>
      {tab === "個人" && <p className="hint">「個人」のToDoは本人にだけ表示されます。</p>}
      {error && <p className="msg error">{error}</p>}
      {notice && <p className="msg ok">{notice}</p>}
      {editable && (
        <form
          className="todo-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            call(saveTodo, { content: String(f.get("content") ?? ""), due_date: String(f.get("due_date") ?? ""),
              category: tab === ALL ? String(f.get("category") ?? TODO_CATEGORIES[0]) : tab },
              undefined, () => form.reset());
          }}
        >
          {tab === ALL && (
            <select name="category" aria-label="追加するToDoの区分" defaultValue={TODO_CATEGORIES[0]}>
              {TODO_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
          <input name="content" placeholder={tab === ALL ? "＋ToDoを追加" : `＋「${tab}」のToDoを追加`} required aria-label="追加するToDo" />
          <input type="date" name="due_date" aria-label="追加するToDoの期限" title="期限（任意）" />
          <button className="btn primary small">追加</button>
        </form>
      )}
      <ul className="todo-list">
        {open.map(row)}
        {open.length === 0 && <li className="muted todo-empty">未完了のToDoはありません</li>}
        {showDone && done.map(row)}
      </ul>
    </section>
  );
}
