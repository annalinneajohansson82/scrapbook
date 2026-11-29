CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS library_items (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('image', 'video', 'bookmark', 'note')),
  title TEXT NOT NULL,
  source_url TEXT,
  original_key TEXT,
  thumb_key TEXT,
  mime_type TEXT,
  width INTEGER,
  height INTEGER,
  content TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS library_item_tags (
  library_item_id TEXT NOT NULL REFERENCES library_items(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (library_item_id, tag_id)
);

CREATE TABLE IF NOT EXISTS boards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  page_background TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS placements (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  library_item_id TEXT NOT NULL REFERENCES library_items(id) ON DELETE CASCADE,
  x REAL NOT NULL,
  y REAL NOT NULL,
  w REAL NOT NULL,
  h REAL NOT NULL,
  rotation REAL NOT NULL DEFAULT 0,
  z INTEGER NOT NULL DEFAULT 0,
  crop TEXT,
  frame TEXT NOT NULL DEFAULT 'none' CHECK (frame IN ('none', 'polaroid', 'taped', 'torn')),
  board_note TEXT NOT NULL DEFAULT '',
  caption_font TEXT NOT NULL DEFAULT 'hand',
  caption_size_pt REAL NOT NULL DEFAULT 15,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS board_elements (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'section', 'arrow', 'decor', 'stroke')),
  z INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS board_snaps (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  source_kind TEXT NOT NULL CHECK (source_kind IN ('placement', 'note', 'section', 'arrow', 'decor', 'stroke')),
  source_id TEXT NOT NULL,
  source_anchor TEXT NOT NULL,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('placement', 'note', 'section', 'arrow', 'decor', 'stroke')),
  target_id TEXT NOT NULL,
  target_anchor TEXT NOT NULL,
  target_rx REAL NOT NULL DEFAULT 0.5,
  target_ry REAL NOT NULL DEFAULT 0.5,
  offset_x REAL NOT NULL DEFAULT 0,
  offset_y REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_placements_delete_snaps
AFTER DELETE ON placements
BEGIN
  DELETE FROM board_snaps
  WHERE (source_kind = 'placement' AND source_id = OLD.id)
     OR (target_kind = 'placement' AND target_id = OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS trg_board_elements_delete_snaps
AFTER DELETE ON board_elements
BEGIN
  DELETE FROM board_snaps
  WHERE (source_kind = OLD.kind AND source_id = OLD.id)
     OR (target_kind = OLD.kind AND target_id = OLD.id);
END;

CREATE INDEX IF NOT EXISTS idx_library_items_created_at
  ON library_items(created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_library_items_updated_at
  ON library_items(updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_item_tags_tag
  ON library_item_tags(tag_id);

CREATE INDEX IF NOT EXISTS idx_placements_board
  ON placements(board_id);

CREATE INDEX IF NOT EXISTS idx_placements_item
  ON placements(library_item_id);

CREATE INDEX IF NOT EXISTS idx_board_elements_board
  ON board_elements(board_id);

CREATE INDEX IF NOT EXISTS idx_board_snaps_board
  ON board_snaps(board_id);
