import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { getTool } from '@/lib/tools/registry';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const toolId = req.nextUrl.searchParams.get('toolId');
    const db = await getDb();
    const rows = (await (toolId
      ? db.prepare('SELECT * FROM saved_results WHERE user_id = ? AND tool_id = ? ORDER BY updated_at DESC LIMIT 300').all(user.id, toolId)
      : db.prepare('SELECT * FROM saved_results WHERE user_id = ? ORDER BY updated_at DESC LIMIT 300').all(user.id))) as {
      id: string;
      tool_id: string;
      title: string;
      content: string;
      created_at: string;
      updated_at: string;
    }[];
    return ok({
      results: rows.map((r) => ({ id: r.id, toolId: r.tool_id, toolName: getTool(r.tool_id)?.name || r.tool_id, title: r.title, content: r.content, createdAt: r.created_at, updatedAt: r.updated_at })),
    });
  } catch (e) {
    return fail(e);
  }
}

const createSchema = z.object({
  toolId: z.string().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  content: z.string().max(200000),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser({ verified: true });
    const body = createSchema.parse(await req.json());
    if (!getTool(body.toolId)) throw new ApiError('Unknown tool.', 404, 'unknown_tool');
    const db = await getDb();
    const count = ((await db.prepare('SELECT COUNT(*) AS c FROM saved_results WHERE user_id = ?').get(user.id)) as { c: number }).c;
    if (count >= 500) throw new ApiError('You have reached the limit of 500 saved results. Delete some first.', 400, 'limit_reached');
    const id = newId('res');
    const now = nowIso();
    await db.prepare('INSERT INTO saved_results(id, user_id, tool_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, user.id, body.toolId, body.title, body.content, now, now);
    return ok({ id, title: body.title, updatedAt: now }, 201);
  } catch (e) {
    return fail(e);
  }
}
