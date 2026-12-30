-- Gói tối ưu Supabase Postgres (kengbbq-sg):
-- 1. Xóa 8 index cũ trùng lặp tiền tố đã bị composite index mới trong 06-toi-uu-index.sql bao trùm
--    (dùng CONCURRENTLY để không khóa ghi trên production; chạy từng lệnh hoặc ngoài transaction block).
DROP INDEX CONCURRENTLY IF EXISTS public.ix_kk_receipts_br_date;
DROP INDEX CONCURRENTLY IF EXISTS public.ix_kk_closes;
DROP INDEX CONCURRENTLY IF EXISTS public.ix_nv_requests_br_st;
DROP INDEX CONCURRENTLY IF EXISTS public.ix_nv_cfb;
DROP INDEX CONCURRENTLY IF EXISTS public.ix_nv_evals;
DROP INDEX CONCURRENTLY IF EXISTS public.ix_tc_exp;
DROP INDEX CONCURRENTLY IF EXISTS public.ix_kh_bk;
DROP INDEX CONCURRENTLY IF EXISTS public.ix_kh_cstats_date;

-- 2. Đặt timeout bảo vệ Hyperdrive connection pool (20 connections) cho role ứng dụng keng_hd
ALTER ROLE keng_hd SET idle_in_transaction_session_timeout = '15s';
ALTER ROLE keng_hd SET statement_timeout = '30s';
