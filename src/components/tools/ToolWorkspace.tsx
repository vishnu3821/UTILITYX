'use client';

import Link from 'next/link';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { showActionToast } from '@/components/ui/ActionToast';
import { CATEGORY_MAP } from '@/lib/categories';
import { TOOLS } from '@/lib/tools/registry';
import type { ToolDef } from '@/lib/tools/types';
import type { AuthUser } from '@/lib/server/auth';
import ToolEngine from './engines';
import ToolCard from './ToolCard';
import { ToolRuntimeContext, type ToolRuntime } from './runtime';
import { Alert, Spinner } from './ui';

const STATUS_CHIP: Record<string, { text: string; cls: string } | null> = {
  published: null,
  beta: { text: 'Beta', cls: 'badge-beta' },
  requires_key: { text: 'Requires server API key', cls: 'badge-key' },
  maintenance: { text: 'In maintenance', cls: 'badge-beta' },
  coming_soon: { text: 'Coming soon', cls: 'badge-key' },
};

const STATUS_TEXT: Record<string, string> = {
  published: 'Published',
  beta: 'Beta',
  requires_key: 'Requires server API key',
  maintenance: 'In maintenance',
  coming_soon: 'Coming soon',
};

function Stars({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onChange(n)} className={`grid h-9 w-9 place-items-center rounded-xl transition-all ${n <= value ? 'text-amber-400' : 'text-slate-300 hover:text-amber-300'}`}>
          <Icon name="Star" size={20} fill={n <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  );
}

function FeedbackWidget({ toolId, user }: { toolId: string; user: AuthUser | null }) {
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');

  const send = async () => {
    if (rating < 1) {
      setError('Pick a star rating first.');
      setState('error');
      return;
    }
    setState('busy');
    setError('');
    try {
      const res = await fetch('/api/v1/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ toolId, rating, message: message.trim() || undefined }) });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error || 'Could not send feedback. Try again.');
        setState('error');
        return;
      }
      setState('done');
    } catch {
      setError('Network error. Try again.');
      setState('error');
    }
  };

  if (!user) {
    return (
      <div className="card p-5">
        <h2 className="text-base font-bold text-ink">Was this tool helpful?</h2>
        <p className="mt-1 text-sm text-muted">
          <Link href={`/login?next=/tools/${toolId}`} className="font-semibold text-brand hover:underline">Sign in</Link> to rate this tool and send feedback.
        </p>
      </div>
    );
  }
  if (state === 'done') {
    return (
      <div className="card border-emerald-200 bg-emerald-50/60 p-5">
        <p className="flex items-center gap-2 text-sm font-bold text-emerald-800"><Icon name="CircleCheck" size={17} /> Thank you! Your feedback was sent to the UTILITYX team.</p>
      </div>
    );
  }
  return (
    <div className="card p-5">
      <h2 className="text-base font-bold text-ink">Was this tool helpful?</h2>
      <p className="mt-1 text-sm text-muted">Rate it and tell us what worked or what broke. The admin team reads every message.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Stars value={rating} onChange={(v) => { setRating(v); if (state === 'error') setState('idle'); }} />
        <span className="text-xs font-semibold text-slate-500">{rating === 0 ? 'No rating yet' : ['Terrible', 'Poor', 'Okay', 'Good', 'Excellent'][rating - 1]}</span>
      </div>
      <textarea className="input mt-3" rows={3} maxLength={2000} placeholder="Optional message: what worked, what failed, what you expected…" value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Feedback message" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary btn-sm" onClick={send} disabled={state === 'busy'}>{state === 'busy' ? <Spinner /> : <Icon name="Send" size={14} />} Send feedback</button>
        {state === 'error' && <span className="text-xs font-semibold text-rose-600">{error}</span>}
      </div>
    </div>
  );
}

