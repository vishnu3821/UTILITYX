import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { del, put } from '@vercel/blob';
import { getDb, newId, nowIso, uploadsDir, getSetting } from './db';
import { ApiError } from './api';

export interface FileRecord {
  id: string;
  user_id: string | null;
  name: string;
  mime: string;
  size: number;
  storage_key: string;
  is_output: number;
  expires_at: string;
  deleted_at: string | null;
  created_at: string;
}

function appSecret(): string {
  return process.env.APP_SECRET || 'utilityx-development-secret-change-me';
}

function useBlob(): boolean {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}

function useDbStorage(): boolean {
  return !useBlob() && !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

function isRemoteKey(key: string): boolean {
  return key.startsWith('http://') || key.startsWith('https://');
}

function isDbKey(key: string): boolean {
  return key.startsWith('db:');
}

export function signDownload(fileId: string, expiresAtMs: number): string {
  const exp = String(expiresAtMs);
  const sig = crypto.createHmac('sha256', appSecret()).update(`${fileId}:${exp}`).digest('hex');
  return `${exp}.${sig}`;
}

export function verifyDownloadSignature(fileId: string, token: string | null): { ok: boolean; expired: boolean } {
  if (!token) return { ok: false, expired: false };
  const [exp, sig] = token.split('.');
  if (!exp || !sig) return { ok: false, expired: false };
  const expected = crypto.createHmac('sha256', appSecret()).update(`${fileId}:${exp}`).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, expired: false };
  return { ok: true, expired: Number(exp) < Date.now() };
}

export function downloadUrl(fileId: string, ttlMinutes = 60): string {
  const token = signDownload(fileId, Date.now() + ttlMinutes * 60 * 1000);
  return `/api/v1/files/${fileId}/download?token=${encodeURIComponent(token)}`;
}

export async function fileTtlHours(): Promise<number> {
  const n = Number(await getSetting('file_ttl_hours', '24'));
  return Number.isFinite(n) && n > 0 ? n : 24;
}

export async function maxUploadMb(): Promise<number> {
  const n = Number(await getSetting('max_upload_mb', '50'));
  return Number.isFinite(n) && n > 0 ? n : 50;
}

