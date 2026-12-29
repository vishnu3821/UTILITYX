import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import ToolCard from '@/components/tools/ToolCard';
import ToolFilters from '@/components/tools/ToolFilters';
import { CATEGORIES, CATEGORY_MAP } from '@/lib/categories';
import { TOOLS } from '@/lib/tools/registry';
import type { ToolDef } from '@/lib/tools/types';

export const metadata: Metadata = {
  title: 'All Tools — 157 Free Online Tools',
  description: 'Browse every free UTILITYX tool: PDF, image, video, audio, text, AI, calculators, developer, security, education, finance and more. No signup needed to browse.',
};

const PER_PAGE = 24;

const RANK: Record<string, number> = Object.fromEntries(TOOLS.map((t, i) => [t.id, (t.featured ? 300 : 0) + (t.popular ? 200 : 0) + (t.trending ? 100 : 0) + (100 - i * 0.3)]));

function matches(t: ToolDef, q: string): boolean {
  if (!q) return true;
  const hay = `${t.name} ${t.description} ${t.keywords.join(' ')} ${t.category} ${CATEGORY_MAP[t.category]?.name || ''}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((word) => hay.includes(word));
}

export default async function ToolsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || '';
  const q = first(sp.q).trim().slice(0, 80);
  const category = first(sp.category);
  const sort = first(sp.sort) || 'popular';
  const page = Math.max(1, Number(first(sp.page)) || 1);

  let list = TOOLS.filter((t) => (!category || t.category === category) && matches(t, q));
  if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'category') list = [...list].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  else list = [...list].sort((a, b) => (RANK[b.id] || 0) - (RANK[a.id] || 0));

  const totalPages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const current = Math.min(page, totalPages);
  const shown = list.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const cat = category ? CATEGORY_MAP[category] : null;

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    if (sort && sort !== 'popular') params.set('sort', sort);
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/tools?${qs}` : '/tools';
  };

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-gradient-to-b from-brand-50/80 to-transparent" />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Link href="/" className="hover:text-brand">Home</Link>
            <Icon name="ChevronRight" size={13} />
            <span className="text-ink">{cat ? cat.name : 'All tools'}</span>
          </nav>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{cat ? cat.name : 'All tools'}</h1>
          <p className="max-w-2xl text-sm text-slate-600 sm:text-base">{cat ? cat.description : `Every UTILITYX tool in one place — ${TOOLS.length} real, working tools. Browse freely; sign in (free) to use any of them.`}</p>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/tools" className={`chip transition-colors ${!category ? '!border-brand !bg-brand !text-white' : 'hover:border-brand hover:text-brand'}`}><Icon name="Layers" size={13} /> All ({TOOLS.length})</Link>
          {CATEGORIES.map((c) => {
            const count = TOOLS.filter((t) => t.category === c.id).length;
            return (
              <Link key={c.id} href={`/tools?category=${c.id}`} className={`chip transition-colors ${category === c.id ? '!border-brand !bg-brand !text-white' : 'hover:border-brand hover:text-brand'}`}>
                <Icon name={c.icon} size={13} /> {c.name.replace(' Tools', '')} ({count})
              </Link>
            );
          })}
        </div>

        <div className="mt-6">
          <ToolFilters total={TOOLS.length} />
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            {list.length === 0 ? 'No tools found' : <>Showing <strong className="text-ink">{(current - 1) * PER_PAGE + 1}–{Math.min(current * PER_PAGE, list.length)}</strong> of <strong className="text-ink">{list.length}</strong> tool{list.length === 1 ? '' : 's'}{q && <> for “<span className="font-semibold text-brand">{q}</span>”</>}</>}
          </p>
          {totalPages > 1 && <p className="text-xs text-muted">Page {current} of {totalPages}</p>}
        </div>

        {shown.length === 0 ? (
          <div className="card mt-4 p-10 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Icon name="Search" size={24} /></span>
            <h2 className="mt-3 text-lg font-bold text-ink">No tools match your search</h2>
            <p className="mt-1 text-sm text-muted">Try a shorter keyword like “pdf”, “image” or “calculator”, or clear the filters.</p>
            <Link href="/tools" className="btn btn-primary mt-4"><Icon name="RotateCcw" size={15} /> Show all tools</Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map((t) => <ToolCard key={t.id} tool={t} />)}
          </div>
        )}

        {totalPages > 1 && (
          <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="Pagination">
            <Link href={pageHref(Math.max(1, current - 1))} aria-disabled={current === 1} className={`btn btn-secondary btn-sm ${current === 1 ? 'pointer-events-none opacity-40' : ''}`}><Icon name="ChevronLeft" size={15} /> Previous</Link>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <Link key={p} href={pageHref(p)} aria-current={p === current ? 'page' : undefined} className={`grid h-9 w-9 place-items-center rounded-xl text-sm font-semibold transition-colors ${p === current ? 'bg-brand text-white' : 'bg-white text-slate-600 hover:bg-brand-50 hover:text-brand'}`}>{p}</Link>
            ))}
            <Link href={pageHref(Math.min(totalPages, current + 1))} aria-disabled={current === totalPages} className={`btn btn-secondary btn-sm ${current === totalPages ? 'pointer-events-none opacity-40' : ''}`}>Next <Icon name="ChevronRight" size={15} /></Link>
          </nav>
        )}
      </div>
    </div>
  );
}
