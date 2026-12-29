import { NextRequest } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail, parsePagination } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser({ admin: true });
    const url = new URL(req.url);
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const role = url.searchParams.get('role') || '';
    const status = url.searchParams.get('status') || '';
    const { page, limit, offset } = parsePagination(url, 20, 100);
    const db = await getDb();
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (q) {
      where.push('(lower(email) LIKE ? OR lower(name) LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (role) {
      where.push('role = ?');
      params.push(role);
    }
    if (status) {
      where.push('status = ?');
      params.push(status);
    }
    const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = ((await db.prepare(`SELECT COUNT(*) AS c FROM users ${clause}`).get(...params)) as { c: number }).c;
    const rows = (await db
      .prepare(
        `SELECT u.id, u.email, u.name, u.role, u.email_verified, u.status, u.created_at, u.last_login_at,
          (SELECT COUNT(*) FROM history h WHERE h.user_id = u.id) AS runs,
          (SELECT COUNT(*) FROM saved_results s WHERE s.user_id = u.id) AS saved
         FROM users u ${clause} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)) as Record<string, unknown>[];
    return ok({
      users: rows.map((r) => ({
        id: r.id, email: r.email, name: r.name, role: r.role, emailVerified: !!r.email_verified, status: r.status,
        createdAt: r.created_at, lastLoginAt: r.last_login_at, runs: r.runs, saved: r.saved,
      })),
      total, page, limit,
    });
  } catch (e) {
    return fail(e);
  }
}
