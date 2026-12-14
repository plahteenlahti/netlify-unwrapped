CREATE TABLE IF NOT EXISTS skies (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL,
  legend text NOT NULL,
  first_name text NULL,
  sparks int NOT NULL,
  fallen int NOT NULL,
  projects int NOT NULL,
  build_minutes int NOT NULL,
  peak_hour smallint NOT NULL,
  weeks smallint[] NOT NULL,
  hours smallint[] NOT NULL,
  poster bytea NULL,
  token_hash text NOT NULL UNIQUE
);

CREATE INDEX IF NOT EXISTS skies_created_at_idx ON skies (created_at DESC);

CREATE TABLE IF NOT EXISTS legend_budget (
  day date PRIMARY KEY,
  calls int NOT NULL DEFAULT 0
);
