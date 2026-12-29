import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail } from '@/lib/server/api';
import { TOOLS } from '@/lib/tools/registry';
import { CATEGORY_MAP } from '@/lib/categories';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireUser({ admin: true });
    const db = await getDb();
    const rows = (await db.prepare('SELECT id, uses, enabled, status, featured, trending, popular, updated_at FROM tools').all()) as {
      id: string; uses: number; enabled: number; status: string; featured: number; trending: number; popular: number; updated_at: string;
    }[];
    const map = new Map(rows.map((r) => [r.id, r]));
    const tools = TOOLS.map((t) => {
      const r = map.get(t.id);
      return {
        id: t.id, name: t.name, category: t.category, categoryName: CATEGORY_MAP[t.category]?.name || t.category,
        runtime: t.runtime, engine: t.engine, status: r?.status || t.status, registryStatus: t.status,
        uses: r?.uses ?? 0, enabled: r ? !!r.enabled : true, featured: r ? !!r.featured : !!t.featured,
        trending: r ? !!r.trending : !!t.trending, popular: r ? !!r.popular : !!t.popular, updatedAt: r?.updated_at,
      };
    });
    return ok({ tools });
  } catch (e) {
    return fail(e);
  }
}
