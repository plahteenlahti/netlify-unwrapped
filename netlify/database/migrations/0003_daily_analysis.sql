CREATE TABLE IF NOT EXISTS daily_analysis (
  team_hash text PRIMARY KEY,
  day date NOT NULL,
  fingerprint text NOT NULL,
  result jsonb
);
CREATE INDEX IF NOT EXISTS daily_analysis_day_idx ON daily_analysis(day);
