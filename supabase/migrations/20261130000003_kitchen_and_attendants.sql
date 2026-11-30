-- Migration: Attendants (Waiters / Mobile POS) & Kitchen Production Tracking

CREATE TABLE IF NOT EXISTS public.bv_attendants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.bv_tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  pin text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bv_attendants_tenant_idx
  ON public.bv_attendants (tenant_id, is_active, name);

ALTER TABLE public.bv_attendants ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'bv_attendants' AND policyname = 'bv_attendants_server_only'
  ) THEN
    CREATE POLICY bv_attendants_server_only ON public.bv_attendants FOR ALL USING (false) WITH CHECK (false);
  END IF;
END $$;

ALTER TABLE public.bv_orders
  ADD COLUMN IF NOT EXISTS table_number text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS attendant_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sent_to_production_at timestamptz NULL;
