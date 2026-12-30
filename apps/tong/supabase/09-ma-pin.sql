-- 09: mã PIN 6 số ở hub tổng: id '*' = PIN chung (sửa tài khoản, sao lưu), id = mã trang = PIN riêng để mở trang đó.
-- Chạy TRƯỚC khi deploy. Chạy lại được. Quên PIN chung: delete from public.hub_pin;
create table if not exists public.hub_pin (
  id text primary key,
  hash text not null,
  fails integer not null default 0,
  locked_until bigint not null default 0
);
alter table public.hub_sessions add column if not exists unlocked jsonb not null default '{}';
alter table public.hub_pin enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on public.hub_pin from anon, authenticated; end if;
  if exists (select 1 from pg_roles where rolname = 'keng_hd') then grant select, insert, update, delete on public.hub_pin to keng_hd; end if;
end $$;