export async function saveBuffer(params: {
  userId: string | null;
  name: string;
  mime: string;
  buffer: Buffer;
  isOutput?: boolean;
  ttlHours?: number;
}): Promise<FileRecord> {
  const id = newId('file');
  const key = crypto.randomBytes(16).toString('hex');
  const dbMode = useDbStorage();
  let storageKey = key;

  if (useBlob()) {
    const blob = await put(`utilityx/${key}`, params.buffer, {
      access: 'public',
      contentType: params.mime || 'application/octet-stream',
      addRandomSuffix: false,
    });
    storageKey = blob.url;
  } else if (dbMode) {
    storageKey = `db:${id}`;
  } else {
    fs.writeFileSync(path.join(uploadsDir(), key), params.buffer);
  }

  const ttl = params.ttlHours ?? (await fileTtlHours());
  const now = new Date();
  const expires = new Date(now.getTime() + ttl * 3600 * 1000);
  const row: FileRecord = {
    id,
    user_id: params.userId,
    name: params.name.slice(0, 200),
    mime: params.mime || 'application/octet-stream',
    size: params.buffer.length,
    storage_key: storageKey,
    is_output: params.isOutput ? 1 : 0,
    expires_at: expires.toISOString(),
    deleted_at: null,
    created_at: now.toISOString(),
  };
  const db = await getDb();
  await db
    .prepare('INSERT INTO files(id, user_id, name, mime, size, storage_key, is_output, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(row.id, row.user_id, row.name, row.mime, row.size, row.storage_key, row.is_output, row.expires_at, row.created_at);
  if (dbMode) {
    await db.prepare('INSERT INTO file_blobs(file_id, data) VALUES (?, ?)').run(row.id, params.buffer.toString('base64'));
  }
  return row;
}

export async function readFileBuffer(file: FileRecord): Promise<Buffer | null> {
  if (file.deleted_at) return null;
  if (isRemoteKey(file.storage_key)) {
    try {
      const res = await fetch(file.storage_key);
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  }
  if (isDbKey(file.storage_key)) {
    const db = await getDb();
    const row = (await db.prepare('SELECT data FROM file_blobs WHERE file_id = ?').get(file.id)) as { data: string } | undefined;
    return row ? Buffer.from(row.data, 'base64') : null;
  }
  const p = path.join(uploadsDir(), file.storage_key);
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p);
}

export function getFileRecord(id: string): Promise<FileRecord | undefined> {
  return getDb().then((db) => db.prepare('SELECT * FROM files WHERE id = ?').get(id) as Promise<FileRecord | undefined>);
}

export async function deleteFileRecord(file: FileRecord): Promise<void> {
  const db = await getDb();
  try {
    if (isRemoteKey(file.storage_key)) {
      if (useBlob()) await del(file.storage_key);
    } else if (isDbKey(file.storage_key)) {
      await db.prepare('DELETE FROM file_blobs WHERE file_id = ?').run(file.id);
    } else {
      fs.rmSync(path.join(uploadsDir(), file.storage_key), { force: true });
    }
  } catch {
    // ignore
  }
  await db.prepare('UPDATE files SET deleted_at = ? WHERE id = ?').run(nowIso(), file.id);
}

/** Remove expired temporary files from storage and database. */
export async function cleanupExpiredFiles(): Promise<number> {
  const db = await getDb();
  const now = nowIso();
  const expired = (await db.prepare('SELECT * FROM files WHERE expires_at < ? AND deleted_at IS NULL LIMIT 500').all(now)) as FileRecord[];
  let removed = 0;
  for (const row of expired) {
    try {
      if (isRemoteKey(row.storage_key)) {
        if (useBlob()) await del(row.storage_key);
      } else if (isDbKey(row.storage_key)) {
        await db.prepare('DELETE FROM file_blobs WHERE file_id = ?').run(row.id);
      } else {
        fs.rmSync(path.join(uploadsDir(), row.storage_key), { force: true });
      }
    } catch {
      // ignore
    }
    await db.prepare('UPDATE files SET deleted_at = ? WHERE id = ?').run(now, row.id);
    removed++;
  }
  return removed;
}

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'docx', 'doc', 'xlsx', 'xls', 'csv', 'txt', 'md', 'json', 'xml', 'html', 'css', 'js', 'ts', 'zip', 'rtf',
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'svg', 'heic', 'heif', 'avif', 'ico', 'tif', 'tiff',
  'mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'wma',
  'pptx', 'ppt', 'odt', 'ods', 'yaml', 'yml', 'sql', 'log', 'ttf', 'otf', 'woff', 'woff2',
]);

const BLOCKED_EXTENSIONS = new Set(['exe', 'dll', 'bat', 'cmd', 'sh', 'msi', 'com', 'scr', 'ps1', 'vbs', 'jar', 'php', 'jsp', 'asp', 'aspx', 'cgi', 'phtml', 'svgz', 'lnk', 'reg']);

export function validateUpload(file: { name: string; size: number; type: string }, maxMb = 50): void {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ext) throw new ApiError(`File "${file.name}" has no extension.`, 400, 'invalid_file');
  if (BLOCKED_EXTENSIONS.has(ext)) throw new ApiError(`File type .${ext} is not allowed for security reasons.`, 400, 'blocked_file');
  if (!ALLOWED_EXTENSIONS.has(ext)) throw new ApiError(`File type .${ext} is not supported.`, 400, 'unsupported_file');
  if (file.size <= 0) throw new ApiError(`File "${file.name}" is empty.`, 400, 'empty_file');
  const limit = maxMb * 1024 * 1024;
  if (file.size > limit) throw new ApiError(`File "${file.name}" is larger than ${maxMb} MB.`, 413, 'file_too_large');
  const declared = (file.type || '').toLowerCase();
  if (declared.includes('html') && (ext === 'html' || ext === 'htm')) {
    // We accept HTML only as plain text input; it is never served as HTML from the download route.
  }
}
