import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso, audit, invalidateToolOverride } from '@/lib/server/db';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';
import { getTool } from '@/lib/tools/registry';

export const dynamic = 'force-dynamic';

const schema = z.object({
  ids: z.array(z.string().min(1).max(80)).min(1).max(300),
  enabled: z.boolean().optional(),
  status: z.enum(['published', 'beta', 'requires_key', 'maintenance', 'coming_soon']).optional(),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const body = schema.parse(await req.json());
    if (body.enabled === undefined && body.status === undefined) {
      throw new ApiError('Choose an action (enabled or status) to apply.', 400, 'missing_action');
    }
    const validIds = body.ids.filter((id) => !!getTool(id));
    if (!validIds.length) throw new ApiError('No valid tools selected.', 400, 'invalid_tools');

    const db = await getDb();
    const now = nowIso();
    const sets: string[] = [];
    const vals: (string | number)[] = [];
    if (body.enabled !== undefined) {
      sets.push('enabled = ?');
      vals.push(body.enabled ? 1 : 0);
    }
    if (body.status !== undefined) {
      sets.push('status = ?');
      vals.push(body.status);
    }
    sets.push('updated_at = ?');
    vals.push(now);

    const placeholders = validIds.map(() => '?').join(', ');
    await db.prepare(`UPDATE tools SET ${sets.join(', ')} WHERE id IN (${placeholders})`).run(...vals, ...validIds);
    for (const id of validIds) invalidateToolOverride(id);

    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'admin.tools_bulk_updated',
      target: `${validIds.length} tools`,
      meta: { count: validIds.length, enabled: body.enabled, status: body.status },
    });
    return ok({ updated: validIds.length });
  } catch (e) {
    return fail(e);
  }
}
