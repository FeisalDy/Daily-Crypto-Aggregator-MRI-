CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,       -- ISO 8601 date-time e.g. "2025-12-05T00:00:00Z"
  run_date TEXT NOT NULL UNIQUE,  -- date string like "2025-12-05" (one row per day)
  status TEXT NOT NULL,           -- "ok" | "incomplete" | "failed"
  report_json TEXT NOT NULL       -- JSON string with your computed fields
);
CREATE INDEX IF NOT EXISTS idx_reports_run_date ON reports(run_date);
