-- Theme change: move seeded banners from the old yellow tint to sky blue.
UPDATE home_banners SET bg_color = '#E0F2FE' WHERE bg_color = '#FFF4CC';
ALTER TABLE home_banners ALTER COLUMN bg_color SET DEFAULT '#E0F2FE';
