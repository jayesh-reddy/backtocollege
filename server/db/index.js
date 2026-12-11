import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

const DB_MODE = (process.env.DB_MODE || (process.env.DATABASE_URL ? 'postgres' : 'sqlite')).toLowerCase();

let sqliteDb = null;
let pgPool = null;

function normalizeRegNo(regNo = '') {
  return String(regNo).trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Initialize database connection and ensure schema exists.
 */
export async function initDb() {
  if (DB_MODE === 'postgres') {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is required when DB_MODE=postgres');
    }
    const { default: pg } = await import('pg');
    pgPool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
    });
    await pgPool.query('SELECT 1');
    console.log('[DB] Connected to PostgreSQL');
    return;
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const dbPath = path.join(DATA_DIR, 'back-to-college.db');
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS uploaders (
      register_number TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      batch TEXT DEFAULT '',
      department TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      register_number TEXT NOT NULL,
      uploader_name TEXT NOT NULL,
      batch TEXT DEFAULT '',
      department TEXT DEFAULT '',
      event_tag TEXT DEFAULT 'Campus',
      caption TEXT DEFAULT '',
      media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
      mime_type TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      width INTEGER,
      height INTEGER,
      duration_seconds REAL,
      storage_key TEXT NOT NULL,
      thumbnail_key TEXT,
      storage_provider TEXT NOT NULL DEFAULT 'local',
      created_at TEXT NOT NULL,
      FOREIGN KEY (register_number) REFERENCES uploaders(register_number) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_memories_reg_no ON memories (register_number, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_memories_created_at ON memories (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_memories_event_tag ON memories (event_tag);

    CREATE TABLE IF NOT EXISTS memory_feedback (
      id TEXT PRIMARY KEY,
      memory_id TEXT NOT NULL,
      author_name TEXT DEFAULT 'Anonymous Alumnus',
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_feedback_memory ON memory_feedback (memory_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS memory_reactions (
      memory_id TEXT NOT NULL,
      reaction_type TEXT NOT NULL CHECK (reaction_type IN ('heart', 'laugh', 'nostalgic')),
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (memory_id, reaction_type),
      FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_memories (
      visitor_id TEXT NOT NULL,
      memory_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (visitor_id, memory_id),
      FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
    );
  `);

  console.log(`[DB] Connected to SQLite (${dbPath})`);
}

export function getDbMode() {
  return DB_MODE;
}

function attachMediaUrls(row) {
  if (!row) return null;
  return {
    id: row.id,
    registerNumber: row.register_number,
    uploaderName: row.uploader_name,
    batch: row.batch || '',
    department: row.department || '',
    eventTag: row.event_tag || 'Campus',
    caption: row.caption || '',
    mediaType: row.media_type,
    mimeType: row.mime_type,
    originalFilename: row.original_filename,
    fileSize: Number(row.file_size || 0),
    width: row.width ? Number(row.width) : null,
    height: row.height ? Number(row.height) : null,
    durationSeconds: row.duration_seconds ? Number(row.duration_seconds) : null,
    storageKey: row.storage_key,
    thumbnailKey: row.thumbnail_key,
    storageProvider: row.storage_provider,
    mediaUrl: `/api/memories/${row.id}/media`,
    thumbnailUrl: row.thumbnail_key ? `/api/memories/${row.id}/thumbnail` : `/api/memories/${row.id}/media`,
    downloadUrl: `/api/memories/${row.id}/download`,
    reactions: {
      heart: Number(row.heart_count || 0),
      laugh: Number(row.laugh_count || 0),
      nostalgic: Number(row.nostalgic_count || 0),
    },
    feedbackCount: Number(row.feedback_count || 0),
    createdAt: row.created_at,
  };
}

function buildFilterSql({ registerNumber, search, mediaType, batch, eventTag }, isPg = false) {
  const clauses = [];
  const params = [];
  const pushParam = (val) => {
    params.push(val);
    return isPg ? `$${params.length}` : '?';
  };

  if (registerNumber && registerNumber.trim()) {
    const ph = pushParam(normalizeRegNo(registerNumber));
    clauses.push(`UPPER(m.register_number) = ${ph}`);
  }
  if (mediaType && (mediaType === 'image' || mediaType === 'video')) {
    const ph = pushParam(mediaType);
    clauses.push(`m.media_type = ${ph}`);
  }
  if (batch && batch.trim() && batch !== 'ALL') {
    const ph = pushParam(batch.trim());
    clauses.push(`m.batch = ${ph}`);
  }
  if (eventTag && eventTag.trim() && eventTag !== 'ALL') {
    const ph = pushParam(eventTag.trim());
    clauses.push(`LOWER(m.event_tag) = LOWER(${ph})`);
  }
  if (search && search.trim()) {
    const term = `%${search.trim().toLowerCase()}%`;
    const p1 = pushParam(term);
    const p2 = pushParam(term);
    const p3 = pushParam(term);
    const p4 = pushParam(term);
    clauses.push(
      `(LOWER(m.register_number) LIKE ${p1} OR LOWER(m.uploader_name) LIKE ${p2} OR LOWER(m.caption) LIKE ${p3} OR LOWER(m.event_tag) LIKE ${p4})`
    );
  }

  return {
    whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
  };
}

const ENRICHED_SELECT = `
  SELECT
    m.*,
    COALESCE((SELECT count FROM memory_reactions r WHERE r.memory_id = m.id AND r.reaction_type = 'heart'), 0) AS heart_count,
    COALESCE((SELECT count FROM memory_reactions r WHERE r.memory_id = m.id AND r.reaction_type = 'laugh'), 0) AS laugh_count,
    COALESCE((SELECT count FROM memory_reactions r WHERE r.memory_id = m.id AND r.reaction_type = 'nostalgic'), 0) AS nostalgic_count,
    COALESCE((SELECT COUNT(*) FROM memory_feedback f WHERE f.memory_id = m.id), 0) AS feedback_count
  FROM memories m
`;

export async function upsertUploader({ registerNumber, name, batch = '', department = '' }) {
  const regNo = normalizeRegNo(registerNumber);
  const cleanName = String(name).trim();
  const now = new Date().toISOString();

  if (DB_MODE === 'postgres') {
    await pgPool.query(
      `INSERT INTO uploaders (register_number, name, batch, department, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $5)
       ON CONFLICT (register_number) DO UPDATE SET
         name = EXCLUDED.name,
         batch = CASE WHEN EXCLUDED.batch <> '' THEN EXCLUDED.batch ELSE uploaders.batch END,
         department = CASE WHEN EXCLUDED.department <> '' THEN EXCLUDED.department ELSE uploaders.department END,
         updated_at = EXCLUDED.updated_at`,
      [regNo, cleanName, batch.trim(), department.trim(), now]
    );
    return { registerNumber: regNo, name: cleanName, batch: batch.trim(), department: department.trim() };
  }

  const stmt = sqliteDb.prepare(`
    INSERT INTO uploaders (register_number, name, batch, department, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (register_number) DO UPDATE SET
      name = excluded.name,
      batch = CASE WHEN excluded.batch <> '' THEN excluded.batch ELSE uploaders.batch END,
      department = CASE WHEN excluded.department <> '' THEN excluded.department ELSE uploaders.department END,
      updated_at = excluded.updated_at
  `);
  stmt.run(regNo, cleanName, batch.trim(), department.trim(), now, now);
  return { registerNumber: regNo, name: cleanName, batch: batch.trim(), department: department.trim() };
}

export async function insertMemory(record) {
  const id = record.id || crypto.randomUUID();
  const now = record.createdAt || new Date().toISOString();
  const regNo = normalizeRegNo(record.registerNumber);

  await upsertUploader({
    registerNumber: regNo,
    name: record.uploaderName,
    batch: record.batch,
    department: record.department,
  });

  if (DB_MODE === 'postgres') {
    await pgPool.query(
      `INSERT INTO memories (
        id, register_number, uploader_name, batch, department, event_tag, caption,
        media_type, mime_type, original_filename, file_size, width, height, duration_seconds,
        storage_key, thumbnail_key, storage_provider, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        id,
        regNo,
        record.uploaderName.trim(),
        (record.batch || '').trim(),
        (record.department || '').trim(),
        (record.eventTag || 'Campus').trim(),
        (record.caption || '').trim(),
        record.mediaType,
        record.mimeType,
        record.originalFilename,
        record.fileSize || 0,
        record.width || null,
        record.height || null,
        record.durationSeconds || null,
        record.storageKey,
        record.thumbnailKey || null,
        record.storageProvider || 'local',
        now,
      ]
    );
  } else {
    sqliteDb
      .prepare(
        `INSERT INTO memories (
          id, register_number, uploader_name, batch, department, event_tag, caption,
          media_type, mime_type, original_filename, file_size, width, height, duration_seconds,
          storage_key, thumbnail_key, storage_provider, created_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      )
      .run(
        id,
        regNo,
        record.uploaderName.trim(),
        (record.batch || '').trim(),
        (record.department || '').trim(),
        (record.eventTag || 'Campus').trim(),
        (record.caption || '').trim(),
        record.mediaType,
        record.mimeType,
        record.originalFilename,
        record.fileSize || 0,
        record.width || null,
        record.height || null,
        record.durationSeconds || null,
        record.storageKey,
        record.thumbnailKey || null,
        record.storageProvider || 'local',
        now
      );
  }

  return getMemoryById(id);
}

export async function getMemoryById(id) {
  if (DB_MODE === 'postgres') {
    const { rows } = await pgPool.query(`${ENRICHED_SELECT} WHERE m.id = $1`, [id]);
    return attachMediaUrls(rows[0]);
  }
  const row = sqliteDb.prepare(`${ENRICHED_SELECT} WHERE m.id = ?`).get(id);
  return attachMediaUrls(row);
}

export async function listMemories({
  registerNumber = '',
  search = '',
  mediaType = '',
  batch = '',
  eventTag = '',
  page = 1,
  limit = 48,
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(200, Math.max(1, Number(limit) || 48));
  const offset = (safePage - 1) * safeLimit;
  const isPg = DB_MODE === 'postgres';

  const { whereSql, params } = buildFilterSql({ registerNumber, search, mediaType, batch, eventTag }, isPg);

  if (isPg) {
    const countRes = await pgPool.query(`SELECT COUNT(*)::int AS total FROM memories m ${whereSql}`, params);
    const total = countRes.rows[0]?.total || 0;
    const listParams = [...params, safeLimit, offset];
    const { rows } = await pgPool.query(
      `${ENRICHED_SELECT} ${whereSql} ORDER BY m.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return {
      items: rows.map(attachMediaUrls),
      total,
      page: safePage,
      limit: safeLimit,
      hasMore: offset + rows.length < total,
    };
  }

  const countRow = sqliteDb.prepare(`SELECT COUNT(*) AS total FROM memories m ${whereSql}`).get(...params);
  const total = Number(countRow?.total || 0);
  const rows = sqliteDb
    .prepare(`${ENRICHED_SELECT} ${whereSql} ORDER BY m.created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, safeLimit, offset);

  return {
    items: rows.map(attachMediaUrls),
    total,
    page: safePage,
    limit: safeLimit,
    hasMore: offset + rows.length < total,
  };
}

/**
 * Returns uploaders one-by-one along with their memories so the 3D showcase
 * can smoothly present each uploader chapter sequentially.
 */
export async function listUploadersShowcase(filters = {}) {
  const isPg = DB_MODE === 'postgres';
  const { whereSql, params } = buildFilterSql(filters, isPg);

  let memoryRows = [];
  let uploaderRows = [];

  if (isPg) {
    const memRes = await pgPool.query(
      `${ENRICHED_SELECT} ${whereSql} ORDER BY m.created_at ASC`,
      params
    );
    memoryRows = memRes.rows.map(attachMediaUrls);
    const upRes = await pgPool.query(`SELECT * FROM uploaders ORDER BY created_at ASC`);
    uploaderRows = upRes.rows;
  } else {
    memoryRows = sqliteDb
      .prepare(`${ENRICHED_SELECT} ${whereSql} ORDER BY m.created_at ASC`)
      .all(...params)
      .map(attachMediaUrls);
    uploaderRows = sqliteDb.prepare(`SELECT * FROM uploaders ORDER BY created_at ASC`).all();
  }

  const uploaderMap = new Map();
  for (const u of uploaderRows) {
    uploaderMap.set(u.register_number, {
      registerNumber: u.register_number,
      name: u.name,
      batch: u.batch || '',
      department: u.department || '',
      createdAt: u.created_at,
      memories: [],
    });
  }

  for (const mem of memoryRows) {
    if (!uploaderMap.has(mem.registerNumber)) {
      uploaderMap.set(mem.registerNumber, {
        registerNumber: mem.registerNumber,
        name: mem.uploaderName,
        batch: mem.batch,
        department: mem.department,
        createdAt: mem.createdAt,
        memories: [],
      });
    }
    uploaderMap.get(mem.registerNumber).memories.push(mem);
  }

  const uploaders = Array.from(uploaderMap.values()).filter((u) => u.memories.length > 0);
  return uploaders;
}

export async function getUploaderShowcaseByRegNo(registerNumber) {
  const regNo = normalizeRegNo(registerNumber);
  const uploaders = await listUploadersShowcase({ registerNumber: regNo });
  if (uploaders.length > 0) return uploaders[0];

  if (DB_MODE === 'postgres') {
    const { rows } = await pgPool.query(`SELECT * FROM uploaders WHERE UPPER(register_number) = $1`, [regNo]);
    if (!rows[0]) return null;
    return {
      registerNumber: rows[0].register_number,
      name: rows[0].name,
      batch: rows[0].batch || '',
      department: rows[0].department || '',
      createdAt: rows[0].created_at,
      memories: [],
    };
  }
  const row = sqliteDb.prepare(`SELECT * FROM uploaders WHERE UPPER(register_number) = ?`).get(regNo);
  if (!row) return null;
  return {
    registerNumber: row.register_number,
    name: row.name,
    batch: row.batch || '',
    department: row.department || '',
    createdAt: row.created_at,
    memories: [],
  };
}

export async function getFilterOptions() {
  if (DB_MODE === 'postgres') {
    const batches = await pgPool.query(`SELECT DISTINCT batch FROM memories WHERE batch <> '' ORDER BY batch DESC`);
    const tags = await pgPool.query(`SELECT DISTINCT event_tag FROM memories WHERE event_tag <> '' ORDER BY event_tag ASC`);
    return {
      batches: batches.rows.map((r) => r.batch),
      eventTags: tags.rows.map((r) => r.event_tag),
    };
  }
  const batches = sqliteDb.prepare(`SELECT DISTINCT batch FROM memories WHERE batch <> '' ORDER BY batch DESC`).all();
  const tags = sqliteDb.prepare(`SELECT DISTINCT event_tag FROM memories WHERE event_tag <> '' ORDER BY event_tag ASC`).all();
  return {
    batches: batches.map((r) => r.batch),
    eventTags: tags.map((r) => r.event_tag),
  };
}

export async function getFeedbackForMemory(memoryId) {
  if (DB_MODE === 'postgres') {
    const { rows } = await pgPool.query(
      `SELECT id, memory_id, author_name, comment, created_at
       FROM memory_feedback WHERE memory_id = $1 ORDER BY created_at DESC`,
      [memoryId]
    );
    return rows.map((r) => ({
      id: r.id,
      memoryId: r.memory_id,
      authorName: r.author_name || 'Anonymous Alumnus',
      comment: r.comment,
      createdAt: r.created_at,
    }));
  }
  const rows = sqliteDb
    .prepare(
      `SELECT id, memory_id, author_name, comment, created_at
       FROM memory_feedback WHERE memory_id = ? ORDER BY created_at DESC`
    )
    .all(memoryId);
  return rows.map((r) => ({
    id: r.id,
    memoryId: r.memory_id,
    authorName: r.author_name || 'Anonymous Alumnus',
    comment: r.comment,
    createdAt: r.created_at,
  }));
}

export async function addFeedback({ memoryId, authorName, comment }) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const cleanAuthor = String(authorName || '').trim() || 'Anonymous Alumnus';
  const cleanComment = String(comment || '').trim();

  if (DB_MODE === 'postgres') {
    await pgPool.query(
      `INSERT INTO memory_feedback (id, memory_id, author_name, comment, created_at) VALUES ($1, $2, $3, $4, $5)`,
      [id, memoryId, cleanAuthor, cleanComment, now]
    );
  } else {
    sqliteDb
      .prepare(`INSERT INTO memory_feedback (id, memory_id, author_name, comment, created_at) VALUES (?, ?, ?, ?, ?)`)
      .run(id, memoryId, cleanAuthor, cleanComment, now);
  }

  return {
    id,
    memoryId,
    authorName: cleanAuthor,
    comment: cleanComment,
    createdAt: now,
  };
}

export async function incrementReaction({ memoryId, reactionType, delta = 1 }) {
  if (!['heart', 'laugh', 'nostalgic'].includes(reactionType)) {
    throw new Error('Invalid reaction type');
  }
  const inc = Math.max(1, Math.floor(Number(delta) || 1));

  if (DB_MODE === 'postgres') {
    await pgPool.query(
      `INSERT INTO memory_reactions (memory_id, reaction_type, count)
       VALUES ($1, $2, $3)
       ON CONFLICT (memory_id, reaction_type)
       DO UPDATE SET count = memory_reactions.count + $3`,
      [memoryId, reactionType, inc]
    );
    const { rows } = await pgPool.query(
      `SELECT reaction_type, count FROM memory_reactions WHERE memory_id = $1`,
      [memoryId]
    );
    const out = { heart: 0, laugh: 0, nostalgic: 0 };
    for (const r of rows) out[r.reaction_type] = Number(r.count);
    return out;
  }

  sqliteDb
    .prepare(
      `INSERT INTO memory_reactions (memory_id, reaction_type, count)
       VALUES (?, ?, ?)
       ON CONFLICT (memory_id, reaction_type)
       DO UPDATE SET count = count + ?`
    )
    .run(memoryId, reactionType, inc, inc);

  const rows = sqliteDb
    .prepare(`SELECT reaction_type, count FROM memory_reactions WHERE memory_id = ?`)
    .all(memoryId);
  const out = { heart: 0, laugh: 0, nostalgic: 0 };
  for (const r of rows) out[r.reaction_type] = Number(r.count);
  return out;
}

export async function listSavedMemories(visitorId) {
  if (!visitorId) return [];
  if (DB_MODE === 'postgres') {
    const { rows } = await pgPool.query(
      `${ENRICHED_SELECT}
       INNER JOIN saved_memories s ON s.memory_id = m.id
       WHERE s.visitor_id = $1
       ORDER BY s.created_at DESC`,
      [visitorId]
    );
    return rows.map(attachMediaUrls);
  }
  const rows = sqliteDb
    .prepare(
      `${ENRICHED_SELECT}
       INNER JOIN saved_memories s ON s.memory_id = m.id
       WHERE s.visitor_id = ?
       ORDER BY s.created_at DESC`
    )
    .all(visitorId);
  return rows.map(attachMediaUrls);
}

export async function toggleSavedMemory({ visitorId, memoryId }) {
  const now = new Date().toISOString();
  if (DB_MODE === 'postgres') {
    const existing = await pgPool.query(
      `SELECT 1 FROM saved_memories WHERE visitor_id = $1 AND memory_id = $2`,
      [visitorId, memoryId]
    );
    if (existing.rows.length > 0) {
      await pgPool.query(`DELETE FROM saved_memories WHERE visitor_id = $1 AND memory_id = $2`, [visitorId, memoryId]);
      return { saved: false };
    }
    await pgPool.query(
      `INSERT INTO saved_memories (visitor_id, memory_id, created_at) VALUES ($1, $2, $3)`,
      [visitorId, memoryId, now]
    );
    return { saved: true };
  }

  const existing = sqliteDb
    .prepare(`SELECT 1 FROM saved_memories WHERE visitor_id = ? AND memory_id = ?`)
    .get(visitorId, memoryId);
  if (existing) {
    sqliteDb.prepare(`DELETE FROM saved_memories WHERE visitor_id = ? AND memory_id = ?`).run(visitorId, memoryId);
    return { saved: false };
  }
  sqliteDb
    .prepare(`INSERT INTO saved_memories (visitor_id, memory_id, created_at) VALUES (?, ?, ?)`)
    .run(visitorId, memoryId, now);
  return { saved: true };
}
