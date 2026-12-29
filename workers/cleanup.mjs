#!/usr/bin/env node
/**
 * UTILITYX cleanup worker.
 *
 * Deletes temporary files whose expiry time has passed, removes expired
 * sessions and email tokens, and trims old rows. Safe to run from cron or
 * as a long-running loop with --loop.
 *
 * Usage:
 *   node workers/cleanup.mjs            # run once
 *   node workers/cleanup.mjs --loop     # run every CLEANUP_INTERVAL_MS (default 15 min)
 *
 * Environment:
 *   DATA_DIR  folder that contains utilityx.db and uploads/ (default ./data)
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const uploadsDir = path.join(dataDir, 'uploads');
const dbFile = path.join(dataDir, 'utilityx.db');

function runOnce() {
  if (!fs.existsSync(dbFile)) {
    console.log(`[cleanup] database not found at ${dbFile} — nothing to do.`);
    return;
  }
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA busy_timeout = 5000');
  const now = new Date().toISOString();
  let removedFiles = 0;
  let freedBytes = 0;

  try {
    const expired = db.prepare('SELECT id, storage_key, size FROM files WHERE deleted_at IS NULL AND expires_at < ? LIMIT 1000').all(now);
    for (const row of expired) {
      const key = String(row.storage_key || '');
      if (key && !key.includes('..') && !path.isAbsolute(key)) {
        const p = path.join(uploadsDir, key);
        try {
          const st = fs.statSync(p);
          freedBytes += st.size;
          fs.rmSync(p, { force: true });
        } catch {
          /* file already gone */
        }
      }
      db.prepare('UPDATE files SET deleted_at = ? WHERE id = ?').run(now, row.id);
      removedFiles += 1;
    }

    const sessions = db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    const tokens = db.prepare('DELETE FROM email_tokens WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)').run(now, new Date(Date.now() - 7 * 86400000).toISOString());
    const doneJobs = db.prepare("DELETE FROM processing_jobs WHERE status IN ('completed','failed') AND created_at < ?").run(new Date(Date.now() - 90 * 86400000).toISOString());

    console.log(
      `[cleanup] ${now} files=${removedFiles} freed=${(freedBytes / 1048576).toFixed(1)}MB sessions=${sessions.changes} tokens=${tokens.changes} oldJobs=${doneJobs.changes}`
    );
  } finally {
    db.close();
  }
}

if (process.argv.includes('--loop')) {
  const interval = Number(process.env.CLEANUP_INTERVAL_MS || 15 * 60 * 1000);
  console.log(`[cleanup] worker started, interval ${interval} ms`);
  runOnce();
  setInterval(() => {
    try {
      runOnce();
    } catch (e) {
      console.error('[cleanup] run failed:', e.message);
    }
  }, interval);
} else {
  try {
    runOnce();
  } catch (e) {
    console.error('[cleanup] failed:', e.message);
    process.exitCode = 1;
  }
}
