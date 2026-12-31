import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Pool, types } from 'pg';
import { TOOLS } from '@/lib/tools/registry';
import { CATEGORIES } from '@/lib/categories';

// Parse PostgreSQL int8/bigint (e.g. COUNT(*)) as JS numbers to match SQLite.
types.setTypeParser(20, (val) => parseInt(val, 10));

export interface DbStatement {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get: (...params: unknown[]) => Promise<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  all: (...params: unknown[]) => Promise<any[]>;
  run: (...params: unknown[]) => Promise<{ changes: number }>;
}

export interface DbClient {
  prepare: (sql: string) => DbStatement;
  exec: (sql: string) => Promise<void>;
}

export function dataDir(): string {
  const dir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  return path.isAbsolute(dir) ? dir : path.join(process.cwd(), dir);
}

export function uploadsDir(): string {
  const dir = path.join(dataDir(), 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(prefix = ''): string {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}_${id.replace(/-/g, '')}` : id;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS roles (
  name TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' REFERENCES roles(name),
  email_verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT
);
CREATE TABLE IF NOT EXISTS email_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'Wrench',
  gradient TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tools (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES categories(id),
  description TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  engine TEXT NOT NULL,
  runtime TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  icon TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  trending INTEGER NOT NULL DEFAULT 0,
  popular INTEGER NOT NULL DEFAULT 0,
  uses INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tool_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, tool_id)
);
CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tool_id TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'success',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT 'application/octet-stream',
  size INTEGER NOT NULL DEFAULT 0,
  storage_key TEXT NOT NULL,
  is_output INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS file_blobs (
  file_id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
  data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS processing_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tool_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  input_files TEXT NOT NULL DEFAULT '[]',
  output_file_id TEXT,
  output_name TEXT,
  error TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  meta TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS saved_results (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tool_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shared_results (
  id TEXT PRIMARY KEY,
  result_id TEXT NOT NULL REFERENCES saved_results(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  tool_id TEXT,
  rating INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'info',
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  priority TEXT NOT NULL DEFAULT 'normal',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_email TEXT,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  meta TEXT NOT NULL DEFAULT '{}',
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_history_user ON history(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_jobs_user ON processing_jobs(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_files_user ON files(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_results(user_id, created_at);
`;

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

/** Convert SQLite `?` placeholders to Postgres `$1, $2, ...` outside string literals. */
function toPgPlaceholders(sql: string): string {
  let idx = 0;
  let inSingle = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingle = !inSingle;
      out += ch;
    } else if (ch === '?' && !inSingle) {
      idx++;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function createPgClient(connectionString: string): DbClient {
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 10,
  });
  return {
    prepare(sql: string): DbStatement {
      const pgSql = toPgPlaceholders(sql);
      return {
        async get(...params: unknown[]) {
          const res = await pool.query(pgSql, params);
          return res.rows[0];
        },
        async all(...params: unknown[]) {
          const res = await pool.query(pgSql, params);
          return res.rows;
        },
        async run(...params: unknown[]) {
          const res = await pool.query(pgSql, params);
          return { changes: res.rowCount ?? 0 };
        },
      };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
  };
}

async function createSqliteClient(): Promise<DbClient> {
  const { DatabaseSync } = await import('node:sqlite');
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  uploadsDir();
  const file = path.join(dir, 'utilityx.db');
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return {
    prepare(sql: string): DbStatement {
      const stmt = raw.prepare(sql);
      return {
        async get(...params: unknown[]) {
          return stmt.get(...(params as never[]));
        },
        async all(...params: unknown[]) {
          return stmt.all(...(params as never[]));
        },
        async run(...params: unknown[]) {
          const res = stmt.run(...(params as never[]));
          return { changes: Number(res.changes ?? 0) };
        },
      };
    },
    async exec(sql: string) {
      raw.exec(sql);
    },
  };
}

async function seed(db: DbClient) {
  const now = nowIso();
  for (const [name, description] of [
    ['user', 'Registered member. Full free access to every tool.'],
    ['admin', 'Platform administrator. Access to the admin portal and all data.'],
  ]) {
    await db
      .prepare('INSERT INTO roles(name, description) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET description = excluded.description')
      .run(name, description);
  }

  const existingCount = ((await db.prepare('SELECT COUNT(*) AS c FROM tools').get()) as { c: number } | undefined)?.c ?? 0;
  if (existingCount >= TOOLS.length) {
    return;
  }

  const catStmt = db.prepare(
    `INSERT INTO categories(id, name, slug, description, icon, gradient, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, icon = excluded.icon, gradient = excluded.gradient, sort_order = excluded.sort_order`
  );
  for (let i = 0; i < CATEGORIES.length; i++) {
    const c = CATEGORIES[i];
    await catStmt.run(c.id, c.name, c.slug, c.description, c.icon, c.gradient, i);
  }

  const toolStmt = db.prepare(
    `INSERT INTO tools(id, slug, name, category_id, description, keywords, engine, runtime, status, icon, featured, trending, popular, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, category_id = excluded.category_id, description = excluded.description,
       keywords = excluded.keywords, engine = excluded.engine, runtime = excluded.runtime, status = excluded.status,
       icon = excluded.icon, featured = excluded.featured, trending = excluded.trending, popular = excluded.popular, updated_at = excluded.updated_at`
  );
  for (const t of TOOLS) {
    await toolStmt.run(
      t.id,
      t.slug,
      t.name,
      t.category,
      t.description,
      t.keywords.join(','),
      t.engine,
      t.runtime,
      t.status,
      t.icon || 'Wrench',
      t.featured ? 1 : 0,
      t.trending ? 1 : 0,
      t.popular ? 1 : 0,
      now,
      now
    );
  }

  const defaults: Record<string, string> = {
    site_name: 'UTILITYX',
    tagline: 'One Platform. Every Tool. Zero Cost.',
    signups_enabled: 'true',
    max_upload_mb: '50',
    file_ttl_hours: '24',
    maintenance_mode: 'false',
  };
  for (const [k, v] of Object.entries(defaults)) {
    await db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING').run(k, v);
  }

  // Bootstrap the first administrator from environment variables. Never from public signup.
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@utilityx.local').toLowerCase();
  const adminPass = process.env.ADMIN_PASSWORD || 'ChangeThisAdminPass123!';
  const existing = (await db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail)) as { id: string } | undefined;
  if (!existing) {
    const id = newId('usr');
    await db
      .prepare('INSERT INTO users(id, email, name, password_hash, role, email_verified, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)')
      .run(id, adminEmail, 'Administrator', hashPasswordSync(adminPass), 'admin', 'active', now, now);
  }
}

async function initDb(): Promise<DbClient> {
  const pgUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const db = pgUrl ? createPgClient(pgUrl) : await createSqliteClient();
  await db.exec(SCHEMA);
  await seed(db);
  return db;
}

export async function getDb(): Promise<DbClient> {
  const g = globalThis as unknown as { __utilityxDbPromise?: Promise<DbClient> };
  if (!g.__utilityxDbPromise) {
    g.__utilityxDbPromise = initDb().catch((err) => {
      g.__utilityxDbPromise = undefined;
      throw err;
    });
  }
  return g.__utilityxDbPromise;
}

const SETTING_CACHE_TTL_MS = 15_000;
const settingCache = ((globalThis as unknown as { __uxSettingsCache?: Map<string, { value: string; exp: number }> }).__uxSettingsCache ??= new Map());
const toolCache = ((globalThis as unknown as { __uxToolCache?: Map<string, { status: string; enabled: number; exp: number }> }).__uxToolCache ??= new Map());

export async function getSetting(key: string, fallback = ''): Promise<string> {
  const cached = settingCache.get(key);
  if (cached && cached.exp > Date.now()) return cached.value;
  try {
    const db = await getDb();
    const row = (await db.prepare('SELECT value FROM settings WHERE key = ?').get(key)) as { value: string } | undefined;
    const val = row ? row.value : fallback;
    settingCache.set(key, { value: val, exp: Date.now() + SETTING_CACHE_TTL_MS });
    return val;
  } catch {
    return fallback;
  }
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db
    .prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, value);
  settingCache.set(key, { value, exp: Date.now() + SETTING_CACHE_TTL_MS });
}

export async function getToolOverride(id: string): Promise<{ status: string; enabled: number } | undefined> {
  const cached = toolCache.get(id);
  if (cached && cached.exp > Date.now()) return { status: cached.status, enabled: cached.enabled };
  try {
    const db = await getDb();
    const row = (await db.prepare('SELECT status, enabled FROM tools WHERE id = ?').get(id)) as { status: string; enabled: number } | undefined;
    if (row) toolCache.set(id, { status: row.status, enabled: row.enabled, exp: Date.now() + SETTING_CACHE_TTL_MS });
    return row;
  } catch {
    return undefined;
  }
}

export function invalidateToolOverride(id: string): void {
  toolCache.delete(id);
}

export async function audit(entry: {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  target?: string;
  meta?: Record<string, unknown>;
  ip?: string | null;
}): Promise<void> {
  try {
    const db = await getDb();
    await db
      .prepare('INSERT INTO audit_logs(id, actor_id, actor_email, action, target, meta, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(newId('aud'), entry.actorId ?? null, entry.actorEmail ?? null, entry.action, entry.target ?? '', JSON.stringify(entry.meta ?? {}), entry.ip ?? null, nowIso());
  } catch {
    // Audit logging must never break the main request.
  }
}
