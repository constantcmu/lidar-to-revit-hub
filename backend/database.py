import json
import os
import sqlite3
from datetime import datetime, timezone
from typing import Any

STORAGE_DIR = os.path.abspath(
    os.environ.get("LIDAR_STORAGE_DIR") or os.path.join(os.path.dirname(__file__), "storage")
)
os.makedirs(STORAGE_DIR, exist_ok=True)
DB_PATH = os.path.join(STORAGE_DIR, "projects.sqlite")


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    raw_meta = d.get("metadata_json") or "{}"
    try:
        d["metadata"] = json.loads(raw_meta)
    except (ValueError, TypeError):
        d["metadata"] = {}
    return d


def init_db() -> None:
    os.makedirs(STORAGE_DIR, exist_ok=True)
    with get_conn() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                file_type TEXT NOT NULL,
                original_filename TEXT NOT NULL,
                raw_path TEXT NOT NULL,
                preview_path TEXT,
                export_path TEXT,
                point_count INTEGER DEFAULT 0,
                file_size_bytes INTEGER DEFAULT 0,
                status TEXT DEFAULT 'uploaded',
                metadata_json TEXT DEFAULT '{}',
                scan_date TEXT,
                created_at TEXT NOT NULL
            )
        """)
        cols = {r[1] for r in conn.execute("PRAGMA table_info(projects)").fetchall()}
        if "scan_date" not in cols:
            conn.execute("ALTER TABLE projects ADD COLUMN scan_date TEXT")


def create_project(rec: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    scan_date = rec.get("scan_date") or now
    with get_conn() as conn:
        conn.execute(
            """INSERT INTO projects
               (id, name, file_type, original_filename, raw_path, preview_path, export_path,
                point_count, file_size_bytes, status, metadata_json, scan_date, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                rec["id"],
                rec["name"],
                rec["file_type"],
                rec["original_filename"],
                rec["raw_path"],
                rec.get("preview_path"),
                rec.get("export_path"),
                rec.get("point_count", 0),
                rec.get("file_size_bytes", 0),
                rec.get("status", "uploaded"),
                json.dumps(rec.get("metadata", {})),
                scan_date,
                now,
            ),
        )
    return get_project(rec["id"])  # type: ignore[return-value]


def list_projects() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM projects ORDER BY created_at DESC").fetchall()
    return [_row_to_dict(r) for r in rows]


def get_project(project_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    return _row_to_dict(row) if row else None


def update_project(project_id: str, **fields: Any) -> dict[str, Any] | None:
    if not fields:
        return get_project(project_id)
    cols = ", ".join(f"{k} = ?" for k in fields.keys())
    vals = list(fields.values()) + [project_id]
    with get_conn() as conn:
        conn.execute(f"UPDATE projects SET {cols} WHERE id = ?", vals)
    return get_project(project_id)


def delete_project(project_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
    return cur.rowcount > 0
