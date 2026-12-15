import { ARR_STATUSES, SITE_STATUSES } from "@/lib/constants";

// 現場一覧の絞込み。URL には選んだ状態をカンマ区切りで持ち、初期値のときは省略、何も選ばないときは none。
const DEFAULT_STATUSES: string[] = SITE_STATUSES.filter((s) => s !== "完了");
const DEFAULT_ARRS: string[] = ["未着手", "対応中"];

const parse = (all: readonly string[], def: string[], v: string | undefined) => {
  if (!v) return def;
  const picked = v.split(",");
  return all.filter((s) => picked.includes(s));
};
const format = (def: string[], picked: string[]) =>
  picked.join() === def.join() ? "" : picked.join(",") || "none";

export const parseStatuses = (v?: string) => parse(SITE_STATUSES, DEFAULT_STATUSES, v);
export const parseArrs = (v?: string) => parse(ARR_STATUSES, DEFAULT_ARRS, v);
export const statusParam = (picked: string[]) => format(DEFAULT_STATUSES, picked);
export const arrParam = (picked: string[]) => format(DEFAULT_ARRS, picked);
