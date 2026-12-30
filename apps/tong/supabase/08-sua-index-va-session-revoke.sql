-- =====================================================================
-- 08-sua-index-va-session-revoke.sql
-- 1) Sửa predicate sai của ix_orders_unpaid (khớp status NOT IN ('cho_xac_nhan', 'da_huy'))
-- 2) Thêm cột pair_id + index cho tc_cashbank và backfill các cặp chuyển quỹ hiện có
-- 3) Bảng app_session_revokes dùng chung để thu hồi session cookie sc_* xuyên isolate & xuyên web
-- Idempotent (IF NOT EXISTS / IF EXISTS)
-- =====================================================================

-- 1. Sửa partial index ix_orders_unpaid (cũ dùng status <> 'huy' không khớp trạng thái thực tế)
DROP INDEX IF EXISTS public.ix_orders_unpaid;
CREATE INDEX IF NOT EXISTS ix_orders_unpaid
  ON public.orders (customer_id, created_at)
  WHERE total > paid AND status NOT IN ('cho_xac_nhan', 'da_huy');

-- 2. Ghép cặp 2 vế chuyển quỹ trên tc_cashbank (nếu bảng đã tồn tại)
DO $$ BEGIN
  IF to_regclass('public.tc_cashbank') IS NOT NULL THEN
    ALTER TABLE public.tc_cashbank ADD COLUMN IF NOT EXISTS pair_id integer;
    CREATE INDEX IF NOT EXISTS ix_tc_cb_pair ON public.tc_cashbank (pair_id) WHERE pair_id IS NOT NULL;
    WITH pairs AS (
      SELECT a.id AS rut_id, b.id AS nap_id
      FROM public.tc_cashbank a
      JOIN public.tc_cashbank b
        ON a.branch_id = b.branch_id
       AND a.date = b.date
       AND a.amount = b.amount
       AND a.created_at = b.created_at
       AND a.kind = 'rut' AND b.kind = 'nap'
       AND a.channel <> b.channel
       AND a.pair_id IS NULL AND b.pair_id IS NULL
      WHERE (SELECT count(*) FROM public.tc_cashbank x
             WHERE x.branch_id = a.branch_id AND x.date = a.date AND x.amount = a.amount AND x.created_at = a.created_at) = 2
    ),
    u1 AS (
      UPDATE public.tc_cashbank c SET pair_id = p.nap_id FROM pairs p WHERE c.id = p.rut_id
    )
    UPDATE public.tc_cashbank c SET pair_id = p.rut_id FROM pairs p WHERE c.id = p.nap_id;
  END IF;
END $$;

-- 3. Bảng thu hồi session cookie ký HMAC (sc_*) chia sẻ xuyên Worker isolate & xuyên web
CREATE TABLE IF NOT EXISTS public.app_session_revokes (
  scope text NOT NULL,
  user_id integer NOT NULL DEFAULT 0,
  revoked_at bigint NOT NULL,
  PRIMARY KEY (scope, user_id)
);
ALTER TABLE public.app_session_revokes ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.app_session_revokes FROM anon, authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'keng_hd') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_session_revokes TO keng_hd;
  END IF;
END $$;

ANALYZE public.orders;
