-- Webスケジュール管理 スキーマ（何度実行しても安全）

create table if not exists users (
  id            serial primary key,
  login_id      text not null unique,
  name          text not null,
  password_hash text not null,
  role          text not null default 'user' check (role in ('admin','user','viewer')),
  can_billing   boolean not null default false,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists methods (
  id     serial primary key,
  name   text not null unique,
  sort   int not null default 0,
  active boolean not null default true
);

-- 手配項目マスタ。row_no(1-3) × col_no(1-4) で Excel と同じ配置にする
create table if not exists arrangement_items (
  id          serial primary key,
  name        text not null unique,
  col_no      int not null,
  row_no      int not null,
  offset_days int not null default 0,  -- 期限 = 施工開始日 + offset_days
  billing     boolean not null default false, -- 金額・請求関連
  active      boolean not null default true
);

create table if not exists sites (
  id                serial primary key,
  code              text not null unique,
  name              text not null,
  contractor        text not null default '',  -- 取引先（自由入力）
  contractor_person text not null default '',
  method_id         int references methods(id),
  spec              text not null default '',
  start_date        date not null,
  days              int not null default 1 check (days >= 1),
  end_date          date not null,
  end_date_manual   boolean not null default false,
  billing_cutoff    text not null default '',  -- 請求締日：'' = 未定 / 10日 / 15日 / 20日 / 25日 / 末日
  notes             text not null default '',
  status            text not null default '準備中' check (status in ('準備中','施工中','請求待機','完了')),
  created_by        int references users(id),
  updated_by        int references users(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists arrangements (
  id       serial primary key,
  site_id  int not null references sites(id) on delete cascade,
  item_id  int not null references arrangement_items(id),
  status   text not null default '未着手' check (status in ('未着手','対応中','完了','対象外')),
  due_date date,
  done_at  timestamptz,
  done_by  int references users(id),
  memo     text not null default '',
  unique (site_id, item_id)
);

create table if not exists events (
  id          serial primary key,
  start_date  date not null,
  end_date    date not null,
  start_time  text not null default '',
  category    text not null check (category in ('施工','調査','手配','土採取','打合せ他')),
  title       text not null,
  site_id     int references sites(id) on delete cascade,
  is_site_main boolean not null default false, -- 現場の「施工」予定（現場と連動）
  visibility  text not null default 'all' check (visibility in ('all','private')),
  status      text not null default '有効' check (status in ('有効','中止')),
  notes       text not null default '',
  created_by  int references users(id),
  updated_by  int references users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists events_range on events (start_date, end_date);
create unique index if not exists events_site_main on events (site_id) where is_site_main;

create table if not exists event_assignees (
  event_id int not null references events(id) on delete cascade,
  user_id  int not null references users(id) on delete cascade,
  primary key (event_id, user_id)
);

create table if not exists memos (
  id         serial primary key,
  category   text not null check (category in ('会社','安全パトロール','検討＆見積','報告書','その他','自分')),
  content    text not null,
  created_by int references users(id),
  updated_by int references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id        bigserial primary key,
  at        timestamptz not null default now(),
  user_id   int references users(id),
  action    text not null,
  entity    text not null,
  entity_id int,
  detail    jsonb
);
create index if not exists audit_logs_at on audit_logs (at desc);

-- 移行：元請会社をマスタ（contractors）から自由入力（sites.contractor）へ
alter table sites add column if not exists contractor text not null default '';
do $$ begin
  if exists (select 1 from information_schema.columns where table_name = 'sites' and column_name = 'contractor_id') then
    update sites s set contractor = c.name from contractors c where c.id = s.contractor_id and s.contractor = '';
    alter table sites drop column contractor_id;
  end if;
end $$;
drop table if exists contractors;

-- 請求締日の選択肢（未定 / 15日 / 20日 / 25日 / 末日）
alter table sites drop constraint if exists sites_billing_cutoff_check;
update sites set billing_cutoff = '' where billing_cutoff not in ('', '10日', '15日', '20日', '25日', '末日');
alter table sites add constraint sites_billing_cutoff_check
  check (billing_cutoff in ('', '10日', '15日', '20日', '25日', '末日'));

-- 工法別の手配項目（どの工法でどの手配項目を使うか）
create table if not exists method_items (
  method_id int not null references methods(id) on delete cascade,
  item_id   int not null references arrangement_items(id) on delete cascade,
  primary key (method_id, item_id)
);

-- 工法別手配の配置（4列×4行の16枠）と、現場ごとの手配の配置
alter table method_items add column if not exists col_no int;
alter table method_items add column if not exists row_no int;
update method_items mi set col_no = i.col_no, row_no = i.row_no
  from arrangement_items i where i.id = mi.item_id and mi.col_no is null;
alter table arrangements add column if not exists col_no int;
alter table arrangements add column if not exists row_no int;

-- 現場ごとの手配項目の追加・削除
alter table arrangements add column if not exists manual boolean not null default false; -- 現場で追加した項目
alter table arrangements add column if not exists hidden boolean not null default false; -- 現場で外した工法の項目

-- ToDoリスト（カレンダーの下に表示）
create table if not exists todos (
  id         serial primary key,
  content    text not null,
  due_date   date,
  done       boolean not null default false,
  done_at    timestamptz,
  done_by    int references users(id),
  created_by int references users(id),
  updated_by int references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table todos add column if not exists category text not null default '会社';
alter table todos drop constraint if exists todos_category_check;
alter table todos add constraint todos_category_check check (category in ('会社','検討＆見積','報告書','その他','個人'));

-- 現場分類（本社 / 山形営業所）
alter table sites add column if not exists branch text not null default '本社';
alter table sites drop constraint if exists sites_branch_check;
alter table sites add constraint sites_branch_check check (branch in ('本社','山形営業所'));
alter table sites alter column branch set default '山形営業所';

-- 現場の状態：準備中 / 施工中 / 請求待機 / 完了
alter table sites drop constraint if exists sites_status_check;
update sites set status = '準備中' where status = '受注前';
update sites set status = '完了' where status = '中止';
alter table sites add constraint sites_status_check check (status in ('準備中','施工中','請求待機','完了'));

-- 現場の予定をスケジュールに出すときの区分（施工 / 調査）
alter table sites add column if not exists event_category text not null default '施工';
alter table sites drop constraint if exists sites_event_category_check;
alter table sites add constraint sites_event_category_check check (event_category in ('施工','調査'));

-- 未着手の手配は期限を空欄にする
update arrangements set due_date = null where status = '未着手' and due_date is not null;
