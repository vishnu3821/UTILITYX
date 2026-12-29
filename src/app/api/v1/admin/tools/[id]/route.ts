import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso, audit, invalidateToolOverride } from '@/lib/server/db';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';
import { getTool } from '@/lib/tools/registry';
import { TOOLS } from '@/lib/tools/registry';

export const dynamic = 'force-dynamic';

const schema = z.object({
  enabled: z.boolean().optional(),
  featured: z.boolean().optional(),
  trending: z.boolean().optional(),
  popular: z.boolean().optional(),
  status: z.enum(['published', 'beta', 'requires_key', 'maintenance', 'coming_soon']).optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const { id } = await ctx.params;
    if (!getTool(id)) throw new ApiError('Tool not found in the registry.', 404, 'not_found');
    const body = schema.parse(await req.json());
    const db = await getDb();
    const existing = (await db.prepare('SELECT * FROM tools WHERE id = ?').get(id)) as Record<string, unknown> | undefined;
    if (!existing) throw new ApiError('Tool is missing from the database. Restart the server to re-sync the registry.', 500, 'not_synced');
    const next = {
      enabled: body.enabled !== undefined ? (body.enabled ? 1 : 0) : (existing.enabled as number),
      featured: body.featured !== undefined ? (body.featured ? 1 : 0) : (existing.featured as number),
      trending: body.trending !== undefined ? (body.trending ? 1 : 0) : (existing.trending as number),
      popular: body.popular !== undefined ? (body.popular ? 1 : 0) : (existing.popular as number),
      status: body.status ?? (existing.status as string),
    };
    await db.prepare('UPDATE tools SET enabled = ?, featured = ?, trending = ?, popular = ?, status = ?, updated_at = ? WHERE id = ?').run(
      next.enabled, next.featured, next.trending, next.popular, next.status, nowIso(), id
    );
    invalidateToolOverride(id);
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.tool_updated', target: id, meta: body });
    return ok({ tool: { id, ...next } });
  } catch (e) {
    return fail(e);
  }
}

void TOOLS;
