-- Uploaded photos (chat photos and profile pictures) live in the database, not on one server's disk.
-- Every API server shares the database, so any of them can serve any photo, and nothing is lost when a server's
-- disk is wiped (redeploys) or when two servers run side by side. `path` is the public URL path (/uploads/...).
CREATE TABLE IF NOT EXISTS media_files (
  path          VARCHAR(255) PRIMARY KEY,
  content_type  VARCHAR(40) NOT NULL,
  bytes         BYTEA NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
