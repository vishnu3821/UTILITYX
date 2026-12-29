import { NextRequest } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail, parsePagination } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser({ admin: true });
    const url = new URL(req.url);
    const action = (url.searchParams.get('action') || '').trim();
    const { page, limit, offset } = parsePagination(url, 40, 200);
    const db = await getDb();
    const clause = action ? 'WHERE action LIKE ?' : '';
    const params = action ? [`%${action}%`] : [];
    const total = ((await db.prepare(`SELECT COUNT(*) AS c FROM audit_logs ${clause}`).get(...params)) as { c: number }).c;
    const rows = (await db
      .prepare(`SELECT * FROM audit_logs ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset)) as Record<string, unknown>[];
    return ok({
      logs: rows.map((r) => ({
        id: r.id, actorId: r.actor_id, actorEmail: r.actor_email, action: r.action, target: r.target, meta: safeJson(String(r.meta || '{}')), ip: r.ip, createdAt: r.created_at,
      })),
      total, page, limit,
    });
  } catch (e) {
    return fail(e);
  }
}

function safeJson(s: string): Record<string, unknown> {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
}
