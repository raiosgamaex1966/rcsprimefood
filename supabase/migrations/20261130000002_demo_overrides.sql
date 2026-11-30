-- ============================================================================
-- RCS Prime Food — Demo Overrides (Editable by Super Admin in /admin)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.bv_demo_overrides (
  niche_id text PRIMARY KEY,
  store_name text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  banner_url text NOT NULL DEFAULT '',
  products jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bv_demo_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bv_demo_overrides_server_only ON public.bv_demo_overrides;
CREATE POLICY bv_demo_overrides_server_only
  ON public.bv_demo_overrides
  FOR ALL USING (false) WITH CHECK (false);
