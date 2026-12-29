import { NextRequest } from 'next/server';
import { getTool } from '@/lib/tools/registry';
import { getDb } from '@/lib/server/db';
import { ok, fail, ApiError } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await ctx.params;
    const tool = getTool(slug);
    if (!tool) throw new ApiError('Tool not found.', 404, 'not_found');
    const db = await getDb();
    const row = (await db.prepare('SELECT uses, enabled FROM tools WHERE id = ?').get(tool.id)) as { uses: number; enabled: number } | undefined;
    return ok({ tool: { ...tool, uses: row?.uses ?? 0, enabled: row?.enabled ?? 1 } });
  } catch (e) {
    return fail(e);
  }
}
