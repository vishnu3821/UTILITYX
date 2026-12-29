import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, audit } from '@/lib/server/db';
import { notify } from '@/lib/server/auth';
import { requireUser, ok, fail, ApiError, assertSameOrigin, parsePagination } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser({ admin: true });
    const url = new URL(req.url);
    const status = url.searchParams.get('status') || '';
    const { page, limit, offset } = parsePagination(url, 25, 100);
    const db = await getDb();
    const clause = status ? 'WHERE t.status = ?' : '';
    const params = status ? [status] : [];
    const total = ((await db.prepare(`SELECT COUNT(*) AS c FROM support_tickets t ${clause}`).get(...params)) as { c: number }).c;
    const rows = (await db
      .prepare(`SELECT t.*, u.email AS user_email FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id ${clause} ORDER BY t.created_at DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset)) as Record<string, unknown>[];
    return ok({
      tickets: rows.map((r) => ({
        id: r.id, userId: r.user_id, userEmail: r.user_email, subject: r.subject, message: r.message, status: r.status, priority: r.priority,
        createdAt: r.created_at, updatedAt: r.updated_at,
      })),
      total, page, limit,
    });
  } catch (e) {
    return fail(e);
  }
}

const patchSchema = z.object({ status: z.enum(['open', 'in_progress', 'closed']) });

export async function PATCH(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const id = req.nextUrl.searchParams.get('id');
    if (!id) throw new ApiError('Ticket id is required.', 400, 'missing_param');
    const body = patchSchema.parse(await req.json());
    const db = await getDb();
    const row = (await db.prepare('SELECT user_id, subject FROM support_tickets WHERE id = ?').get(id)) as { user_id: string; subject: string } | undefined;
    if (!row) throw new ApiError('Ticket not found.', 404, 'not_found');
    await db.prepare('UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?').run(body.status, new Date().toISOString(), id);
    if (body.status === 'closed') await notify(row.user_id, 'Support ticket closed', `Your ticket "${row.subject}" was marked as closed. Reply by opening a new ticket if you still need help.`);
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.ticket_updated', target: id, meta: body });
    return ok({ updated: true });
  } catch (e) {
    return fail(e);
  }
}
