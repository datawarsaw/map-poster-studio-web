-- P17.3 study of two offers (docs/pilot.md). Safe to run again.
CREATE TABLE IF NOT EXISTS events (
  sid TEXT NOT NULL,       -- random, made in the browser for one visit
  event TEXT NOT NULL,     -- visit, exposure, interest, start, done3
  variant TEXT NOT NULL,   -- A or B
  surface TEXT NOT NULL,   -- gallery or studio
  qa INTEGER NOT NULL,     -- 1: a test, left out of the results
  day TEXT NOT NULL,       -- UTC date, no time
  PRIMARY KEY (sid, event)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS events_day ON events (day, event);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT OR IGNORE INTO settings (key, value) VALUES ('enabled', 'on');
