import { NextRequest } from 'next/server';
import { TOOLS, searchTools } from '@/lib/tools/registry';
import { getDb } from '@/lib/server/db';
import { ok, fail, parsePagination } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const q = url.searchParams.get('q') || '';
    const category = url.searchParams.get('category') || 'all';
    const sort = url.searchParams.get('sort') || 'relevance';
    const { page, limit, offset } = parsePagination(url, 24, 200);
    let list = searchTools(q, category);
    if (url.searchParams.get('featured') === 'true') list = list.filter((t) => t.featured);
    if (url.searchParams.get('trending') === 'true') list = list.filter((t) => t.trending);
    if (url.searchParams.get('popular') === 'true') list = list.filter((t) => t.popular);
    const db = await getDb();
    const toolsRows = (await db.prepare('SELECT id, uses, enabled, status FROM tools').all()) as { id: string; uses: number; enabled: number; status: string }[];
    const meta = new Map(toolsRows.map((r) => [r.id, r]));
    const enriched = list.map((t) => {
      const m = meta.get(t.id);
      return { ...t, status: (m?.status as typeof t.status) || t.status, uses: m?.uses ?? 0, enabled: m?.enabled ?? 1 };
    });
    if (sort === 'name') enriched.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'popular') enriched.sort((a, b) => b.uses - a.uses || (b.popular ? 1 : 0) - (a.popular ? 1 : 0) || a.name.localeCompare(b.name));
    return ok({ tools: enriched.slice(offset, offset + limit), total: enriched.length, page, limit, totalTools: TOOLS.length });
  } catch (e) {
    return fail(e);
  }
}
