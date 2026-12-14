import { sql } from "@/lib/db";
import { canEdit, requireUser } from "@/lib/auth";
import { today as getToday } from "@/lib/dates";
import { TodoList, type Todo } from "@/components/TodoList";

export default async function TodosPage() {
  const u = await requireUser();
  const todos = await sql<Todo[]>`
    select t.id, t.content, t.due_date, t.done, t.category, cu.name as creator, du.name as done_by_name
    from todos t left join users cu on cu.id = t.created_by left join users du on du.id = t.done_by
    where (t.category <> '個人' or t.created_by = ${u.id})
      and (not t.done or t.done_at > now() - interval '30 days')
    order by t.done, t.due_date nulls last, t.id`;

  return (
    <>
      <div className="toolbar"><h1 className="title">ToDoリスト</h1></div>
      <TodoList todos={todos} today={getToday()} editable={canEdit(u)} />
    </>
  );
}
