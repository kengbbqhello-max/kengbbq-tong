-- Dashboard Tổng: mục tiêu và ngưỡng cảnh báo riêng từng chi nhánh. Chạy MỘT lần trên Supabase > SQL Editor, TRƯỚC khi đưa bản có mục "Nhận định" lên web thật.
-- Chưa chạy thì Dashboard vẫn hiện (dùng mức mặc định), chỉ chưa lưu được mục tiêu.
create table if not exists public.hub_dash_targets (
  branch_id integer not null,              -- mã chi nhánh (9001 = Kho Tổng)
  key       text    not null check (key in ('rev_day', 'food_max', 'labor_max', 'waste_max', 'drop_max')),
  value     double precision not null,
  primary key (branch_id, key)
);
alter table public.hub_dash_targets enable row level security; -- không có policy: chỉ API phía server truy cập
