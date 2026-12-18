DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '生活',
  asked_by TEXT NOT NULL DEFAULT '',
  curiosity INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'waiting',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE explorations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER,
  title TEXT NOT NULL,
  planned_date TEXT,
  duration_min INTEGER,
  materials TEXT NOT NULL DEFAULT '',
  steps_json TEXT NOT NULL DEFAULT '[]',
  safety TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planned',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exploration_id INTEGER,
  kind TEXT NOT NULL DEFAULT 'process',
  content TEXT NOT NULL DEFAULT '',
  image_blob_key TEXT,
  created_at INTEGER NOT NULL
);
