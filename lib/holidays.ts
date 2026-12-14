// 日本の祝日（現行の祝日法に基づき計算。振替休日・国民の休日を含む）
import { addDays, weekday } from "./dates";

const cache = new Map<number, Map<string, string>>();

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** m月の第n月曜日 */
function nthMonday(y: number, m: number, n: number) {
  const first = ymd(y, m, 1);
  const offset = (8 - weekday(first)) % 7; // 最初の月曜まで
  return addDays(first, offset + (n - 1) * 7);
}

function equinox(y: number, base: number) {
  return Math.floor(base + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
}

function build(y: number) {
  const h = new Map<string, string>();
  h.set(ymd(y, 1, 1), "元日");
  h.set(nthMonday(y, 1, 2), "成人の日");
  h.set(ymd(y, 2, 11), "建国記念の日");
  h.set(ymd(y, 2, 23), "天皇誕生日");
  h.set(ymd(y, 3, equinox(y, 20.8431)), "春分の日");
  h.set(ymd(y, 4, 29), "昭和の日");
  h.set(ymd(y, 5, 3), "憲法記念日");
  h.set(ymd(y, 5, 4), "みどりの日");
  h.set(ymd(y, 5, 5), "こどもの日");
  h.set(nthMonday(y, 7, 3), "海の日");
  h.set(ymd(y, 8, 11), "山の日");
  h.set(nthMonday(y, 9, 3), "敬老の日");
  h.set(ymd(y, 9, equinox(y, 23.2488)), "秋分の日");
  h.set(nthMonday(y, 10, 2), "スポーツの日");
  h.set(ymd(y, 11, 3), "文化の日");
  h.set(ymd(y, 11, 23), "勤労感謝の日");

  // 国民の休日（祝日に挟まれた平日）
  for (const d of [...h.keys()]) {
    const mid = addDays(d, 1);
    if (!h.has(mid) && h.has(addDays(d, 2)) && weekday(mid) !== 0) h.set(mid, "国民の休日");
  }
  // 振替休日（日曜の祝日の後の最初の平日）
  for (const d of [...h.keys()].sort()) {
    if (weekday(d) !== 0) continue;
    let s = addDays(d, 1);
    while (h.has(s)) s = addDays(s, 1);
    h.set(s, "振替休日");
  }
  return h;
}

/** 祝日名（祝日でなければ undefined） */
export function holidayName(date: string): string | undefined {
  const y = Number(date.slice(0, 4));
  let h = cache.get(y);
  if (!h) cache.set(y, (h = build(y)));
  return h.get(date);
}
