export type ActionResult = { error?: string; ok?: string } | void;

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function int(fd: FormData, key: string): number | null {
  const s = str(fd, key);
  if (!s) return null;
  const n = Number(s);
  return Number.isInteger(n) ? n : null;
}

export function oneOf<T extends readonly string[]>(v: string, list: T): T[number] | null {
  return (list as readonly string[]).includes(v) ? (v as T[number]) : null;
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "digest" in e) throw e; // redirect / notFound はそのまま投げる
  if (e instanceof Error) {
    if ("code" in e && (e as { code?: string }).code === "23505") return "同じ名前・IDが既に登録されています";
    return e.message;
  }
  return "エラーが発生しました";
}
