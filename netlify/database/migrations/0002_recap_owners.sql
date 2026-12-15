ALTER TABLE skies ADD COLUMN IF NOT EXISTS owner_hash text;
CREATE INDEX IF NOT EXISTS skies_owner_idx ON skies (owner_hash);
