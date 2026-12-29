import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { getTool } from '@/lib/tools/registry';
import { requireUser, ok, fail, ApiError, assertSameOrigin, parsePagination } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const { page, limit, offset } = parsePagination(url, 30, 200);
    const toolId = url.searchParams.get('toolId');
    const db = await getDb();
    const total = (await (toolId
      ? db.prepare('SELECT COUNT(*) AS c FROM history WHERE user_id = ? AND tool_id = ?').get(user.id, toolId)
      : db.prepare('SELECT COUNT(*) AS c FROM history WHERE user_id = ?').get(user.id))) as { c: number };
    const rows = (await (toolId
      ? db.prepare('SELECT * FROM history WHERE user_id = ? AND tool_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?').all(user.id, toolId, limit, offset)
      : db.prepare('SELECT * FROM history WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?').all(user.id, limit, offset))) as {
      id: string;
      tool_id: string;
      summary: string;
      status: string;
      duration_ms: number;
      created_at: string;
    }[];
    return ok({
      history: rows.map((r) => ({
        id: r.id,
        toolId: r.tool_id,
        toolName: getTool(r.tool_id)?.name || r.tool_id,
        toolCategory: getTool(r.tool_id)?.category || '',
        summary: r.summary,
        status: r.status,
        durationMs: r.duration_ms,
        createdAt: r.created_at,
      })),
      total: total.c,
      page,
      limit,
    });
  } catch (e) {
    return fail(e);
  }
}

const schema = z.object({
  toolId: z.string().min(1).max(80),
  summary: z.string().max(300).optional(),
  status: z.enum(['success', 'failed']).optional(),
  durationMs: z.number().int().min(0).max(3600000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser({ verified: true });
    const body = schema.parse(await req.json());
    if (!getTool(body.toolId)) throw new ApiError('Unknown tool.', 404, 'unknown_tool');
    const id = newId('his');
    const db = await getDb();
    await db
      .prepare('INSERT INTO history(id, user_id, tool_id, summary, status, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, user.id, body.toolId, body.summary || '', body.status || 'success', body.durationMs || 0, nowIso());
    return ok({ id }, 201);
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const id = req.nextUrl.searchParams.get('id');
    const db = await getDb();
    if (id) {
      await db.prepare('DELETE FROM history WHERE id = ? AND user_id = ?').run(id, user.id);
    } else {
      await db.prepare('DELETE FROM history WHERE user_id = ?').run(user.id);
    }
    return ok({ cleared: true });
  } catch (e) {
    return fail(e);
  }
}
