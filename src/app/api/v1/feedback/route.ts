import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { getTool } from '@/lib/tools/registry';
import { requireUser, ok, fail, ApiError, assertSameOrigin, rateLimit } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const rows = (await db.prepare('SELECT id, tool_id, rating, message, status, created_at FROM feedback WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(user.id)) as {
      id: string; tool_id: string | null; rating: number; message: string; status: string; created_at: string;
    }[];
    return ok({ feedback: rows.map((r) => ({ id: r.id, toolId: r.tool_id, rating: r.rating, message: r.message, status: r.status, createdAt: r.created_at })) });
  } catch (e) {
    return fail(e);
  }
}

const schema = z.object({
  toolId: z.string().max(80).optional(),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    rateLimit(`feedback:${user.id}`, 15, 10 * 60 * 1000);
    const body = schema.parse(await req.json());
    if (body.toolId && !getTool(body.toolId)) throw new ApiError('Unknown tool.', 404, 'unknown_tool');
    const id = newId('fbk');
    const db = await getDb();
    await db
      .prepare('INSERT INTO feedback(id, user_id, tool_id, rating, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, user.id, body.toolId || null, body.rating, (body.message || '').trim(), 'open', nowIso());
    return ok({ id, thanks: true }, 201);
  } catch (e) {
    return fail(e);
  }
}
