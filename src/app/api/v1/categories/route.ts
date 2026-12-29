import { CATEGORIES } from '@/lib/categories';
import { TOOLS } from '@/lib/tools/registry';
import { ok, fail } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const counts: Record<string, number> = {};
    for (const t of TOOLS) counts[t.category] = (counts[t.category] || 0) + 1;
    return ok({ categories: CATEGORIES.map((c) => ({ ...c, toolCount: counts[c.id] || 0 })), total: TOOLS.length });
  } catch (e) {
    return fail(e);
  }
}
