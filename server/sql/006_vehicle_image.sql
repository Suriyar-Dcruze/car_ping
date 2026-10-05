-- Optional car photo shown on the scan/search sheet (URL or /uploads path).
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS image_url TEXT;
