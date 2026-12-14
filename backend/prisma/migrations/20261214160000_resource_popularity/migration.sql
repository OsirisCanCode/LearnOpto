-- Popularity label shown on each search result ("2.2M views", "4.7/5 (200k+ ratings)").
ALTER TABLE "SearchResource" ADD COLUMN IF NOT EXISTS "popularity" TEXT;
