import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

/** Download a copy of the personal data stored for the current account. */
export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const data = {
      exportedAt: new Date().toISOString(),
      account: { id: user.id, email: user.email, name: user.name, role: user.role, emailVerified: user.emailVerified, createdAt: user.createdAt },
      favorites: await db.prepare('SELECT tool_id, created_at FROM favorites WHERE user_id = ?').all(user.id),
      history: await db.prepare('SELECT tool_id, summary, status, duration_ms, created_at FROM history WHERE user_id = ? ORDER BY created_at DESC LIMIT 1000').all(user.id),
      savedResults: await db.prepare('SELECT tool_id, title, content, created_at FROM saved_results WHERE user_id = ? ORDER BY created_at DESC').all(user.id),
      jobs: await db.prepare('SELECT tool_id, status, error, duration_ms, created_at FROM processing_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 1000').all(user.id),
      files: await db.prepare('SELECT name, mime, size, created_at, expires_at FROM files WHERE user_id = ? AND deleted_at IS NULL').all(user.id),
      notifications: await db.prepare('SELECT title, body, type, read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 200').all(user.id),
      tickets: await db.prepare('SELECT subject, message, status, created_at FROM support_tickets WHERE user_id = ?').all(user.id),
    };
    return ok(data);
  } catch (e) {
    return fail(e);
  }
}
