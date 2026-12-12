-- One row per player per board: the best score they have posted there.
CREATE TABLE IF NOT EXISTS scores (
  game TEXT NOT NULL,
  board TEXT NOT NULL,
  pid TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  detail TEXT,
  at INTEGER NOT NULL,
  PRIMARY KEY (game, board, pid)
);
CREATE INDEX IF NOT EXISTS scores_top ON scores (game, board, score DESC, at);

-- Recent posts per player and per network, for the rate limit.
CREATE TABLE IF NOT EXISTS hits (
  k TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hits_k ON hits (k, at);
