// 日付は 'YYYY-MM-DD' 文字列で扱う（タイムゾーンずれを避けるため UTC で計算）
const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" });

export function today(): string {
  return fmt.format(new Date());
}

export function isDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z"));
}

function toUtc(s: string) {
  return new Date(s + "T00:00:00Z");
}
function fromUtc(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function addDays(s: string, n: number): string {
  const d = toUtc(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(a).getTime() - toUtc(b).getTime()) / 86400000);
}

export function weekday(s: string): number {
  return toUtc(s).getUTCDay();
}

export function startOfWeek(s: string): string {
  return addDays(s, -weekday(s));
}

export function startOfMonth(s: string): string {
  return s.slice(0, 8) + "01";
}

export function addMonths(s: string, n: number): string {
  const d = toUtc(startOfMonth(s));
  d.setUTCMonth(d.getUTCMonth() + n);
  return fromUtc(d);
}

export function endOfMonth(s: string): string {
  return addDays(addMonths(s, 1), -1);
}

const WD = ["日", "月", "火", "水", "木", "金", "土"];
export function wdName(s: string): string {
  return WD[weekday(s)];
}

export function md(s: string): string {
  return `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
}

export function mdw(s: string): string {
  return `${md(s)}(${wdName(s)})`;
}

export function ymdJa(s: string): string {
  return `${s.slice(0, 4)}年${+s.slice(5, 7)}月${+s.slice(8, 10)}日(${wdName(s)})`;
}

export function dateTimeJa(d: Date | string): string {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(d));
}
