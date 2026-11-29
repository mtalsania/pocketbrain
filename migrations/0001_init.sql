CREATE TABLE memos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id    INTEGER NOT NULL,
  update_id  INTEGER NOT NULL UNIQUE,
  kind       TEXT NOT NULL CHECK (kind IN ('voice', 'text')),
  text       TEXT,
  duration_s INTEGER,
  file_id    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_memos_chat_created ON memos (chat_id, created_at);
