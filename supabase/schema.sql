-- 결(Gyeol) 앱 — 감정 기록 테이블 + RLS
-- Supabase 대시보드 → SQL Editor에서 이 파일 내용을 그대로 실행하면 됨.
-- auth.users는 Supabase Auth가 이미 관리하는 테이블이라 따로 안 만들어도 됨.

create table if not exists archive_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date timestamptz not null,
  user_defined_emotion text not null,
  cause text not null,
  one_line text not null,
  category text, -- EmotionCategory. 비어있으면 프론트에서 즉석으로 재분류함
  created_at timestamptz not null default now()
);

create index if not exists archive_records_user_id_idx on archive_records (user_id, date desc);

-- 본인 기록만 보고 쓸 수 있게 강제 (다른 사람 user_id로는 절대 접근 불가)
alter table archive_records enable row level security;

create policy "select own records" on archive_records
  for select using (auth.uid() = user_id);

create policy "insert own records" on archive_records
  for insert with check (auth.uid() = user_id);

create policy "delete own records" on archive_records
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 화면 전환 / 대화 중도포기 등을 기록하는 이벤트 로그.
-- 온보딩(로그인 전) 단계 이탈도 보고 싶어서 user_id는 nullable로 둠.
-- 드롭오프 분석은 앱이 아니라 Supabase SQL Editor에서 직접 쿼리해서 봄
-- (예: event_name='chat_abandoned' 건수를 stage별로 집계 등).
-- ---------------------------------------------------------------------------
create table if not exists app_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  event_name text not null, -- 'screen_view' | 'chat_completed' | 'chat_abandoned' 등
  screen text,
  meta jsonb,
  created_at timestamptz not null default now()
);

create index if not exists app_events_event_name_idx on app_events (event_name, created_at desc);
create index if not exists app_events_user_id_idx on app_events (user_id, created_at desc);

alter table app_events enable row level security;

-- 로그인 전(user_id null) 이벤트도 남겨야 하니 누구나 insert는 가능하게 하되,
-- 남의 user_id로 조작해서 넣는 것만 막음
create policy "insert own or anonymous events" on app_events
  for insert with check (user_id is null or auth.uid() = user_id);

create policy "select own events" on app_events
  for select using (auth.uid() = user_id);
