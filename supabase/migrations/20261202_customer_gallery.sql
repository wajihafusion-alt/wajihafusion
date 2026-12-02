-- Wajiha Fusion: verified buyer photo reviews / Customer Gallery
-- Run once in Supabase SQL Editor after the storefront code is deployed.
ALTER TABLE public.product_reviews ADD COLUMN IF NOT EXISTS photo_url text;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('customer-review-images', 'customer-review-images', true, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public=true, file_size_limit=5242880, allowed_mime_types=ARRAY['image/jpeg','image/png','image/webp'];
DROP POLICY IF EXISTS "Public can upload verified review photos" ON storage.objects;
CREATE POLICY "Public can upload verified review photos" ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id='customer-review-images' AND (storage.extension(name) IN ('jpg','jpeg','png','webp')));
DROP POLICY IF EXISTS "Public can view verified review photos" ON storage.objects;
CREATE POLICY "Public can view verified review photos" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id='customer-review-images');
CREATE OR REPLACE FUNCTION public.submit_verified_product_review_with_photo(
 p_order_number text, p_phone text, p_product_id uuid, p_rating integer, p_review text, p_photo_url text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_order public.customer_orders%ROWTYPE; v_name text;
BEGIN
 IF p_rating IS NULL OR p_rating<1 OR p_rating>5 THEN RAISE EXCEPTION '১ থেকে ৫ স্টারের মধ্যে রেটিং দিন।'; END IF;
 IF p_review IS NULL OR char_length(trim(p_review))<2 OR char_length(trim(p_review))>1000 THEN RAISE EXCEPTION 'কমপক্ষে ২ অক্ষরের রিভিউ লিখুন (সর্বোচ্চ ১০০০ অক্ষর)।'; END IF;
 IF p_photo_url IS NOT NULL AND p_photo_url NOT LIKE '%/storage/v1/object/public/customer-review-images/verified/%' THEN RAISE EXCEPTION 'ছবির ঠিকানা সঠিক নয়।'; END IF;
 SELECT * INTO v_order FROM public.customer_orders o WHERE upper(trim(o.order_number))=upper(trim(p_order_number))
 AND regexp_replace(coalesce(o.customer_phone,''),'[^0-9]','','g')=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g') LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order ID অথবা মোবাইল নম্বর সঠিক নয়।'; END IF;
 IF lower(trim(coalesce(v_order.status,'')))<>'delivered' THEN RAISE EXCEPTION 'শুধু Delivered অর্ডারের কাস্টমার রিভিউ দিতে পারবেন।'; END IF;
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v_order.items,'[]'::jsonb)) AS item WHERE item->>'product_id'=p_product_id::text) THEN RAISE EXCEPTION 'এই পণ্যটি আপনার অর্ডারে পাওয়া যায়নি।'; END IF;
 v_name:=coalesce(nullif(trim(v_order.customer_name),''),'Verified Buyer');
 INSERT INTO public.product_reviews(product_id,order_number,reviewer_name,rating,review,photo_url)
 VALUES(p_product_id,upper(trim(p_order_number)),v_name,p_rating,trim(p_review),p_photo_url);
 RETURN jsonb_build_object('success',true,'message','আপনার Verified Review ও ছবি জমা হয়েছে। ধন্যবাদ!');
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'এই অর্ডার থেকে এই পণ্যে আগে একটি রিভিউ দেওয়া হয়েছে।';
END; $$;
REVOKE ALL ON FUNCTION public.submit_verified_product_review_with_photo(text,text,uuid,integer,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_verified_product_review_with_photo(text,text,uuid,integer,text,text) TO anon,authenticated;
