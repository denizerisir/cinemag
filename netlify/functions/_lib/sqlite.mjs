import fs from "node:fs/promises";
import path from "node:path";

const LOCAL_DATA_DIR = path.resolve(process.cwd(), ".data");
const LOCAL_SQLITE_FILE = path.join(LOCAL_DATA_DIR, "cinemag.db");

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS articles (
    id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL DEFAULT 0,
    type TEXT,
    category TEXT,
    sub_category TEXT,
    title TEXT,
    original_title TEXT,
    summary TEXT,
    content TEXT,
    image_url TEXT,
    source TEXT,
    source_url TEXT,
    publish_date TEXT,
    translated_by_gemini INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS archive_records (
    archive_id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL DEFAULT 0,
    original_id TEXT,
    version TEXT,
    title TEXT,
    category TEXT,
    source TEXT,
    archived_at TEXT,
    payload_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ig_drafts (
    draft_id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL DEFAULT 0,
    source_item_id TEXT,
    format TEXT,
    tone TEXT,
    created_at TEXT,
    payload_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sync_logs (
    sync_id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL DEFAULT 0,
    timestamp TEXT,
    payload_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS restore_logs (
    restore_id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL DEFAULT 0,
    restored_at TEXT,
    payload_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category)`,
  `CREATE INDEX IF NOT EXISTS idx_articles_source_url ON articles(source_url)`
];

function safeJsonParse(str, fallback = null) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function buildWriteStatements(dbPayload, updatedAt, updatedBy) {
  const statements = [
    { sql: "DELETE FROM articles", args: [] },
    { sql: "DELETE FROM archive_records", args: [] },
    { sql: "DELETE FROM ig_drafts", args: [] },
    { sql: "DELETE FROM sync_logs", args: [] },
    { sql: "DELETE FROM restore_logs", args: [] }
  ];

  const articles = Array.isArray(dbPayload?.articles) ? dbPayload.articles : [];
  const seenArticleIds = new Set();
  articles.forEach((item, idx) => {
    const id = String(item?.id || "").trim();
    if (!id || seenArticleIds.has(id)) return;
    seenArticleIds.add(id);
    statements.push({
      sql: `INSERT INTO articles (
        id, sort_order, type, category, sub_category, title, original_title,
        summary, content, image_url, source, source_url, publish_date,
        translated_by_gemini, payload_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        idx,
        String(item.type || ""),
        String(item.category || ""),
        String(item.subCategory || ""),
        String(item.title || ""),
        String(item.originalTitle || ""),
        String(item.summary || item.synopsis || item.purpose || ""),
        String(item.content || ""),
        String(item.imageUrl || ""),
        String(item.source || ""),
        String(item.sourceUrl || ""),
        String(item.publishDate || ""),
        item.translatedByGemini ? 1 : 0,
        JSON.stringify(item),
        updatedAt
      ]
    });
  });

  const archives = Array.isArray(dbPayload?.archive_records) ? dbPayload.archive_records : [];
  const seenArchiveIds = new Set();
  archives.forEach((rec, idx) => {
    const archiveId = String(rec?.archiveId || "").trim();
    if (!archiveId || seenArchiveIds.has(archiveId)) return;
    seenArchiveIds.add(archiveId);
    statements.push({
      sql: `INSERT INTO archive_records (
        archive_id, sort_order, original_id, version, title, category, source, archived_at, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        archiveId,
        idx,
        String(rec.originalId || ""),
        String(rec.version || ""),
        String(rec.title || ""),
        String(rec.category || ""),
        String(rec.source || ""),
        String(rec.archivedAt || ""),
        JSON.stringify(rec)
      ]
    });
  });

  const drafts = Array.isArray(dbPayload?.ig_drafts) ? dbPayload.ig_drafts : [];
  const seenDraftIds = new Set();
  drafts.forEach((draft, idx) => {
    const draftId = String(draft?.draftId || "").trim();
    if (!draftId || seenDraftIds.has(draftId)) return;
    seenDraftIds.add(draftId);
    statements.push({
      sql: `INSERT INTO ig_drafts (
        draft_id, sort_order, source_item_id, format, tone, created_at, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        draftId,
        idx,
        String(draft?.sourceItem?.id || ""),
        String(draft?.format || ""),
        String(draft?.tone || ""),
        String(draft?.createdAt || ""),
        JSON.stringify(draft)
      ]
    });
  });

  const syncLogs = Array.isArray(dbPayload?.sync_logs) ? dbPayload.sync_logs : [];
  const seenSyncIds = new Set();
  syncLogs.forEach((log, idx) => {
    const syncId = String(log?.syncId || `SYNC-${idx}`).trim();
    if (!syncId || seenSyncIds.has(syncId)) return;
    seenSyncIds.add(syncId);
    statements.push({
      sql: `INSERT INTO sync_logs (sync_id, sort_order, timestamp, payload_json) VALUES (?, ?, ?, ?)`,
      args: [syncId, idx, String(log?.timestamp || ""), JSON.stringify(log)]
    });
  });

  const restoreLogs = Array.isArray(dbPayload?.restore_logs) ? dbPayload.restore_logs : [];
  const seenRestoreIds = new Set();
  restoreLogs.forEach((log, idx) => {
    const restoreId = String(log?.restoreId || `RST-${idx}`).trim();
    if (!restoreId || seenRestoreIds.has(restoreId)) return;
    seenRestoreIds.add(restoreId);
    statements.push({
      sql: `INSERT INTO restore_logs (restore_id, sort_order, restored_at, payload_json) VALUES (?, ?, ?, ?)`,
      args: [restoreId, idx, String(log?.restoredAt || ""), JSON.stringify(log)]
    });
  });

  const settings = dbPayload?.settings || {
    backendUrl: "/api/refresh",
    lastSyncAt: null,
    autoUpdateDisabled: true
  };

  const metaEntries = [
    ["settings", JSON.stringify(settings)],
    ["updatedAt", JSON.stringify(updatedAt || null)],
    ["updatedBy", JSON.stringify(updatedBy || null)]
  ];
  for (const [key, valueJson] of metaEntries) {
    statements.push({
      sql: `INSERT OR REPLACE INTO app_meta (key, value_json, updated_at) VALUES (?, ?, ?)`,
      args: [key, valueJson, updatedAt]
    });
  }

  return statements;
}

