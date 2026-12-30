-- =====================================================================
-- 06-toi-uu-index.sql — Cụm 1: Tối ưu Index Postgres & Primary Key
-- Idempotent (IF NOT EXISTS / IF EXISTS) · 0 Downtime trên DB ~18 MB
-- =====================================================================

-- 1. Primary Key còn thiếu & bỏ index trùng lặp
ALTER TABLE kk_receipt_items ADD COLUMN IF NOT EXISTS id BIGSERIAL PRIMARY KEY;
DROP INDEX IF EXISTS product_lots_product;

-- 2. Kiểm kho (kk_*)
CREATE INDEX IF NOT EXISTS ix_kk_waste_duyet_day
  ON kk_waste (substr(decided_at, 1, 10), branch_id)
  WHERE status = 'duyet';
CREATE INDEX IF NOT EXISTS ix_kk_waste_br_created
  ON kk_waste (branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_kk_receipt_items_pid
  ON kk_receipt_items (product_id);
CREATE INDEX IF NOT EXISTS ix_kk_receipts_br_date_id
  ON kk_receipts (branch_id, date DESC, id DESC);
CREATE INDEX IF NOT EXISTS ix_kk_checks_br_status_date
  ON kk_checks (branch_id, status, date DESC);
CREATE INDEX IF NOT EXISTS ix_kk_closes_br_date_pid
  ON kk_closes (branch_id, date, product_id);
CREATE INDEX IF NOT EXISTS ix_kk_products_active_sort
  ON kk_products (active, branch_id, sort_order, id);
CREATE INDEX IF NOT EXISTS ix_kk_products_barcode
  ON kk_products (barcode)
  WHERE barcode IS NOT NULL AND barcode <> '';
CREATE INDEX IF NOT EXISTS ix_kk_stock_pid
  ON kk_stock (product_id);
CREATE INDEX IF NOT EXISTS ix_kk_buy_plan_pid
  ON kk_buy_plan (product_id);
CREATE INDEX IF NOT EXISTS ix_kk_bill_diffs_br_created
  ON kk_bill_diffs (branch_id, id DESC);

-- 3. Nhân sự (nv_*)
CREATE INDEX IF NOT EXISTS ix_nv_checkins_uid_date
  ON nv_checkins (user_id, date, id DESC);
CREATE INDEX IF NOT EXISTS ix_nv_checkins_br_in_at
  ON nv_checkins (branch_id, in_at DESC);
CREATE INDEX IF NOT EXISTS ix_nv_roster_date_uid
  ON nv_roster (date, user_id);
CREATE INDEX IF NOT EXISTS ix_nv_requests_uid_created
  ON nv_requests (user_id, id DESC);
CREATE INDEX IF NOT EXISTS ix_nv_requests_br_status_id
  ON nv_requests (branch_id, status, id DESC);
CREATE INDEX IF NOT EXISTS ix_nv_adjustments_uid_mo
  ON nv_adjustments (user_id, month);
CREATE INDEX IF NOT EXISTS ix_nv_payments_uid_mo
  ON nv_payments (user_id, month);
CREATE INDEX IF NOT EXISTS ix_nv_payslips_uid_mo
  ON nv_payslips (user_id, month DESC);
CREATE INDEX IF NOT EXISTS ix_nv_avail_week_wk
  ON nv_avail_week (week, user_id);
CREATE INDEX IF NOT EXISTS ix_nv_cust_feedback_br_date_id
  ON nv_cust_feedback (branch_id, date DESC, id DESC);
CREATE INDEX IF NOT EXISTS ix_nv_evals_br_date_id
  ON nv_evals (branch_id, date DESC, id DESC);
CREATE INDEX IF NOT EXISTS ix_nv_shifts_br_active
  ON nv_shifts (branch_id, active);
CREATE INDEX IF NOT EXISTS ix_nv_positions_br_sort
  ON nv_positions (branch_id, sort, id);
CREATE INDEX IF NOT EXISTS ix_nv_eval_criteria_br_active
  ON nv_eval_criteria (branch_id, active, sort, id);
CREATE INDEX IF NOT EXISTS ix_nv_feedback_br_id
  ON nv_feedback (branch_id, id DESC);
CREATE INDEX IF NOT EXISTS ix_nv_feedback_uid_id
  ON nv_feedback (user_id, id DESC);
CREATE INDEX IF NOT EXISTS ix_nv_users_active_role
  ON nv_users (active, role, branch_id);
CREATE INDEX IF NOT EXISTS ix_nv_users_link
  ON nv_users (link_user)
  WHERE link_user IS NOT NULL;

-- 4. Tài chính & Khách hàng (tc_*, kh_*)
CREATE INDEX IF NOT EXISTS ix_tc_fund_date_id
  ON tc_fund (date DESC, id DESC);
CREATE INDEX IF NOT EXISTS ix_tc_expenses_br_method_date
  ON tc_expenses (branch_id, method, date);
CREATE INDEX IF NOT EXISTS ix_tc_expenses_br_date_id
  ON tc_expenses (branch_id, date DESC, id DESC);
CREATE INDEX IF NOT EXISTS ix_tc_revenue_date
  ON tc_revenue (date);
CREATE INDEX IF NOT EXISTS ix_tc_cashbank_br_ch_date
  ON tc_cashbank (branch_id, channel, date);
CREATE INDEX IF NOT EXISTS ix_kh_bookings_date_time_id
  ON kh_bookings (date, time, id);
CREATE INDEX IF NOT EXISTS ix_kh_bookings_br_date_time
  ON kh_bookings (branch_id, date, time, id);
CREATE INDEX IF NOT EXISTS ix_kh_bookings_phone
  ON kh_bookings (phone)
  WHERE phone IS NOT NULL AND phone <> '';
CREATE INDEX IF NOT EXISTS ix_kh_cust_stats_date_br
  ON kh_cust_stats (date, branch_id);

-- 5. Kho Tổng / Order — 18 Foreign Key indexes còn thiếu
CREATE INDEX IF NOT EXISTS ix_audit_log_uid
  ON audit_log (user_id);
CREATE INDEX IF NOT EXISTS ix_cash_entries_cat
  ON cash_entries (category_id);
CREATE INDEX IF NOT EXISTS ix_cash_entries_uid
  ON cash_entries (user_id);
CREATE INDEX IF NOT EXISTS ix_edit_log_uid
  ON edit_log (user_id);
CREATE INDEX IF NOT EXISTS ix_orders_created_by
  ON orders (created_by);
CREATE INDEX IF NOT EXISTS ix_orders_updated_by
  ON orders (updated_by);
CREATE INDEX IF NOT EXISTS ix_payments_uid
  ON payments (user_id);
CREATE INDEX IF NOT EXISTS ix_products_cat_sort
  ON products (category_id, sort_order, id);
CREATE INDEX IF NOT EXISTS ix_returns_cust
  ON returns (customer_id)
  WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_returns_sup
  ON returns (supplier_id)
  WHERE supplier_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_returns_uid
  ON returns (user_id);
CREATE INDEX IF NOT EXISTS ix_stock_in_items_lot
  ON stock_in_items (lot_id)
  WHERE lot_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_stock_in_items_prod
  ON stock_in_items (product_id);
CREATE INDEX IF NOT EXISTS ix_stock_ins_uid
  ON stock_ins (user_id);
CREATE INDEX IF NOT EXISTS ix_stock_moves_lot
  ON stock_moves (lot_id)
  WHERE lot_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_stock_moves_ord
  ON stock_moves (order_id)
  WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_stock_moves_si
  ON stock_moves (stock_in_id)
  WHERE stock_in_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_stock_moves_uid
  ON stock_moves (user_id);

-- 6. Kho Tổng / Order — Composite & Partial Indexes nóng
CREATE INDEX IF NOT EXISTS ix_orders_ch_status_upd
  ON orders (channel, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS ix_orders_unpaid
  ON orders (customer_id, created_at)
  WHERE total > paid AND status NOT IN ('cho_xac_nhan', 'da_huy');
CREATE INDEX IF NOT EXISTS ix_orders_created_desc
  ON orders (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS ix_stock_ins_unpaid
  ON stock_ins (supplier_id, created_at)
  WHERE total > paid;
CREATE INDEX IF NOT EXISTS ix_stock_ins_created_desc
  ON stock_ins (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS ix_product_lots_avail
  ON product_lots (product_id, received_date, id)
  WHERE qty_left > 0;
CREATE INDEX IF NOT EXISTS ix_products_active_sort
  ON products (active, sort_order, id);
CREATE INDEX IF NOT EXISTS ix_cash_entries_kind_at
  ON cash_entries (kind, entry_at DESC);
CREATE INDEX IF NOT EXISTS ix_payments_kind_created
  ON payments (kind, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_returns_created_desc
  ON returns (created_at DESC);
CREATE INDEX IF NOT EXISTS ix_order_diffs_status_created
  ON order_diffs (status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_users_role_active
  ON users (role, active);

-- 7. Cập nhật thống kê planner
ANALYZE;
