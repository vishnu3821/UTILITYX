import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import ToolCard from '@/components/tools/ToolCard';
import { getCurrentUser } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { getTool, TOOLS, CATEGORY_MAP } from '@/lib/tools/registry';

export const dynamic = 'force-dynamic';

function timeAgo(iso: string): string {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default async function DashboardPage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) redirect('/login?next=/dashboard');
  const db = await getDb();
  const count = async (sql: string, ...args: (string | number)[]) => ((await db.prepare(sql).get(...args)) as { c: number }).c;
  const stats = {
    history: await count('SELECT COUNT(*) AS c FROM history WHERE user_id = ?', user.id),
    favorites: await count('SELECT COUNT(*) AS c FROM favorites WHERE user_id = ?', user.id),
    saved: await count('SELECT COUNT(*) AS c FROM saved_results WHERE user_id = ?', user.id),
    jobsDone: await count("SELECT COUNT(*) AS c FROM processing_jobs WHERE user_id = ? AND status = 'completed'", user.id),
  };
  const history = (await db.prepare('SELECT tool_id, summary, status, created_at FROM history WHERE user_id = ? ORDER BY created_at DESC LIMIT 8').all(user.id)) as { tool_id: string; summary: string; status: string; created_at: string }[];
  const favRows = (await db.prepare('SELECT tool_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC LIMIT 8').all(user.id)) as { tool_id: string }[];
  const favorites = favRows.map((r) => getTool(r.tool_id)).filter(Boolean);
  const notifications = (await db.prepare('SELECT id, title, body, type, read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 5').all(user.id)) as { id: string; title: string; body: string; type: string; read: number; created_at: string }[];
  const unread = await count('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read = 0', user.id);
  const recentTools = (await db.prepare('SELECT tool_id, MAX(created_at) AS last FROM history WHERE user_id = ? GROUP BY tool_id ORDER BY last DESC LIMIT 6').all(user.id)) as { tool_id: string; last: string }[];
  const popular = TOOLS.filter((t) => t.popular).slice(0, 8);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = user.name.split(/\s+/)[0] || user.name;

  return (
    <div className="space-y-7">
      <section className="card relative overflow-hidden p-6 sm:p-8">
        <span className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-brand/10 blur-3xl" />
        <span className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-400/10 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-brand">{greeting}</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{firstName} 👋</h1>
            <p className="mt-1.5 max-w-xl text-sm text-slate-600">Welcome to your dashboard. Pick up where you left off, or open any of the {TOOLS.length} free tools.</p>
          </div>
          <Link href="/tools" className="btn btn-primary"><Icon name="Wrench" size={16} /> Explore tools</Link>
        </div>
        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Tool runs', value: stats.history, icon: 'Zap', href: '/dashboard/history' },
            { label: 'Favorites', value: stats.favorites, icon: 'Heart', href: '/dashboard/favorites' },
            { label: 'Saved results', value: stats.saved, icon: 'Star', href: '/dashboard/saved' },
            { label: 'Server jobs done', value: stats.jobsDone, icon: 'Layers', href: '/dashboard/history' },
          ].map((s) => (
            <Link key={s.label} href={s.href} className="group rounded-2xl border border-blue-100 bg-gradient-to-br from-brand-50/70 to-white p-4 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md">
              <span className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{s.label}</span>
                <Icon name={s.icon} size={15} className="text-brand" />
              </span>
              <span className="mt-1 block text-2xl font-extrabold tracking-tight text-ink">{s.value}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            <Icon name="Zap" size={17} className="text-brand" /> Quick launch
          </h2>
          <Link href="/dashboard/favorites" className="text-xs font-semibold text-brand hover:underline">
            Manage favorites
          </Link>
        </div>
        {(favorites.length ? favorites.slice(0, 6) : popular.slice(0, 6)).length > 0 && (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(favorites.length ? favorites : popular).slice(0, 6).map((t) => {
              if (!t) return null;
              return (
                <Link
                  key={t.id}
                  href={`/tools/${t.slug}`}
                  className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-brand-50/40 px-3.5 py-2.5 transition-all hover:border-brand/40 hover:bg-white hover:shadow-sm"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand shadow-sm">
                    <Icon name={t.icon} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{t.name}</span>
                    <span className="block truncate text-[11px] text-muted">{favorites.length ? 'Pinned favorite' : 'Popular tool'}</span>
                  </span>
                  <Icon name="ArrowRight" size={14} className="shrink-0 text-slate-400" />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <div className="card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Icon name="History" size={17} className="text-brand" /> Processing history</h2>
            <Link href="/dashboard/history" className="text-xs font-semibold text-brand hover:underline">View all</Link>
          </div>
          {history.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-blue-200 bg-brand-50/30 p-6 text-center">
              <p className="text-sm text-slate-600">No runs yet. Open a tool and your activity shows up here.</p>
              <Link href="/tools" className="btn btn-primary btn-sm mt-3"><Icon name="Play" size={14} /> Try a tool</Link>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {history.map((h, i) => {
                const t = getTool(h.tool_id);
                return (
                  <li key={i} className="flex items-center gap-3 py-2.5">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${h.status === 'success' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'}`}><Icon name={toolIcon(h.tool_id)} size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/tools/${h.tool_id}`} className="truncate text-sm font-semibold text-ink hover:text-brand">{t?.name || h.tool_id}</Link>
                      <p className="truncate text-xs text-muted">{h.summary || 'Completed'} · {timeAgo(h.created_at)}</p>
                    </div>
                    <span className={`chip ${h.status === 'success' ? 'badge-success' : 'badge-danger'}`}>{h.status === 'success' ? 'Done' : 'Failed'}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-5">
          <div className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Icon name="Bell" size={17} className="text-brand" /> Notifications {unread > 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">{unread} new</span>}</h2>
              <Link href="/dashboard/notifications" className="text-xs font-semibold text-brand hover:underline">See all</Link>
            </div>
            {notifications.length === 0 ? (
              <p className="mt-3 text-sm text-muted">You have no notifications yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {notifications.map((n) => (
                  <li key={n.id} className={`rounded-xl border px-3.5 py-2.5 ${n.read ? 'border-slate-100 bg-white' : 'border-blue-200 bg-brand-50/50'}`}>
                    <p className="text-sm font-semibold text-ink">{n.title}</p>
                    {n.body && <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{n.body}</p>}
                    <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">{timeAgo(n.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {recentTools.length > 0 && (
            <div className="card p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Icon name="Clock" size={17} className="text-brand" /> Recent tools</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {recentTools.map((r) => {
                  const t = getTool(r.tool_id);
                  if (!t) return null;
                  return <Link key={r.tool_id} href={`/tools/${t.slug}`} className="chip hover:border-brand hover:text-brand"><Icon name={t.icon} size={13} /> {t.name}</Link>;
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-ink">Your favorites</h2>
            <p className="text-sm text-muted">Quick access to the tools you saved.</p>
          </div>
          <Link href="/dashboard/favorites" className="text-sm font-semibold text-brand hover:underline">Manage</Link>
        </div>
        {favorites.length === 0 ? (
          <div className="card p-6 text-center text-sm text-slate-600">No favorites yet. Open any tool and press <strong>Add to favorites</strong>.</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {favorites.map((t) => (t ? <ToolCard key={t.id} tool={t} /> : null))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-ink">Popular tools</h2>
            <p className="text-sm text-muted">What people are using most on UTILITYX.</p>
          </div>
          <Link href="/tools?sort=popular" className="text-sm font-semibold text-brand hover:underline">Browse all</Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {popular.map((t) => <ToolCard key={t.id} tool={t} />)}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-extrabold tracking-tight text-ink">Browse by category</h2>
        <div className="flex flex-wrap gap-2">
          {Object.values(CATEGORY_MAP).map((c) => {
            const n = TOOLS.filter((t) => t.category === c.id).length;
            return <Link key={c.id} href={`/tools?category=${c.id}`} className="chip hover:border-brand hover:text-brand"><Icon name={c.icon} size={13} /> {c.name} <span className="text-slate-400">({n})</span></Link>;
          })}
        </div>
      </section>
    </div>
  );
}

function toolIcon(id: string): string {
  return getTool(id)?.icon || 'Wrench';
}
