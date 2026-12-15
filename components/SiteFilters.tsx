"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ARR_STATUSES, SITE_STATUSES } from "@/lib/constants";
import { arrParam, parseArrs, statusParam } from "@/lib/siteFilter";

type Props = {
  statuses: string[];
  counts: Record<string, number>;
  /** 表示する手配の状態（手配チェック付き表示のときだけ） */
  arrs: string[] | null;
};

/** 現場一覧で、表示する現場の状態と手配の状態を選ぶ（選択は URL に持つ） */
export function SiteFilters({ statuses, counts, arrs }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [st, setSt] = useState(statuses);
  const [arr, setArr] = useState(arrs ?? parseArrs());

  // メニューや「戻る」で開き直したときは、表示中の内容に選択を合わせる
  const shown = JSON.stringify([statuses, arrs]);
  const [prev, setPrev] = useState(shown);
  if (prev !== shown) {
    setPrev(shown);
    setSt(statuses);
    setArr(arrs ?? parseArrs());
  }

  const flip = (all: readonly string[], cur: string[], v: string) => all.filter((x) => (x === v ? !cur.includes(x) : cur.includes(x)));
  const apply = (nextSt: string[], nextArr: string[]) => {
    setSt(nextSt);
    setArr(nextArr);
    const p = new URLSearchParams(params);
    for (const [key, v] of [["status", statusParam(nextSt)], ["arr", arrParam(nextArr)]] as const) {
      if (v) p.set(key, v);
      else p.delete(key);
    }
    router.replace(`${pathname}?${p}`, { scroll: false });
  };

  return (
    <>
      <div className="check-chips check-legend site-status" role="group" aria-label="表示する現場の状態">
        <span className="legend-name">状態</span>
        {SITE_STATUSES.map((s) => (
          <label key={s} className={`check-chip ${st.includes(s) ? "" : "off"}`}>
            <input type="checkbox" checked={st.includes(s)} onChange={() => apply(flip(SITE_STATUSES, st, s), arr)} />
            <span>{s}</span> <small className="muted">{counts[s] ?? 0}</small>
          </label>
        ))}
      </div>
      {arrs && (
        <div className="check-chips check-legend" role="group" aria-label="表示する手配の状態">
          <span className="legend-name">手配</span>
          {ARR_STATUSES.map((s) => (
            <label key={s} className={`check-chip s-${s} ${arr.includes(s) ? "" : "off"}`}>
              <input type="checkbox" checked={arr.includes(s)} onChange={() => apply(st, flip(ARR_STATUSES, arr, s))} />
              <span>{s}</span>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
