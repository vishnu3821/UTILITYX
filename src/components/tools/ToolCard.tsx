import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { CATEGORY_MAP } from '@/lib/categories';
import type { ToolDef } from '@/lib/tools/types';

const STATUS_LABEL: Record<string, { text: string; cls: string } | null> = {
  published: null,
  beta: { text: 'Beta', cls: 'badge-beta' },
  requires_key: { text: 'Needs API key', cls: 'badge-key' },
  maintenance: { text: 'Maintenance', cls: 'badge-beta' },
  coming_soon: { text: 'Coming soon', cls: 'badge-key' },
};

export default function ToolCard({ tool, showCategory = true }: { tool: ToolDef; showCategory?: boolean }) {
  const cat = CATEGORY_MAP[tool.category];
  const status = STATUS_LABEL[tool.status];
  return (
    <Link
      href={`/tools/${tool.slug}`}
      className="card card-hover group relative flex h-full flex-col overflow-hidden p-5"
      aria-label={`Open ${tool.name}`}
    >
      <span className={`pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-gradient-to-br ${cat?.gradient || 'from-brand to-brand-dark'} opacity-[0.07] blur-xl transition-opacity duration-300 group-hover:opacity-[0.16]`} />
      <div className="flex items-start justify-between gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${cat?.gradient || 'from-brand to-brand-dark'} text-white shadow-[0_10px_20px_-10px_rgba(37,99,235,0.6)] transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:rotate-[-4deg] group-hover:scale-105`}>
          <Icon name={tool.icon} size={20} />
        </span>
        <span className="flex flex-wrap justify-end gap-1">
          {status && <span className={`chip ${status.cls}`}>{status.text}</span>}
          {tool.runtime === 'server' && <span className="chip"><Icon name="ShieldCheck" size={12} /> Server</span>}
        </span>
      </div>
      <h3 className="mt-4 text-[15px] font-bold text-ink transition-colors group-hover:text-brand">{tool.name}</h3>
      <p className="mt-1.5 line-clamp-2 flex-1 text-[13px] leading-relaxed text-muted">{tool.description}</p>
      <div className="mt-4 flex items-center justify-between">
        {showCategory ? (
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{cat?.name}</span>
        ) : (
          <span />
        )}
        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100">
          Open tool <Icon name="ArrowRight" size={13} />
        </span>
      </div>
    </Link>
  );
}
