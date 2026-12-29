import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso } from '@/lib/server/db';
import { getTool } from '@/lib/tools/registry';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

interface Row {
  id: string;
  user_id: string;
  tool_id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const db = await getDb();
    const row = (await db.prepare('SELECT * FROM saved_results WHERE id = ? AND user_id = ?').get(id, user.id)) as Row | undefined;
    if (!row) throw new ApiError('Saved result not found.', 404, 'not_found');
    return ok({ result: { id: row.id, toolId: row.tool_id, toolName: getTool(row.tool_id)?.name || row.tool_id, title: row.title, content: row.content, createdAt: row.created_at, updatedAt: row.updated_at } });
  } catch (e) {
    return fail(e);
  }
}

const updateSchema = z.object({ title: z.string().trim().min(1).max(160).optional(), content: z.string().max(200000).optional() });

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { id } = await ctx.params;
    const body = updateSchema.parse(await req.json());
    const db = await getDb();
    const row = (await db.prepare('SELECT * FROM saved_results WHERE id = ? AND user_id = ?').get(id, user.id)) as Row | undefined;
    if (!row) throw new ApiError('Saved result not found.', 404, 'not_found');
    const title = body.title ?? row.title;
    const content = body.content ?? row.content;
    const now = nowIso();
    await db.prepare('UPDATE saved_results SET title = ?, content = ?, updated_at = ? WHERE id = ?').run(title, content, now, id);
    return ok({ id, title, updatedAt: now });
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
    const res = await db.prepare('DELETE FROM saved_results WHERE id = ? AND user_id = ?').run(id, user.id);
    if (!res.changes) throw new ApiError('Saved result not found.', 404, 'not_found');
    return ok({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
