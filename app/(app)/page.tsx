import Link from "next/link";
import { requireUser, canEdit } from "@/lib/auth";
import { getEvents, getTodoEvents } from "@/lib/events";
import {
  addDays, addMonths, endOfMonth, isDate, mdw, startOfMonth, startOfWeek, today as getToday, ymdJa,
} from "@/lib/dates";
import { CalendarGrid } from "@/components/CalendarGrid";
import { EventList } from "@/components/EventList";
import { Legend } from "@/components/Legend";
import { PrintButton } from "@/components/PrintButton";

type View = "month" | "week" | "day";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const today = getToday();
  const view: View = sp.view === "week" || sp.view === "day" ? sp.view : "month";
  const date = isDate(sp.date) ? sp.date : today;

  let from: string, to: string, title: string, prev: string, next: string;
  if (view === "month") {
    from = startOfWeek(startOfMonth(date));
    to = addDays(startOfWeek(endOfMonth(date)), 6);
    title = `${date.slice(0, 4)}年${+date.slice(5, 7)}月`;
    prev = addMonths(date, -1);
    next = addMonths(date, 1);
  } else if (view === "week") {
    from = startOfWeek(date);
    to = addDays(from, 6);
    title = `${mdw(from)} 〜 ${mdw(to)}`;
    prev = addDays(from, -7);
    next = addDays(from, 7);
  } else {
    from = to = date;
    title = ymdJa(date);
    prev = addDays(date, -1);
    next = addDays(date, 1);
  }

  const events = [...(await getEvents(u, from, to)), ...(await getTodoEvents(u, from, to, today))];
  const days: string[] = [];
  for (let d = view === "month" ? startOfMonth(date) : from; d <= (view === "month" ? endOfMonth(date) : to); d = addDays(d, 1)) {
    days.push(d);
  }
  const weeks: string[] = [];
  for (let w = from; w <= to; w = addDays(w, 7)) weeks.push(w);
  const href = (v: View, d: string) => `/?view=${v}&date=${d}`;
  const editable = canEdit(u);
  const printName = `スケジュール_${{ month: title, week: `${from}〜${to}`, day: date }[view]}`;

  return (
    <div className="print-page cal-print">
      {/* この画面を印刷するときだけ A4 横にする */}
      <style>{"@page { size: A4 landscape; margin: 10mm; }"}</style>
      <p className="print-only"><b>スケジュール　{title}</b>　出力日：{ymdJa(today)}</p>
      <div className="toolbar">
        <div className="group">
          <Link className="btn" href={href(view, prev)} aria-label="前へ">◀</Link>
          <Link className="btn" href={href(view, today)}>今日</Link>
          <Link className="btn" href={href(view, next)} aria-label="次へ">▶</Link>
          <h1 className="title">{title}</h1>
        </div>
        <div className="group">
          <div className="seg">
            {(["month", "week", "day"] as const).map((v) => (
              <Link key={v} href={href(v, date)} className={view === v ? "active" : ""}>
                {{ month: "月", week: "週", day: "日" }[v]}
              </Link>
            ))}
          </div>
          <PrintButton fileName={printName} />
          {editable && <Link className="btn primary" href={`/events/new?date=${view === "month" && date.slice(0, 7) !== today.slice(0, 7) ? date : today}`}>＋予定</Link>}
        </div>
      </div>
      <Legend />

      {view === "day" ? (
        <EventList days={days} events={events} today={today} showEmpty />
      ) : (
        <>
          <div className="desktop-only">
            <CalendarGrid
              weeks={weeks}
              events={events}
              month={view === "month" ? date.slice(0, 7) : undefined}
              today={today}
              editable={editable}
              tall={view === "week"}
            />
            {editable && <p className="hint">空いている所をクリックで予定を追加、予定をドラッグで日付を変更できます。</p>}
          </div>
          <div className="mobile-only">
            <EventList days={days} events={events} today={today} showEmpty={view === "week"} />
          </div>
        </>
      )}
    </div>
  );
}
