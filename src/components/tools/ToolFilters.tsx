'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { CATEGORIES } from '@/lib/categories';

export default function ToolFilters({ total }: { total: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'popular';
  const [text, setText] = useState(q);

  useEffect(() => {
    setText(q);
  }, [q]);

  const update = (next: { q?: string; category?: string; sort?: string }) => {
    const sp = new URLSearchParams();
    const nq = next.q ?? q;
    const nc = next.category ?? category;
    const ns = next.sort ?? sort;
    if (nq) sp.set('q', nq);
    if (nc) sp.set('category', nc);
    if (ns && ns !== 'popular') sp.set('sort', ns);
    const qs = sp.toString();
    router.replace(qs ? `/tools?${qs}` : '/tools', { scroll: false });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (text.trim() !== q) update({ q: text.trim() });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const hasFilters = !!(q || category || sort !== 'popular');

  return (
    <div className="card p-4 sm:p-5">
      <div className="grid gap-3 md:grid-cols-[1fr_220px_200px_auto] md:items-end">
        <div>
          <label className="label" htmlFor="tf-q">Search {total} tools</label>
          <div className="relative">
            <Icon name="Search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input id="tf-q" className="input !pl-10" placeholder="pdf merge, invoice, password, converter…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="tf-cat">Category</label>
          <select id="tf-cat" className="input" value={category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tf-sort">Sort by</label>
          <select id="tf-sort" className="input" value={sort} onChange={(e) => update({ sort: e.target.value })}>
            <option value="popular">Most popular</option>
            <option value="name">Name (A–Z)</option>
            <option value="category">Category</option>
          </select>
        </div>
        <button type="button" className="btn btn-secondary" disabled={!hasFilters} onClick={() => { setText(''); router.replace('/tools', { scroll: false }); }}>
          <Icon name="X" size={15} /> Clear
        </button>
      </div>
    </div>
  );
}
