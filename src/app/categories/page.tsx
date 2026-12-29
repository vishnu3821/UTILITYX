import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { CATEGORIES } from '@/lib/categories';
import { TOOLS } from '@/lib/tools/registry';

export const metadata: Metadata = {
  title: 'Tool Categories — UTILITYX',
  description: 'Explore all UTILITYX tool categories: PDF, images, video and audio, text, AI, calculators, developer, security, education, social media, finance, date and time, generators, file conversion and everyday tools.',
};

export default function CategoriesPage() {
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-gradient-to-b from-brand-50/80 to-transparent" />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Link href="/" className="hover:text-brand">Home</Link>
          <Icon name="ChevronRight" size={13} />
          <span className="text-ink">Categories</span>
        </nav>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Everything, neatly organised</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">{TOOLS.length} working tools across {CATEGORIES.length} categories. Pick a category to see every tool inside it.</p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map((c) => {
            const tools = TOOLS.filter((t) => t.category === c.id);
            return (
              <Link key={c.id} href={`/tools?category=${c.id}`} className="card card-hover group relative overflow-hidden p-6">
                <span className={`pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-gradient-to-br ${c.gradient} opacity-10 blur-2xl transition-opacity group-hover:opacity-25`} />
                <div className="flex items-start justify-between gap-3">
                  <span className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${c.gradient} text-white shadow-[0_12px_24px_-12px_rgba(37,99,235,0.6)] transition-transform group-hover:-translate-y-0.5 group-hover:scale-105`}>
                    <Icon name={c.icon} size={22} />
                  </span>
                  <span className="chip">{tools.length} tools</span>
                </div>
                <h2 className="mt-4 text-lg font-bold text-ink">{c.name}</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{c.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {tools.slice(0, 4).map((t) => <span key={t.id} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">{t.name}</span>)}
                  {tools.length > 4 && <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand">+{tools.length - 4} more</span>}
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand">Browse {c.name} <Icon name="ArrowRight" size={14} className="transition-transform group-hover:translate-x-0.5" /></span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
