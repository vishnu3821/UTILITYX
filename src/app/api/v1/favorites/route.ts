import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso } from '@/lib/server/db';
import { getTool } from '@/lib/tools/registry';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const rows = (await db.prepare('SELECT tool_id, created_at FROM favorites WHERE user_id = ? ORDER BY created_at DESC').all(user.id)) as { tool_id: string; created_at: string }[];
    return ok({
      favorites: rows
        .map((r) => {
          const t = getTool(r.tool_id);
          return t ? { tool: t, createdAt: r.created_at } : null;
        })
        .filter(Boolean),
    });
  } catch (e) {
    return fail(e);
  }
}

const addSchema = z.object({ toolId: z.string().min(1).max(80) });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { toolId } = addSchema.parse(await req.json());
    if (!getTool(toolId)) throw new ApiError('Unknown tool.', 404, 'unknown_tool');
    const db = await getDb();
    await db.prepare('INSERT INTO favorites(user_id, tool_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').run(user.id, toolId, nowIso());
    return ok({ favorited: true, toolId });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const toolId = req.nextUrl.searchParams.get('toolId') || '';
    if (!toolId) throw new ApiError('toolId is required.', 400, 'missing_param');
    const db = await getDb();
    await db.prepare('DELETE FROM favorites WHERE user_id = ? AND tool_id = ?').run(user.id, toolId);
    return ok({ favorited: false, toolId });
  } catch (e) {
    return fail(e);
  }
}
