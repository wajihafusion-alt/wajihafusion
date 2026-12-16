-- Wajiha Fusion: optional YouTube product video URL
alter table public.products
  add column if not exists youtube_video_url text;

comment on column public.products.youtube_video_url is
  'Optional YouTube video URL for the product gallery; supports public and unlisted videos.';
