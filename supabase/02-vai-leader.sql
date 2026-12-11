-- Vai Leader của QL Nhân Sự (trang Tổng): chạy MỘT LẦN trên cơ sở dữ liệu đã tạo bằng 01-tao-bang-hub.sql từ trước (bản mới của 01 đã có sẵn cột này).
alter table public.hub_accounts add column if not exists link text not null default '';