function assembleSnapshot({
  articleRows = [],
  archiveRows = [],
  draftRows = [],
  syncRows = [],
  restoreRows = [],
  metaRows = []
}) {
  if (
    metaRows.length === 0 &&
    articleRows.length === 0 &&
    archiveRows.length === 0 &&
    draftRows.length === 0 &&
    syncRows.length === 0 &&
    restoreRows.length === 0
  ) {
    return null;
  }

  const metaMap = new Map();
  for (const row of metaRows) {
    metaMap.set(row.key, safeJsonParse(row.value_json, null));
  }

  return {
    articles: articleRows.map(r => safeJsonParse(r.payload_json, null)).filter(Boolean),
    archive_records: archiveRows.map(r => safeJsonParse(r.payload_json, null)).filter(Boolean),
    ig_drafts: draftRows.map(r => safeJsonParse(r.payload_json, null)).filter(Boolean),
    sync_logs: syncRows.map(r => safeJsonParse(r.payload_json, null)).filter(Boolean),
    restore_logs: restoreRows.map(r => safeJsonParse(r.payload_json, null)).filter(Boolean),
    settings: metaMap.get("settings") || {
      backendUrl: "/api/refresh",
      lastSyncAt: null,
      autoUpdateDisabled: true
    },
    updatedAt: metaMap.get("updatedAt") || null,
    updatedBy: metaMap.get("updatedBy") || null
  };
}

/* ==================== LOCAL NODE:SQLITE ADAPTER ==================== */

async function openLocalDatabase() {
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  const sqliteSpecifier = "node:sqlite";
  const { DatabaseSync } = await import(sqliteSpecifier);
  const db = new DatabaseSync(LOCAL_SQLITE_FILE);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA synchronous = NORMAL;");
  db.exec("PRAGMA temp_store = MEMORY;");
  db.exec("PRAGMA busy_timeout = 5000;");
  for (const sql of SCHEMA_STATEMENTS) {
    db.exec(sql);
  }
  return db;
}

function queryLocalTables(db) {
  const articleRows = db.prepare("SELECT payload_json FROM articles ORDER BY sort_order ASC").all();
  const archiveRows = db.prepare("SELECT payload_json FROM archive_records ORDER BY sort_order ASC").all();
  const draftRows = db.prepare("SELECT payload_json FROM ig_drafts ORDER BY sort_order ASC").all();
  const syncRows = db.prepare("SELECT payload_json FROM sync_logs ORDER BY sort_order ASC").all();
  const restoreRows = db.prepare("SELECT payload_json FROM restore_logs ORDER BY sort_order ASC").all();
  const metaRows = db.prepare("SELECT key, value_json FROM app_meta").all();

  return assembleSnapshot({
    articleRows,
    archiveRows,
    draftRows,
    syncRows,
    restoreRows,
    metaRows
  });
}

export async function readLocalSqliteDB() {
  const db = await openLocalDatabase();
  try {
    return queryLocalTables(db);
  } finally {
    db.close();
  }
}

export async function writeLocalSqliteDB(dbPayload, updatedAt, updatedBy) {
  const db = await openLocalDatabase();
  const statements = buildWriteStatements(dbPayload, updatedAt, updatedBy);
  const stmtCache = new Map();
  try {
    db.exec("BEGIN IMMEDIATE");
    for (const item of statements) {
      let prepared = stmtCache.get(item.sql);
      if (!prepared) {
        prepared = db.prepare(item.sql);
        stmtCache.set(item.sql, prepared);
      }
      prepared.run(...item.args);
    }
    db.exec("COMMIT");
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {}
    throw err;
  } finally {
    db.close();
  }
}
