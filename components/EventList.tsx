import Link from "next/link";
import { CATEGORY_STYLE, PRIVATE_STYLE, TODO_STYLE } from "@/lib/constants";
import type { CalEvent } from "@/lib/events";
import { mdw, weekday } from "@/lib/dates";
import { holidayName } from "@/lib/holidays";

/** 日付順のリスト表示（スマートフォン・日表示用） */
export function EventList({ days, events, today, showEmpty }: {
  days: string[]; events: CalEvent[]; today: string; showEmpty?: boolean;
}) {
  const rows = days
    .map((d) => ({ d, evs: events.filter((e) => e.start <= d && e.end >= d) }))
    .filter((r) => showEmpty || r.evs.length || r.d === today);
  if (!rows.length) return <p className="muted">予定はありません</p>;
  return (
    <ul className="evlist">
      {rows.map(({ d, evs }) => (
        <li key={d} className={`${d === today ? "today" : ""} ${[0, 6].includes(weekday(d)) || holidayName(d) ? "weekend" : ""}`}>
          <div className="evlist-date">
            <Link href={`/?view=day&date=${d}`}>{mdw(d)}</Link>
            {d === today && <span className="badge">今日</span>}
            {holidayName(d) && <div className="holname">{holidayName(d)}</div>}
          </div>
          <div className="evlist-items">
            {evs.length === 0 && <span className="muted">予定なし</span>}
            {evs.map((e) => {
              const st = e.todo ? TODO_STYLE : e.masked ? PRIVATE_STYLE : CATEGORY_STYLE[e.category];
              const body = (
                <>
                  <span className="chip" style={{ background: st.bg, color: st.fg }}>{e.todo ? "ToDo" : e.masked ? "不在" : e.category}</span>
                  {e.time && <b>{e.time}</b>} {e.title}
                  {e.start !== e.end && <small className="muted">（{mdw(e.start)}〜{mdw(e.end)}）</small>}
                  {e.assignees && <small className="muted"> 担当：{e.assignees}</small>}
                </>
              );
              if (e.todo) {
                return <Link key={"t" + e.id} href="/todos" className="evlist-item">{body}</Link>;
              }
              return e.masked ? (
                <div key={e.id} className="evlist-item">{body}</div>
              ) : (
                <Link key={e.id} href={`/events/${e.id}`} className={`evlist-item ${e.cancelled ? "cancelled" : ""}`}>
                  {body}
                </Link>
              );
            })}
          </div>
        </li>
      ))}
    </ul>
  );
}
