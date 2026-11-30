-- ============================================================================
-- RCS Prime Food — SaaS Multi-Nicho & Super Admin Migration
-- ============================================================================

ALTER TABLE public.bv_tenants
  ADD COLUMN IF NOT EXISTS allowed_niches text[] NOT NULL DEFAULT ARRAY['churrascaria']::text[],
  ADD COLUMN IF NOT EXISTS active_niche text NOT NULL DEFAULT 'churrascaria',
  ADD COLUMN IF NOT EXISTS niche_profiles jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'trial',
  ADD COLUMN IF NOT EXISTS owner_email text NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bv_tenants_subscription_status_check'
  ) THEN
    ALTER TABLE public.bv_tenants
      ADD CONSTRAINT bv_tenants_subscription_status_check
      CHECK (subscription_status IN ('trial', 'active', 'suspended'));
  END IF;
END $$;

ALTER TABLE public.bv_products
  ADD COLUMN IF NOT EXISTS niche_id text NOT NULL DEFAULT 'churrascaria';

CREATE INDEX IF NOT EXISTS bv_products_tenant_niche_idx
  ON public.bv_products (tenant_id, niche_id, sort_order);

CREATE TABLE IF NOT EXISTS public.bv_super_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE,
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bv_super_admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bv_super_admins_server_only ON public.bv_super_admins;
CREATE POLICY bv_super_admins_server_only
  ON public.bv_super_admins
  FOR ALL USING (false) WITH CHECK (false);