export default function ToolWorkspace({ tool, user, initialFavorite }: { tool: ToolDef; user: AuthUser | null; initialFavorite: boolean }) {
  const cat = CATEGORY_MAP[tool.category];
  const [fav, setFav] = useState(initialFavorite);
  const [favBusy, setFavBusy] = useState(false);
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const startedRef = useRef(Date.now());

  const canUse = !!user && user.status === 'active';

  const toggleFavorite = async () => {
    if (!user) {
      window.location.href = `/login?next=/tools/${tool.slug}`;
      return;
    }
    setFavBusy(true);
    try {
      const res = fav
        ? await fetch(`/api/v1/favorites?toolId=${encodeURIComponent(tool.id)}`, { method: 'DELETE' })
        : await fetch('/api/v1/favorites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ toolId: tool.id }) });
      if (res.ok) setFav(!fav);
      else setGateNotice('Could not update favorites. Please try again.');
    } catch {
      setGateNotice('Could not update favorites. Please try again.');
    } finally {
      setFavBusy(false);
    }
  };

  const record = useCallback(
    (summary: string, status: 'success' | 'failed' = 'success', durationMs?: number) => {
      if (status === 'success') {
        showActionToast(summary, 'Done!');
      }
      if (!user) return;
      const payload = { toolId: tool.id, summary: summary.slice(0, 280), status, durationMs: Math.max(0, Math.min(3600000, Math.round(durationMs ?? Date.now() - startedRef.current))) };
      fetch('/api/v1/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => {});
    },
    [tool.id, user]
  );

  const saveResult = useCallback(
    async (title: string, content: string): Promise<boolean> => {
      try {
        const res = await fetch('/api/v1/results', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ toolId: tool.id, title: title.slice(0, 160), content }) });
        if (res.ok) showActionToast('Saved to your account.', 'Saved!');
        return res.ok;
      } catch {
        return false;
      }
    },
    [tool.id]
  );

  const runtime: ToolRuntime = useMemo(() => ({ tool, user: user as AuthUser, record, saveResult }), [tool, user, record, saveResult]);

  const related = useMemo(() => {
    const same = TOOLS.filter((t) => t.category === tool.category && t.id !== tool.id);
    const picks = same.filter((t) => t.featured || t.popular || t.trending);
    const rest = same.filter((t) => !picks.includes(t));
    return [...picks, ...rest].slice(0, 4);
  }, [tool]);

  const status = STATUS_CHIP[tool.status];

  return (
    <ToolRuntimeContext.Provider value={runtime}>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
          <Link href="/" className="hover:text-brand">Home</Link>
          <Icon name="ChevronRight" size={13} />
          <Link href="/tools" className="hover:text-brand">Tools</Link>
          <Icon name="ChevronRight" size={13} />
          <Link href={`/tools?category=${tool.category}`} className="hover:text-brand">{cat?.name || tool.category}</Link>
          <Icon name="ChevronRight" size={13} />
          <span className="text-ink">{tool.name}</span>
        </nav>

        <header className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${cat?.gradient || 'from-brand to-brand-dark'} text-white shadow-[0_16px_30px_-14px_rgba(37,99,235,0.7)]`}>
              <Icon name={tool.icon} size={26} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{tool.name}</h1>
                {status && <span className={`chip ${status.cls}`}>{status.text}</span>}
              </div>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-[15px]">{tool.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="chip"><Icon name={cat?.icon || 'Wrench'} size={12} /> {cat?.name}</span>
                <span className="chip">{tool.runtime === 'client' ? <><Icon name="ShieldCheck" size={12} /> Runs in your browser</> : <><Icon name="ShieldCheck" size={12} /> Processed on the server</>}</span>
                <span className="chip badge-success"><Icon name="Gift" size={12} /> Free</span>
              </div>
            </div>
          </div>
          <button type="button" onClick={toggleFavorite} disabled={favBusy} aria-pressed={fav} className={`btn ${fav ? 'btn-primary' : 'btn-secondary'} shrink-0`}>
            <Icon name="Heart" size={16} fill={fav ? 'currentColor' : 'none'} /> {fav ? 'Saved to favorites' : 'Add to favorites'}
          </button>
        </header>

        {gateNotice && <div className="mt-4"><Alert type="error">{gateNotice}</Alert></div>}

        {tool.status === 'requires_key' && (
          <div className="mt-5">
            <Alert type="warning">
              <strong>This tool needs an external API key that is not configured on this server.</strong> An administrator must set <code className="rounded bg-white/60 px-1">{tool.requiresKey || 'OPENAI_API_KEY'}</code> in the server environment variables. Until then the tool reports this honestly instead of faking results. Every other tool works without any key.
            </Alert>
          </div>
        )}

        <div className="mt-6">
          {tool.status === 'maintenance' ? (
            <div className="card p-7 text-center sm:p-10">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700"><Icon name="Wrench" size={24} /></span>
              <h2 className="mt-4 text-xl font-extrabold text-ink">{tool.name} is in maintenance</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">We are currently performing maintenance on this tool. Please check back shortly or explore other tools in {cat?.name}.</p>
              <div className="mt-5 flex justify-center gap-3">
                <Link href="/tools" className="btn btn-primary"><Icon name="ArrowLeft" size={16} /> Browse all tools</Link>
              </div>
            </div>
          ) : tool.status === 'coming_soon' ? (
            <div className="card p-7 text-center sm:p-10">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-violet-100 text-violet-700"><Icon name="Sparkles" size={24} /></span>
              <h2 className="mt-4 text-xl font-extrabold text-ink">{tool.name} is coming soon</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">This tool is not available yet. Check back soon or browse other tools in {cat?.name}.</p>
              <div className="mt-5 flex justify-center gap-3">
                <Link href="/tools" className="btn btn-primary"><Icon name="ArrowLeft" size={16} /> Browse all tools</Link>
              </div>
            </div>
          ) : !user ? (
            <div className="card relative overflow-hidden p-7 text-center sm:p-10">
              <span className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand/10 blur-2xl" />
              <span className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-sky-400/10 blur-2xl" />
              <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark text-white shadow-lg"><Icon name="Lock" size={24} /></span>
              <h2 className="relative mt-4 text-xl font-extrabold text-ink sm:text-2xl">Sign in to use {tool.name}</h2>
              <p className="relative mx-auto mt-2 max-w-lg text-sm text-slate-600">
                Browsing is open to everyone. Using tools needs a free UTILITYX account — every registered user gets every tool at zero cost, with no limits on features.
              </p>
              <div className="relative mt-5 flex flex-wrap justify-center gap-3">
                <Link href={`/login?next=/tools/${tool.slug}`} className="btn btn-primary"><Icon name="LogOut" size={16} className="rotate-180" /> Log in</Link>
                <Link href={`/signup?next=/tools/${tool.slug}`} className="btn btn-secondary"><Icon name="Sparkles" size={16} /> Create free account</Link>
              </div>
              <p className="relative mt-4 text-xs text-muted">Are you an administrator? <Link href="/admin" className="font-semibold text-brand hover:underline">Open the admin portal</Link>.</p>
            </div>
          ) : user.status !== 'active' ? (
            <div className="card p-6"><Alert type="error">Your account is currently {user.status}. Contact support from your dashboard to restore access.</Alert></div>
          ) : (
            <ToolEngine tool={tool} />
          )}
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
          <div className="card p-5 sm:p-6">
            <h2 className="text-base font-bold text-ink">About {tool.name}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{tool.longDescription || tool.description}</p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-3"><dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Category</dt><dd className="mt-0.5 font-semibold text-ink">{cat?.name}</dd></div>
              <div className="rounded-xl bg-slate-50 p-3"><dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Where it runs</dt><dd className="mt-0.5 font-semibold text-ink">{tool.runtime === 'client' ? 'Your browser (private)' : 'UTILITYX server (files auto-deleted)'}</dd></div>
              <div className="rounded-xl bg-slate-50 p-3"><dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Price</dt><dd className="mt-0.5 font-semibold text-ink">Free for registered users</dd></div>
              <div className="rounded-xl bg-slate-50 p-3"><dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Status</dt><dd className="mt-0.5 font-semibold text-ink">{STATUS_TEXT[tool.status] || tool.status}</dd></div>
            </dl>
            {tool.keywords.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {tool.keywords.slice(0, 8).map((k) => <span key={k} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">#{k.replace(/\s+/g, '')}</span>)}
              </div>
            )}
          </div>
          <FeedbackWidget toolId={tool.id} user={user} />
        </div>

        {related.length > 0 && (
          <section className="mt-10" aria-labelledby="related-heading">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 id="related-heading" className="text-xl font-extrabold tracking-tight text-ink">Related tools</h2>
                <p className="mt-0.5 text-sm text-muted">More from {cat?.name}</p>
              </div>
              <Link href={`/tools?category=${tool.category}`} className="text-sm font-semibold text-brand hover:underline">View all <Icon name="ArrowRight" size={14} className="inline" /></Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((t) => <ToolCard key={t.id} tool={t} showCategory={false} />)}
            </div>
          </section>
        )}
      </div>
    </ToolRuntimeContext.Provider>
  );
}
