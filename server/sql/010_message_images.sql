-- Photo attachments in chat: a message is text, a photo, or both (body may be empty when there is a photo).
ALTER TABLE messages ADD COLUMN IF NOT EXISTS image_path VARCHAR(255);
