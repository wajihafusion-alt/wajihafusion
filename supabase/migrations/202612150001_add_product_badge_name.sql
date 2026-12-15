ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS badge_name TEXT NOT NULL DEFAULT '';

COMMENT ON COLUMN public.products.badge_name IS 'Optional custom storefront badge label for an individual product';
