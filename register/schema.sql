CREATE TABLE IF NOT EXISTS draws (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,          -- when the sealed list arrived, ms
  print TEXT NOT NULL UNIQUE,   -- SHA-256 of the sealed text
  round INTEGER NOT NULL,       -- the drand round it waits for
  entries INTEGER NOT NULL,
  sealed TEXT NOT NULL,
  key TEXT NOT NULL,            -- SHA-256 of the key that may add the result
  stamp BLOB,                   -- OpenTimestamps proof for the print
  result TEXT,
  result_at INTEGER
);
CREATE TABLE IF NOT EXISTS calls (day TEXT, who TEXT, n INTEGER, PRIMARY KEY (day, who));
