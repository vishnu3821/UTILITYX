import { NextRequest } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail, ApiError } from '@/lib/server/api';
import { getTool } from '@/lib/tools/registry';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireUser({ admin: true });
    const { id } = await ctx.params;
    const db = await getDb();
    const user = (await db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(id)) as
      | { id: string; name: string; email: string; created_at: string }
      | undefined;
    if (!user) throw new ApiError('User not found.', 404, 'not_found');

    const toolSummary = (await db
      .prepare(
        `SELECT tool_id, COUNT(*) AS runs, MAX(created_at) AS last_used
         FROM history
         WHERE user_id = ?
         GROUP BY tool_id
         ORDER BY runs DESC, last_used DESC`
      )
      .all(id)) as { tool_id: string; runs: number; last_used: string }[];

    const recentRuns = (await db
      .prepare(
        `SELECT id, tool_id, summary, status, duration_ms, created_at
         FROM history
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 60`
      )
      .all(id)) as { id: string; tool_id: string; summary: string; status: string; duration_ms: number; created_at: string }[];

    const saved = (await db
      .prepare(
        `SELECT id, tool_id, title, updated_at
         FROM saved_results
         WHERE user_id = ?
         ORDER BY updated_at DESC
         LIMIT 20`
      )
      .all(id)) as { id: string; tool_id: string; title: string; updated_at: string }[];

    return ok({
      user: { id: user.id, name: user.name, email: user.email, createdAt: user.created_at },
      toolsUsed: toolSummary.map((t) => ({
        toolId: t.tool_id,
        toolName: getTool(t.tool_id)?.name || t.tool_id,
        runs: Number(t.runs),
        lastUsed: t.last_used,
      })),
      recentRuns: recentRuns.map((r) => ({
        id: r.id,
        toolId: r.tool_id,
        toolName: getTool(r.tool_id)?.name || r.tool_id,
        summary: r.summary,
        status: r.status,
        durationMs: Number(r.duration_ms || 0),
        createdAt: r.created_at,
      })),
      savedResults: saved.map((s) => ({
        id: s.id,
        toolId: s.tool_id,
        toolName: getTool(s.tool_id)?.name || s.tool_id,
        title: s.title,
        updatedAt: s.updated_at,
      })),
    });
  } catch (e) {
    return fail(e);
  }
}
