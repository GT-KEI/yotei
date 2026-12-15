export const CATEGORIES = ["施工", "調査", "手配", "土採取", "打合せ他"] as const;
export type Category = (typeof CATEGORIES)[number];

// Excel「スケジュール」シートの凡例と同じ色
export const CATEGORY_STYLE: Record<Category, { bg: string; fg: string }> = {
  施工: { bg: "#4472C4", fg: "#fff" },
  調査: { bg: "#C00000", fg: "#fff" },
  手配: { bg: "#FFC000", fg: "#000" },
  土採取: { bg: "#ED7D31", fg: "#fff" },
  打合せ他: { bg: "#70AD47", fg: "#fff" },
};
export const PRIVATE_STYLE = { bg: "#9e9e9e", fg: "#fff" };
/** スケジュールに表示する ToDo（期限日に表示） */
export const TODO_STYLE = { bg: "#fdecef", fg: "#8a1c35" };

/** 手配項目の枠：4列×SLOT_ROWS行（16枠） */
export const SLOT_COLS = 4;
export const SLOT_ROWS = 4;
export const SLOT_COUNT = SLOT_COLS * SLOT_ROWS;

export const BRANCHES = ["本社", "山形営業所"] as const;
/** 現場の予定をスケジュールに出すときの区分（先頭が初期値） */
export const SITE_EVENT_CATEGORIES = ["施工", "調査"] as const;
export const SITE_STATUSES = ["準備中", "施工中", "請求待機", "完了"] as const;
export const CUTOFFS = ["10日", "15日", "20日", "25日", "末日"] as const;
export const ARR_STATUSES = ["未着手", "対応中", "完了", "対象外"] as const;
export const TODO_CATEGORIES = ["会社", "検討＆見積", "報告書", "その他", "個人"] as const;
export const ROLES = { admin: "管理者", user: "一般利用者", viewer: "閲覧のみ" } as const;
export type Role = keyof typeof ROLES;
