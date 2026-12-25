-- One small JPEG per account. The version changes on every upload and is used in the image URL.
CREATE TABLE avatars (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  version uuid NOT NULL UNIQUE,
  image bytea NOT NULL CHECK (octet_length(image) <= 65536),
  updated_at timestamptz NOT NULL DEFAULT now()
);
