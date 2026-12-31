import { NextRequest } from 'next/server';
import { z } from 'zod';
import crypto from 'node:crypto';
import { getDb, nowIso } from '@/lib/server/db';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

const shareSchema = z.object({
  expiresInHours: z.number().int().min(1).max(24 * 365).nullable().optional(),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = shareSchema.parse(await req.json().catch(() => ({})));
    const db = await getDb();
    const row = (await db.prepare('SELECT id FROM saved_results WHERE id = ? AND user_id = ?').get(id, user.id)) as { id: string } | undefined;
    if (!row) throw new ApiError('Saved result not found.', 404, 'not_found');

    await db.prepare('DELETE FROM shared_results WHERE result_id = ? AND user_id = ?').run(id, user.id);
    const shareId = crypto.randomBytes(9).toString('base64url');
    const now = nowIso();
    const expiresAt = body.expiresInHours ? new Date(Date.now() + body.expiresInHours * 3600000).toISOString() : null;
    await db
      .prepare('INSERT INTO shared_results(id, result_id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(shareId, id, user.id, expiresAt, now);

    return ok({ shareId, shareUrl: `/share/${shareId}`, expiresAt }, 201);
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { id } = await ctx.params;
    const db = await getDb();
    await db.prepare('DELETE FROM shared_results WHERE result_id = ? AND user_id = ?').run(id, user.id);
    return ok({ revoked: true });
  } catch (e) {
    return fail(e);
  }
}
