-- Wajiha Fusion Combo Discount / Bundle Offers
-- Run once in Supabase SQL Editor.
CREATE TABLE IF NOT EXISTS public.product_bundles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 100),
  product_ids jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(product_ids) = 'array'),
  bundle_price numeric(12,2) NOT NULL CHECK (bundle_price > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_bundles_min_products CHECK (jsonb_array_length(product_ids) >= 2)
);

CREATE INDEX IF NOT EXISTS product_bundles_active_idx
  ON public.product_bundles (is_active, created_at DESC);

ALTER TABLE public.product_bundles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read active product bundles" ON public.product_bundles;
CREATE POLICY "Public can read active product bundles"
  ON public.product_bundles FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage product bundles" ON public.product_bundles;
CREATE POLICY "Admins manage product bundles"
  ON public.product_bundles FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT ON public.product_bundles TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_bundles TO authenticated;

NOTIFY pgrst, 'reload schema';
