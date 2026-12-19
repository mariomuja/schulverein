CREATE TABLE IF NOT EXISTS join_usage (
  day DATE NOT NULL,
  kind TEXT NOT NULL,
  language TEXT NOT NULL,
  country TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, language, country)
);
