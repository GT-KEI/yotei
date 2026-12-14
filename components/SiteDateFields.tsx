"use client";
import { useRef } from "react";
import { addDays, diffDays, isDate } from "@/lib/dates";

/** 開始日・完了日・施工日数。施工日数は完了日と連動しない。開始日を変えると完了日も同じ日数だけずらす */
export function SiteDateFields({ start, end, days }: { start: string; end: string; days: number }) {
  const prevStart = useRef(start);
  const endRef = useRef<HTMLInputElement>(null);
  const onStart = (s: string) => {
    const e = endRef.current!;
    if (isDate(s) && isDate(prevStart.current) && isDate(e.value)) {
      e.value = addDays(e.value, diffDays(s, prevStart.current));
    } else if (isDate(s) && (!isDate(e.value) || e.value < s)) {
      e.value = s;
    }
    if (isDate(s)) prevStart.current = s;
  };
  return (
    <>
      <label>開始日 *<input type="date" name="start_date" defaultValue={start} required onChange={(e) => onStart(e.target.value)} /></label>
      <label>完了日 *<input ref={endRef} type="date" name="end_date" defaultValue={end} required /></label>
      <label>施工日数 *<input type="number" name="days" min={1} defaultValue={days} required className="num" /></label>
    </>
  );
}
