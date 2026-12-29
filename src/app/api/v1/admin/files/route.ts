import { NextRequest } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail, parsePagination, assertSameOrigin, ApiError } from '@/lib/server/api';
import { deleteFileRecord, cleanupExpiredFiles } from '@/lib/server/files';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser({ admin: true });
    const url = new URL(req.url);
    const { page, limit, offset } = parsePagination(url, 25, 100);
    const db = await getDb();
    const total = ((await db.prepare('SELECT COUNT(*) AS c FROM files').get()) as { c: number }).c;
    const totals = (await db.prepare('SELECT COUNT(*) AS active, COALESCE(SUM(size), 0) AS bytes FROM files WHERE deleted_at IS NULL').get()) as { active: number; bytes: number };
    const rows = (await db
      .prepare('SELECT f.*, u.email AS user_email FROM files f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.created_at DESC LIMIT ? OFFSET ?')
      .all(limit, offset)) as Record<string, unknown>[];
    return ok({
      files: rows.map((r) => ({
        id: r.id, userId: r.user_id, userEmail: r.user_email, name: r.name, mime: r.mime, size: r.size, isOutput: !!r.is_output,
        createdAt: r.created_at, expiresAt: r.expires_at, deletedAt: r.deleted_at,
      })),
      total, page, limit,
      summary: { active: totals.active, bytes: totals.bytes, expiredCleaned: 0 },
    });
  } catch (e) {
    return fail(e);
  }
}

/** DELETE ?id=... force-deletes one file, or no id cleans up expired files. */
export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await requireUser({ admin: true });
    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      const removed = await cleanupExpiredFiles();
      return ok({ cleaned: removed });
    }
    const db = await getDb();
    const row = (await db.prepare('SELECT * FROM files WHERE id = ?').get(id)) as import('@/lib/server/files').FileRecord | undefined;
    if (!row) throw new ApiError('File not found.', 404, 'not_found');
    await deleteFileRecord(row);
    return ok({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
