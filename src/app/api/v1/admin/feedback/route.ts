import { NextRequest } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail, parsePagination } from '@/lib/server/api';
import { getTool } from '@/lib/tools/registry';
import { z } from 'zod';
import { audit } from '@/lib/server/db';
import { assertSameOrigin, ApiError } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser({ admin: true });
    const url = new URL(req.url);
    const status = url.searchParams.get('status') || '';
    const { page, limit, offset } = parsePagination(url, 25, 100);
    const db = await getDb();
    const clause = status ? 'WHERE f.status = ?' : '';
    const params = status ? [status] : [];
    const total = ((await db.prepare(`SELECT COUNT(*) AS c FROM feedback f ${clause}`).get(...params)) as { c: number }).c;
    const rows = (await db
      .prepare(`SELECT f.*, u.email AS user_email FROM feedback f LEFT JOIN users u ON u.id = f.user_id ${clause} ORDER BY f.created_at DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset)) as Record<string, unknown>[];
    return ok({
      feedback: rows.map((r) => ({
        id: r.id, userId: r.user_id, userEmail: r.user_email, toolId: r.tool_id, toolName: r.tool_id ? getTool(String(r.tool_id))?.name || r.tool_id : null,
        rating: r.rating, message: r.message, status: r.status, createdAt: r.created_at,
      })),
      total, page, limit,
    });
  } catch (e) {
    return fail(e);
  }
}

const patchSchema = z.object({ status: z.enum(['open', 'reviewed', 'resolved']) });

export async function PATCH(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const url = new URL(req.url);
    const id = url.searchParams.get('id');
    if (!id) throw new ApiError('Feedback id is required.', 400, 'missing_param');
    const body = patchSchema.parse(await req.json());
    const db = await getDb();
    const res = await db.prepare('UPDATE feedback SET status = ? WHERE id = ?').run(body.status, id);
    if (!res.changes) throw new ApiError('Feedback not found.', 404, 'not_found');
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.feedback_updated', target: id, meta: body });
    return ok({ updated: true });
  } catch (e) {
    return fail(e);
  }
}
