import { NextRequest } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail, parsePagination } from '@/lib/server/api';
import { getTool } from '@/lib/tools/registry';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser({ admin: true });
    const url = new URL(req.url);
    const status = url.searchParams.get('status') || '';
    const { page, limit, offset } = parsePagination(url, 25, 100);
    const db = await getDb();
    const clause = status ? 'WHERE j.status = ?' : '';
    const params = status ? [status] : [];
    const total = ((await db.prepare(`SELECT COUNT(*) AS c FROM processing_jobs j ${clause}`).get(...params)) as { c: number }).c;
    const rows = (await db
      .prepare(
        `SELECT j.*, u.email AS user_email FROM processing_jobs j LEFT JOIN users u ON u.id = j.user_id ${clause} ORDER BY j.created_at DESC LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)) as Record<string, unknown>[];
    return ok({
      jobs: rows.map((r) => ({
        id: r.id, userId: r.user_id, userEmail: r.user_email, toolId: r.tool_id, toolName: getTool(String(r.tool_id))?.name || r.tool_id,
        status: r.status, inputFiles: JSON.parse(String(r.input_files || '[]')), outputName: r.output_name, outputFileId: r.output_file_id,
        error: r.error, durationMs: r.duration_ms, createdAt: r.created_at, startedAt: r.started_at, finishedAt: r.finished_at,
      })),
      total, page, limit,
    });
  } catch (e) {
    return fail(e);
  }
}
