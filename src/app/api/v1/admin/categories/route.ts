import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireUser({ admin: true });
    const db = await getDb();
    const rows = (await db.prepare('SELECT * FROM categories ORDER BY sort_order').all()) as Record<string, unknown>[];
    const counts = (await db.prepare('SELECT category_id, COUNT(*) AS c FROM tools GROUP BY category_id').all()) as { category_id: string; c: number }[];
    const runs = (await db.prepare('SELECT t.category_id AS category_id, COUNT(*) AS c FROM history h JOIN tools t ON t.id = h.tool_id GROUP BY t.category_id').all()) as { category_id: string; c: number }[];
    return ok({
      categories: rows.map((r) => ({
        id: r.id, name: r.name, slug: r.slug, description: r.description, icon: r.icon, gradient: r.gradient, sortOrder: r.sort_order,
        toolCount: counts.find((c) => c.category_id === r.id)?.c || 0,
        runs: runs.find((c) => c.category_id === r.id)?.c || 0,
      })),
    });
  } catch (e) {
    return fail(e);
  }
}
