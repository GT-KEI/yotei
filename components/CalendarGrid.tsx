"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type DragEvent } from "react";
import { addDays, diffDays, weekday } from "@/lib/dates";
import { CATEGORY_STYLE, PRIVATE_STYLE, TODO_STYLE } from "@/lib/constants";
import { holidayName } from "@/lib/holidays";
import type { CalEvent } from "@/lib/events";
import { moveEvent } from "@/app/actions/events";

type Seg = { ev: CalEvent; col: number; span: number; lane: number; clipL: boolean; clipR: boolean };

function layoutWeek(ws: string, events: CalEvent[]) {
  const we = addDays(ws, 6);
  const lanes: number[] = []; // 各レーンの最終使用列
  const segs: Seg[] = [];
  for (const ev of events) {
    if (ev.start > we || ev.end < ws) continue;
    const s = ev.start < ws ? ws : ev.start;
    const e = ev.end > we ? we : ev.end;
    const col = diffDays(s, ws);
    const span = diffDays(e, s) + 1;
    let lane = lanes.findIndex((last) => last < col);
    if (lane === -1) lane = lanes.push(-1) - 1;
    lanes[lane] = col + span - 1;
    segs.push({ ev, col, span, lane, clipL: ev.start < ws, clipR: ev.end > we });
  }
  return { segs, laneCount: lanes.length };
}

export function CalendarGrid({
  weeks, events, month, today, editable, tall,
}: {
  weeks: string[];
  events: CalEvent[];
  month?: string; // 'YYYY-MM'（月表示のとき、他の月の日付を薄く表示）
  today: string;
  editable: boolean;
  tall?: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState(events);
  const [, start] = useTransition();
  useEffect(() => setItems(events), [events]);

  function onDragStart(e: DragEvent, ev: CalEvent, ws: string) {
    const week = (e.currentTarget as HTMLElement).closest(".week") as HTMLElement;
    const rect = week.getBoundingClientRect();
    const col = Math.floor(((e.clientX - rect.left) / rect.width) * 7);
    const grabbedDate = addDays(ws, Math.min(6, Math.max(0, col)));
    e.dataTransfer.setData("text/plain", JSON.stringify({ id: ev.id, grab: diffDays(grabbedDate, ev.start) }));
    e.dataTransfer.effectAllowed = "move";
  }

  function onDrop(e: DragEvent, ws: string) {
    e.preventDefault();
    let data: { id: number; grab: number };
    try {
      data = JSON.parse(e.dataTransfer.getData("text/plain"));
    } catch {
      return;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const col = Math.min(6, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * 7)));
    const newStart = addDays(addDays(ws, col), -data.grab);
    const ev = items.find((x) => x.id === data.id);
    if (!ev || ev.start === newStart) return;
    const delta = diffDays(newStart, ev.start);
    const prev = items;
    setItems(items.map((x) => (x.id === ev.id ? { ...x, start: newStart, end: addDays(x.end, delta) } : x)));
    start(async () => {
      const r = await moveEvent(ev.id, newStart);
      if (r?.error) {
        alert(r.error);
        setItems(prev);
      }
    });
  }

  return (
    <div className={`calendar ${tall ? "tall" : ""}`}>
      <div className="cal-head">
        {["日", "月", "火", "水", "木", "金", "土"].map((d, i) => (
          <div key={d} className={i === 0 ? "sun" : i === 6 ? "sat" : ""}>{d}</div>
        ))}
      </div>
      {weeks.map((ws) => {
        const { segs, laneCount } = layoutWeek(ws, items);
        return (
          <div
            key={ws}
            className="week"
            style={{ gridTemplateRows: `1.6em repeat(${laneCount}, auto) minmax(var(--spare, ${tall ? "8em" : "1.6em"}), 1fr)` }}
            onDragOver={editable ? (e) => e.preventDefault() : undefined}
            onDrop={editable ? (e) => onDrop(e, ws) : undefined}
          >
            {Array.from({ length: 7 }, (_, i) => {
              const d = addDays(ws, i);
              const wd = weekday(d);
              const cls = [
                "day",
                wd === 0 || wd === 6 || holidayName(d) ? "weekend" : "",
                month && d.slice(0, 7) !== month ? "other" : "",
                d === today ? "today" : "",
              ].join(" ");
              return (
                <div
                  key={d}
                  className={cls}
                  style={{ gridColumn: i + 1, gridRow: "1 / -1" }}
                  onClick={editable ? () => router.push(`/events/new?date=${d}`) : undefined}
                  title={editable ? "クリックで予定を追加" : undefined}
                />
              );
            })}
            {Array.from({ length: 7 }, (_, i) => {
              const d = addDays(ws, i);
              const hol = holidayName(d);
              return (
                <Link
                  key={"n" + d}
                  href={`/?view=day&date=${d}`}
                  className={`daynum ${d === today ? "today" : ""} ${weekday(d) === 0 || hol ? "sun" : ""}`}
                  title={hol}
                  style={{ gridColumn: i + 1, gridRow: 1 }}
                >
                  {d.endsWith("-01") || (ws === weeks[0] && i === 0) ? `${+d.slice(5, 7)}/${+d.slice(8)}` : +d.slice(8)}
                  {hol && <span className="holname">{hol}</span>}
                </Link>
              );
            })}
            {segs.map(({ ev, col, span, lane, clipL, clipR }) => {
              const st = ev.todo ? TODO_STYLE : ev.masked ? PRIVATE_STYLE : CATEGORY_STYLE[ev.category];
              const text = (
                <>
                  {clipL && "◀ "}
                  {ev.time && <b>{ev.time} </b>}
                  {ev.title}
                  {tall && ev.assignees && <small>（{ev.assignees}）</small>}
                  {clipR && " ▶"}
                </>
              );
              const props = {
                className: `ev ${ev.cancelled ? "cancelled" : ""}`,
                style: { gridColumn: `${col + 1} / span ${span}`, gridRow: lane + 2, background: st.bg, color: st.fg },
                title: ev.todo ? `ToDo：${ev.title}` : `${ev.time} ${ev.title}${ev.cancelled ? "（中止）" : ""}`,
                draggable: editable && !ev.masked && !ev.todo,
                onDragStart: (e: DragEvent) => onDragStart(e, ev, ws),
              };
              if (ev.todo) {
                return <Link key={"t" + ev.id + ws} href="/todos" {...props} className="ev ev-todo">{text}</Link>;
              }
              return ev.masked ? (
                <div key={ev.id + ws} {...props}>{text}</div>
              ) : (
                <Link key={ev.id + ws} href={`/events/${ev.id}`} {...props}>{text}</Link>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
