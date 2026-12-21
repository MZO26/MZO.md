import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

function openDatabase() {
  const rawPath = process.env["NOTES_DB_PATH"]?.trim();
  if (!rawPath) {
    console.error("[MCP]: NOTES_DB_PATH is not set");
    process.exit(1);
  }
  const dbPath = path.resolve(rawPath);
  if (!fs.existsSync(dbPath)) {
    console.error(`[MCP]: DB not found: ${dbPath}`);
    process.exit(1);
  }
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true });
    db.exec("PRAGMA busy_timeout = 5000;");
    const ready = ensureSchemaReady(db);
    if (!ready) process.exit(1);
    return db;
  } catch (error) {
    console.error(`[MCP]: Couldn't open db at (${dbPath}):`, error);
    process.exit(1);
  }
}

function ensureSchemaReady(db: DatabaseSync): boolean {
  const rows = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('notes', 'notes_fts', 'note_tags', 'note_tasks')`,
    )
    .all();
  if (rows.length < 4) {
    console.error(
      "[MCP]: DB schema not ready (notes / notes_fts / note_tags / note_tasks missing). Please start the app at least once",
    );
    return false;
  }
  return true;
}

const db = openDatabase();

export const allowAll = process.env["MCP_ALLOW_ALL"] === "1";

const NOT_PRIVATE = `NOT EXISTS (
  SELECT 1 FROM note_tags nt
  WHERE nt.note_id = n.id AND nt.tag_name = 'private'
)`;

const MCP_TAG_FILTER = allowAll
  ? NOT_PRIVATE
  : `EXISTS (
  SELECT 1 FROM note_tags nt
  WHERE nt.note_id = n.id AND nt.tag_name = 'mcp'
) AND ${NOT_PRIVATE}`;

const listNotesStmt = db.prepare(`
  SELECT n.id, n.title, n.created_at, 
  n.updated_at
  FROM notes n
  WHERE ${MCP_TAG_FILTER}
  ORDER BY n.created_at DESC
  LIMIT $limit
`);

const getNoteByIdStmt = db.prepare(`
  SELECT n.id, n.title, n.content, n.created_at, 
  n.updated_at
  FROM notes n
  WHERE n.id = $id AND ${MCP_TAG_FILTER}
`);

const getNoteByTitleStmt = db.prepare(`
  SELECT n.id, n.title, n.content, n.created_at, 
  n.updated_at
  FROM notes n
  WHERE n.title = $title COLLATE NOCASE AND ${MCP_TAG_FILTER}
  ORDER BY n.created_at DESC
  LIMIT 1
`);

const listTasksStmt = db.prepare(`
  SELECT t.note_id, n.title AS note_title, t.task_text,
  t.task_checked, n.updated_at
  FROM note_tasks t
  JOIN notes n ON n.id = t.note_id
  WHERE (${MCP_TAG_FILTER})
    AND ($id IS NULL or t.note_id = $id)
    AND ($checked IS NULL OR t.task_checked = $checked)
    AND (
      $query IS NULL
      OR t.task_text LIKE '%' || $query || '%' ESCAPE '\\'
      OR n.title LIKE '%' || $query || '%' ESCAPE '\\'
    )
    AND (
      $updated_before IS NULL 
      OR n.updated_at < $updated_before
    )
  ORDER BY t.task_checked ASC, n.updated_at DESC, t.note_id ASC
  LIMIT $limit
`);

const ftsStmt = db.prepare(`
  SELECT n.id, n.title,
    snippet(notes_fts, 1, '**', '**', '...', 32) AS search_match
  FROM notes_fts
  JOIN notes n ON n.rowid = notes_fts.rowid
  WHERE notes_fts MATCH $ftsQuery AND ${MCP_TAG_FILTER}
  ORDER BY notes_fts.rank ASC
  LIMIT 5
`);

export { db, ftsStmt, getNoteByIdStmt, getNoteByTitleStmt, listNotesStmt, listTasksStmt };
