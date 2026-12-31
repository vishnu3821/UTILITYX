'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { showActionToast } from '@/components/ui/ActionToast';
import { Alert, Spinner } from '@/components/tools/ui';
import { formatBytes, formatDuration } from '@/lib/client/download';

export function adminFetch<T = unknown>(url: string, init?: RequestInit): Promise<{ ok: boolean; data?: T; error?: string }> {
  return fetch(url, { cache: 'no-store', ...init })
    .then(async (res) => {
      let json: { success?: boolean; data?: T; error?: string } | null = null;
      try { json = await res.json(); } catch { json = null; }
      if (!res.ok || !json?.success) return { ok: false, error: json?.error || `Request failed (HTTP ${res.status}).` };
      return { ok: true, data: json.data };
    })
    .catch(() => ({ ok: false, error: 'Network error. Check your connection and try again.' }));
}

export function PageHead({ title, subtitle, icon, right }: { title: string; subtitle?: string; icon: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ink"><Icon name={icon} size={22} className="text-brand" /> {title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
      <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><Icon name="ChevronLeft" size={14} /> Previous</button>
      <span className="text-xs text-muted">Page {page} of {pages}</span>
      <button type="button" className="btn btn-secondary btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next <Icon name="ChevronRight" size={14} /></button>
    </div>
  );
}

function Chart({ title, data, color, suffix = '', summary }: { title: string; data: { day: string; count: number }[]; color: string; suffix?: string; summary?: string }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{title}</p>
        <p className="text-xs font-semibold text-ink">{summary ?? `${data.reduce((s, d) => s + d.count, 0)} total · 14 days`}</p>
      </div>
      <div className="mt-3 flex h-28 items-end gap-1.5" role="img" aria-label={`${title} bar chart, last 14 days`}>
        {data.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end">
            <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white group-hover:block">{d.day.slice(5)}: {d.count}{suffix}</span>
            <span className="w-full rounded-t-md transition-all group-hover:opacity-80" style={{ height: `${Math.max(3, (d.count / max) * 100)}%`, background: color }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-slate-400"><span>{data[0]?.day.slice(5)}</span><span>{data[data.length - 1]?.day.slice(5)}</span></div>
    </div>
  );
}

/* ============================ Overview ============================ */

interface StatsData {
  stats: {
    users: { total: number; verified: number; admins: number; new7d: number; suspended: number };
    tools: { total: number; server: number; client: number; requiresKey: number; disabled: number };
    jobs: { total: number; completed: number; failed: number; last7d: number };
    runs: { total: number; last7d: number; success: number };
    files: { active: number; bytes: number };
    feedback: { total: number; open: number; avgRating: number };
    tickets: { total: number; open: number };
    savedResults: number;
  };
  charts: { signups: { day: string; count: number }[]; jobs: { day: string; count: number }[]; runs: { day: string; count: number }[]; failureRates?: { day: string; count: number; total: number; failed: number }[] };
  topTools: { id: string; name: string; category_id: string; categoryName?: string; uses: number }[];
  categoryUsage: { category: string; name: string; runs: number }[];
  recentUsers: { id: string; email: string; name: string; role: string; emailVerified: boolean; status: string; createdAt: string }[];
}

export function AdminOverview() {
  const [data, setData] = useState<StatsData | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const r = await adminFetch<StatsData>('/api/v1/admin/stats');
    if (r.ok && r.data) { setData(r.data); setError(''); } else setError(r.error || 'Could not load stats.');
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (error && !data) return <div><PageHead title="Overview" icon="LayoutDashboard" /><Alert type="error">{error}</Alert></div>;
  if (!data) return <div className="card flex items-center justify-center gap-2 p-12 text-sm text-muted"><Spinner /> Loading analytics…</div>;
  const s = data.stats;
  const cards = [
    { label: 'Users', value: s.users.total, sub: `${s.users.verified} verified · ${s.users.new7d} new in 7 days`, icon: 'Users', href: '/admin/users' },
    { label: 'Tool runs', value: s.runs.total, sub: `${s.runs.last7d} in 7 days · ${s.runs.success} succeeded`, icon: 'Zap', href: '/admin/jobs' },
    { label: 'Server jobs', value: s.jobs.total, sub: `${s.jobs.completed} completed · ${s.jobs.failed} failed`, icon: 'DatabaseZap', href: '/admin/jobs' },
    { label: 'Tools', value: s.tools.total, sub: `${s.tools.server} server · ${s.tools.client} browser · ${s.tools.disabled} disabled`, icon: 'Wrench', href: '/admin/tools' },
    { label: 'Stored files', value: s.files.active, sub: `${formatBytes(s.files.bytes)} in active files`, icon: 'FolderOpen', href: '/admin/files' },
    { label: 'Avg. rating', value: s.feedback.total ? s.feedback.avgRating.toFixed(1) : '—', sub: `${s.feedback.total} ratings · ${s.feedback.open} open`, icon: 'Star', href: '/admin/feedback' },
    { label: 'Support tickets', value: s.tickets.total, sub: `${s.tickets.open} open`, icon: 'LifeBuoy', href: '/admin/tickets' },
    { label: 'Saved results', value: s.savedResults, sub: 'Across all users', icon: 'Star', href: '/admin/users' },
  ];
  const maxCat = Math.max(1, ...data.categoryUsage.map((c) => c.runs));
  const maxToolUses = Math.max(1, ...data.topTools.map((t) => t.uses));
  const failTotal = (data.charts.failureRates || []).reduce((acc, d) => acc + d.total, 0);
  const failCount = (data.charts.failureRates || []).reduce((acc, d) => acc + d.failed, 0);
  const overallFailRate = failTotal > 0 ? Math.round((failCount / failTotal) * 100) : 0;
  return (
    <div className="space-y-6">
      <PageHead title="Admin overview" icon="LayoutDashboard" subtitle="Live analytics from the database. Every number is real data — nothing is simulated." right={<button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}><Icon name="RefreshCw" size={14} /> Refresh</button>} />
      {error && <Alert type="error">{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="card card-hover p-5">
            <span className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{c.label}</span>
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-50 text-brand"><Icon name={c.icon} size={16} /></span>
            </span>
            <span className="mt-2 block text-3xl font-extrabold tracking-tight text-ink">{c.value}</span>
            <span className="mt-1 block text-xs text-muted">{c.sub}</span>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Chart title="New signups" data={data.charts.signups} color="linear-gradient(180deg,#2563EB,#60A5FA)" />
        <Chart title="Server jobs" data={data.charts.jobs} color="linear-gradient(180deg,#7C3AED,#C4B5FD)" />
        <Chart title="Daily active tool runs" data={data.charts.runs} color="linear-gradient(180deg,#0EA5E9,#7DD3FC)" />
        <Chart title="Daily failure rate (%)" data={data.charts.failureRates || []} color="linear-gradient(180deg,#F43F5E,#FDA4AF)" suffix="%" summary={`${overallFailRate}% avg · 14 days`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-base font-bold text-ink">Top 10 most used tools</h2>
          {data.topTools.length === 0 ? <p className="mt-2 text-sm text-muted">No tool usage recorded yet.</p> : (
            <ul className="mt-3 space-y-3">
              {data.topTools.map((t, i) => (
                <li key={t.id} className="space-y-1 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-extrabold text-slate-600">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/tools/${t.id}`} className="block truncate font-semibold text-ink hover:text-brand">{t.name}</Link>
                      {t.categoryName && <span className="text-[11px] text-muted">{t.categoryName}</span>}
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-slate-600">{t.uses} use{t.uses === 1 ? '' : 's'}</span>
                  </div>
                  <div className="ml-10 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-linear-to-r from-brand to-sky-400" style={{ width: `${Math.max(4, (t.uses / maxToolUses) * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card p-5">
          <h2 className="text-base font-bold text-ink">Runs by category</h2>
          {data.categoryUsage.length === 0 ? <p className="mt-2 text-sm text-muted">No runs recorded yet.</p> : (
            <ul className="mt-3 space-y-3">
              {data.categoryUsage.map((c) => (
                <li key={c.category}>
                  <div className="flex justify-between text-xs font-semibold text-slate-600"><span>{c.name}</span><span>{c.runs}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-linear-to-r from-brand to-sky-400" style={{ width: `${(c.runs / maxCat) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <h2 className="text-base font-bold text-ink">Newest users</h2>
          <Link href="/admin/users" className="text-xs font-semibold text-brand hover:underline">Manage users</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-160 text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-2.5 font-semibold">Name</th><th className="px-5 py-2.5 font-semibold">Email</th><th className="px-5 py-2.5 font-semibold">Role</th><th className="px-5 py-2.5 font-semibold">Verified</th><th className="px-5 py-2.5 font-semibold">Joined</th></tr></thead>
            <tbody>
              {data.recentUsers.map((u) => (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-5 py-2.5 font-semibold text-ink">{u.name}</td>
                  <td className="px-5 py-2.5 text-slate-600">{u.email}</td>
                  <td className="px-5 py-2.5"><span className={`chip capitalize ${u.role === 'admin' ? 'badge-key' : ''}`}>{u.role}</span></td>
                  <td className="px-5 py-2.5">{u.emailVerified ? <span className="chip badge-success">Yes</span> : <span className="chip badge-beta">No</span>}</td>
                  <td className="whitespace-nowrap px-5 py-2.5 text-xs text-slate-500">{new Date(u.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================ Users ============================ */

interface AdminUser { id: string; email: string; name: string; role: string; emailVerified: boolean; status: string; createdAt: string; lastLoginAt: string | null; runs: number; saved: number }

export function AdminUsers({ meId }: { meId: string }) {
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [qDeb, setQDeb] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', email: '', password: '', role: 'user' as 'user' | 'admin' });
  const [createBusy, setCreateBusy] = useState(false);
  const [activityUser, setActivityUser] = useState<AdminUser | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityData, setActivityData] = useState<{
    toolsUsed: { toolId: string; toolName: string; runs: number; lastUsed: string }[];
    recentRuns: { id: string; toolId: string; toolName: string; summary: string; status: string; durationMs: number; createdAt: string }[];
    savedResults: { id: string; toolId: string; toolName: string; title: string; updatedAt: string }[];
  } | null>(null);
  const limit = 25;

  const openActivity = async (u: AdminUser) => {
    setActivityUser(u);
    setActivityData(null);
    setActivityLoading(true);
    const r = await adminFetch<{
      toolsUsed: { toolId: string; toolName: string; runs: number; lastUsed: string }[];
      recentRuns: { id: string; toolId: string; toolName: string; summary: string; status: string; durationMs: number; createdAt: string }[];
      savedResults: { id: string; toolId: string; toolName: string; title: string; updatedAt: string }[];
    }>(`/api/v1/admin/users/${u.id}/activity`);
    setActivityLoading(false);
    if (r.ok && r.data) setActivityData(r.data);
  };

  useEffect(() => { const t = setTimeout(() => { setQDeb(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (qDeb) sp.set('q', qDeb);
    if (role) sp.set('role', role);
    if (status) sp.set('status', status);
    const r = await adminFetch<{ users: AdminUser[]; total: number; page: number; limit: number }>(`/api/v1/admin/users?${sp}`);
    if (r.ok && r.data) { setRows(r.data.users); setTotal(r.data.total); setError(''); } else setError(r.error || 'Could not load users.');
    setLoading(false);
  }, [page, qDeb, role, status]);
  useEffect(() => { void load(); }, [load]);

  const patch = async (id: string, body: Record<string, unknown>, okText: string) => {
    setNotice(null);
    const r = await adminFetch(`/api/v1/admin/users/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) { setNotice({ type: 'success', text: okText }); showActionToast(okText); void load(); } else setNotice({ type: 'error', text: r.error || 'Update failed.' });
  };

  const remove = async (u: AdminUser) => {
    if (!confirm(`Permanently delete ${u.email} and all of their data? This cannot be undone.`)) return;
    setResetLink(null);
    const r = await adminFetch(`/api/v1/admin/users/${u.id}`, { method: 'DELETE' });
    if (r.ok) { const msg = `Deleted ${u.email}.`; setNotice({ type: 'success', text: msg }); showActionToast(msg); void load(); } else setNotice({ type: 'error', text: r.error || 'Delete failed.' });
  };

  const resetPassword = async (u: AdminUser) => {
    setNotice(null);
    setResetLink(null);
    const r = await adminFetch<{ resetUrl: string; emailDelivered: boolean }>(`/api/v1/admin/users/${u.id}/reset-password`, { method: 'POST' });
    if (r.ok && r.data) {
      setResetLink(r.data.resetUrl);
      const msg = r.data.emailDelivered ? `Password reset email sent to ${u.email}.` : `Password reset link generated for ${u.email} (valid 60 min):`;
      setNotice({ type: 'success', text: msg });
      showActionToast(msg);
    } else setNotice({ type: 'error', text: r.error || 'Could not generate reset link.' });
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setResetLink(null);
    setCreateBusy(true);
    const r = await adminFetch('/api/v1/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createForm),
    });
    setCreateBusy(false);
    if (r.ok) {
      const msg = `Created ${createForm.role} account for ${createForm.email}.`;
      setNotice({ type: 'success', text: msg });
      showActionToast(msg, 'User created!');
      setCreateForm({ name: '', email: '', password: '', role: 'user' });
      setShowCreate(false);
      void load();
    } else setNotice({ type: 'error', text: r.error || 'Could not create user.' });
  };

  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div>
      <PageHead
        title="User management"
        icon="Users"
        subtitle={`${total} registered user${total === 1 ? '' : 's'}. Create accounts, promote, suspend, reset passwords or delete.`}
        right={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreate((v) => !v)}>
            <Icon name={showCreate ? 'X' : 'Plus'} size={14} /> {showCreate ? 'Close' : 'Create user'}
          </button>
        }
      />
      {showCreate && (
        <form onSubmit={createUser} className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_130px_auto] lg:items-end">
          <div><label className="label" htmlFor="cu-name">Full name</label><input id="cu-name" className="input" placeholder="Alex Morgan" value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} minLength={2} required /></div>
          <div><label className="label" htmlFor="cu-email">Email</label><input id="cu-email" type="email" className="input" placeholder="user@example.com" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} required /></div>
          <div><label className="label" htmlFor="cu-pw">Password</label><input id="cu-pw" type="password" className="input" placeholder="Min 8 chars + number" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} minLength={8} required /></div>
          <div><label className="label" htmlFor="cu-role">Role</label><select id="cu-role" className="input" value={createForm.role} onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as 'user' | 'admin' })}><option value="user">User</option><option value="admin">Admin</option></select></div>
          <button type="submit" className="btn btn-primary" disabled={createBusy}>{createBusy ? <Spinner /> : <Icon name="Check" size={14} />} Create</button>
        </form>
      )}
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-[1fr_150px_160px]">
        <div className="relative">
          <Icon name="Search" size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9!" placeholder="Search name or email…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        </div>
        <select className="input" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label="Filter by role"><option value="">All roles</option><option value="user">Users</option><option value="admin">Admins</option></select>
        <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status"><option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option></select>
      </div>
      {notice && (
        <div className="mb-4 space-y-2">
          <Alert type={notice.type}>{notice.text}</Alert>
          {resetLink && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
              <code className="flex-1 truncate text-ink">{resetLink}</code>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { void navigator.clipboard.writeText(resetLink); }}>Copy link</button>
            </div>
          )}
        </div>
      )}
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      <div className="card overflow-hidden p-0">
        {loading ? <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading users…</div> : rows.length === 0 ? <p className="p-10 text-center text-sm text-muted">No users match these filters.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-240 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr><th className="px-4 py-3 font-semibold">User</th><th className="px-4 py-3 font-semibold">Role</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 font-semibold">Verified</th><th className="px-4 py-3 font-semibold">Activity</th><th className="px-4 py-3 font-semibold">Joined</th><th className="px-4 py-3 text-right font-semibold">Actions</th></tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const self = u.id === meId;
                  return (
                    <tr key={u.id} className="border-t border-slate-100 align-top odd:bg-white even:bg-slate-50/40">
                      <td className="px-4 py-3"><p className="font-semibold text-ink">{u.name}{self && <span className="ml-1.5 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-bold text-brand">You</span>}</p><p className="text-xs text-muted">{u.email}</p></td>
                      <td className="px-4 py-3"><span className={`chip capitalize ${u.role === 'admin' ? 'badge-key' : ''}`}>{u.role}</span></td>
                      <td className="px-4 py-3"><span className={`chip capitalize ${u.status === 'active' ? 'badge-success' : 'badge-danger'}`}>{u.status}</span></td>
                      <td className="px-4 py-3">{u.emailVerified ? <span className="chip badge-success">Verified</span> : <span className="chip badge-beta">Unverified</span>}</td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={() => void openActivity(u)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-brand transition hover:bg-brand-50"
                          title="View tools used by this user"
                        >
                          <Icon name="Activity" size={13} />
                          {u.runs} runs · {u.saved} saved
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{new Date(u.createdAt).toLocaleDateString()}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {!self && (u.role === 'admin' ? <button type="button" className="btn btn-secondary btn-sm" onClick={() => patch(u.id, { role: 'user' }, `${u.email} is now a regular user.`)}>Make user</button> : <button type="button" className="btn btn-secondary btn-sm" onClick={() => patch(u.id, { role: 'admin' }, `${u.email} is now an administrator.`)}>Make admin</button>)}
                          {!self && (u.status === 'active' ? <button type="button" className="btn btn-secondary btn-sm text-amber-700!" onClick={() => patch(u.id, { status: 'suspended' }, `${u.email} was suspended and signed out.`)}>Suspend</button> : <button type="button" className="btn btn-secondary btn-sm text-emerald-700!" onClick={() => patch(u.id, { status: 'active' }, `${u.email} was reactivated.`)}>Activate</button>)}
                          {!u.emailVerified && <button type="button" className="btn btn-secondary btn-sm" onClick={() => patch(u.id, { emailVerified: true }, `${u.email} is now verified.`)}>Verify</button>}
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => resetPassword(u)}>Reset PW</button>
                          {!self && <button type="button" className="btn btn-secondary btn-sm text-rose-600!" onClick={() => remove(u)}><Icon name="Trash2" size={13} /></button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={pages} onPage={setPage} />
      </div>

      {activityUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="User activity">
          <div className="card flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden p-0">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-extrabold text-ink">{activityUser.name} — Activity</h2>
                <p className="truncate text-xs text-muted">{activityUser.email} · joined {new Date(activityUser.createdAt).toLocaleDateString()}</p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActivityUser(null)}>
                <Icon name="X" size={14} /> Close
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto p-5 scrollbar-thin">
              {activityLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted"><Spinner /> Loading user activity…</div>
              ) : !activityData ? (
                <Alert type="error">Could not load activity for this user.</Alert>
              ) : (
                <>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Tools used up to now ({activityData.toolsUsed.length})</h3>
                    {activityData.toolsUsed.length === 0 ? (
                      <p className="mt-2 text-sm text-muted">This user has not run any tools yet.</p>
                    ) : (
                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        {activityData.toolsUsed.map((t) => (
                          <Link
                            key={t.toolId}
                            href={`/tools/${t.toolId}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs transition hover:border-brand"
                          >
                            <span className="truncate font-semibold text-ink">{t.toolName}</span>
                            <span className="shrink-0 rounded-md bg-brand-50 px-2 py-0.5 font-bold text-brand">{t.runs}×</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Recent tool runs ({activityData.recentRuns.length})</h3>
                    {activityData.recentRuns.length === 0 ? (
                      <p className="mt-2 text-sm text-muted">No recent runs recorded.</p>
                    ) : (
                      <ul className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200">
                        {activityData.recentRuns.map((r) => (
                          <li key={r.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
                            <div className="min-w-0">
                              <p className="font-semibold text-ink">{r.toolName}</p>
                              {r.summary && <p className="mt-0.5 truncate text-muted">{r.summary}</p>}
                            </div>
                            <div className="shrink-0 text-right">
                              <span className={`chip ${r.status === 'success' ? 'badge-success' : 'badge-danger'}`}>{r.status}</span>
                              <p className="mt-1 text-[11px] text-slate-400">{new Date(r.createdAt).toLocaleString()}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {activityData.savedResults.length > 0 && (
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Saved results ({activityData.savedResults.length})</h3>
                      <ul className="mt-2 space-y-1.5">
                        {activityData.savedResults.map((s) => (
                          <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                            <span className="truncate font-semibold text-ink">{s.title}</span>
                            <span className="shrink-0 text-muted">{s.toolName}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================ Tools ============================ */

interface AdminTool { id: string; name: string; category: string; engine: string; runtime: string; status: string; enabled: number | boolean; featured: number | boolean; trending: number | boolean; popular: number | boolean; uses: number }

export function AdminTools() {
  const [rows, setRows] = useState<AdminTool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [onlyDisabled, setOnlyDisabled] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('published');
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await adminFetch<{ tools: AdminTool[] }>('/api/v1/admin/tools');
    if (r.ok && r.data) { setRows(r.data.tools); setError(''); } else setError(r.error || 'Could not load tools.');
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const patch = async (id: string, body: Record<string, unknown>, text: string) => {
    setNotice(null);
    const r = await adminFetch(`/api/v1/admin/tools/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) { setNotice({ type: 'success', text }); showActionToast(text); void load(); } else setNotice({ type: 'error', text: r.error || 'Update failed.' });
  };

  const categories = useMemo(() => Array.from(new Set(rows.map((r) => r.category))).sort(), [rows]);
  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!q || `${r.name} ${r.id}`.toLowerCase().includes(q.toLowerCase())) &&
          (!cat || r.category === cat) &&
          (!statusFilter || (r.status || 'published') === statusFilter) &&
          (!onlyDisabled || !r.enabled)
      ),
    [rows, q, cat, statusFilter, onlyDisabled]
  );

  const allFilteredSelected = filtered.length > 0 && filtered.every((t) => selected.includes(t.id));
  const toggleAll = () => {
    if (allFilteredSelected) setSelected((prev) => prev.filter((id) => !filtered.some((t) => t.id === id)));
    else setSelected((prev) => Array.from(new Set([...prev, ...filtered.map((t) => t.id)])));
  };
  const toggleOne = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const runBulk = async (body: { enabled?: boolean; status?: string }, label: string) => {
    if (!selected.length) return;
    setNotice(null);
    setBulkBusy(true);
    const r = await adminFetch<{ updated: number }>('/api/v1/admin/tools/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: selected, ...body }),
    });
    setBulkBusy(false);
    if (r.ok) {
      const msg = `${label} applied to ${r.data?.updated ?? selected.length} tools.`;
      setNotice({ type: 'success', text: msg });
      showActionToast(msg);
      setSelected([]);
      void load();
    } else setNotice({ type: 'error', text: r.error || 'Bulk update failed.' });
  };

  return (
    <div>
      <PageHead title="Tool management" icon="Wrench" subtitle={`${rows.length} tools in the registry. Filter by status, bulk-update, or edit individual flags.`} />
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-[1fr_180px_180px_auto]">
        <input className="input" placeholder="Search tools…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search tools" />
        <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by category"><option value="">All categories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="beta">Beta</option>
          <option value="maintenance">In maintenance</option>
          <option value="coming_soon">Coming soon</option>
          <option value="requires_key">Requires key</option>
        </select>
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 text-sm text-slate-700"><input type="checkbox" checked={onlyDisabled} onChange={(e) => setOnlyDisabled(e.target.checked)} /> Only disabled</label>
      </div>
      {selected.length > 0 && (
        <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 border-brand/30 bg-brand-50/50 p-3.5">
          <p className="text-sm font-semibold text-ink">{selected.length} tool{selected.length === 1 ? '' : 's'} selected</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-secondary btn-sm" disabled={bulkBusy} onClick={() => runBulk({ enabled: true }, 'Enabled')}>Enable selected</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={bulkBusy} onClick={() => runBulk({ enabled: false }, 'Disabled')}>Disable selected</button>
            <select className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} aria-label="Bulk status">
              <option value="published">Published</option>
              <option value="beta">Beta</option>
              <option value="maintenance">In maintenance</option>
              <option value="coming_soon">Coming soon</option>
              <option value="requires_key">Requires key</option>
            </select>
            <button type="button" className="btn btn-primary btn-sm" disabled={bulkBusy} onClick={() => runBulk({ status: bulkStatus }, `Status = ${bulkStatus}`)}>Apply status</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={bulkBusy} onClick={() => setSelected([])}>Clear</button>
          </div>
        </div>
      )}
      {notice && <div className="mb-4"><Alert type={notice.type}>{notice.text}</Alert></div>}
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      <div className="card overflow-hidden p-0">
        {loading ? <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading tools…</div> : filtered.length === 0 ? <p className="p-10 text-center text-sm text-muted">No tools match.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-225 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3 text-center"><input type="checkbox" className="h-4 w-4 accent-brand" checked={allFilteredSelected} onChange={toggleAll} aria-label="Select all filtered tools" /></th>
                  <th className="px-4 py-3 font-semibold">Tool</th><th className="px-4 py-3 font-semibold">Runtime</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 font-semibold">Uses</th><th className="px-4 py-3 text-center font-semibold">Enabled</th><th className="px-4 py-3 text-center font-semibold">Featured</th><th className="px-4 py-3 text-center font-semibold">Trending</th><th className="px-4 py-3 text-center font-semibold">Popular</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.id} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">
                    <td className="px-4 py-2.5 text-center"><input type="checkbox" className="h-4 w-4 accent-brand" checked={selected.includes(t.id)} onChange={() => toggleOne(t.id)} aria-label={`Select ${t.name}`} /></td>
                    <td className="px-4 py-2.5"><Link href={`/tools/${t.id}`} className="font-semibold text-ink hover:text-brand">{t.name}</Link><p className="text-[11px] text-muted">{t.id} · {t.category} · {t.engine}</p></td>
                    <td className="px-4 py-2.5"><span className="chip capitalize">{t.runtime}</span></td>
                    <td className="px-4 py-2.5">
                      <select
                        className={`rounded-lg border px-2 py-1 text-xs font-semibold outline-none transition-colors ${
                          t.status === 'published'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : t.status === 'beta' || t.status === 'maintenance'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-violet-200 bg-violet-50 text-violet-800'
                        }`}
                        value={t.status || 'published'}
                        onChange={(e) => patch(t.id, { status: e.target.value }, `${t.name}: status = ${e.target.options[e.target.selectedIndex]?.text || e.target.value}.`)}
                        aria-label={`${t.name} status`}
                      >
                        <option value="published">Published</option>
                        <option value="beta">Beta</option>
                        <option value="requires_key">Requires key</option>
                        <option value="maintenance">In maintenance</option>
                        <option value="coming_soon">Coming soon</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5 text-xs tabular-nums text-slate-600">{t.uses}</td>
                    {(['enabled', 'featured', 'trending', 'popular'] as const).map((flag) => (
                      <td key={flag} className="px-4 py-2.5 text-center">
                        <input type="checkbox" className="h-4 w-4 accent-brand" checked={!!t[flag]} onChange={(e) => patch(t.id, { [flag]: e.target.checked }, `${t.name}: ${flag} = ${e.target.checked ? 'yes' : 'no'}.`)} aria-label={`${t.name} ${flag}`} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loading && <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-muted">Showing {filtered.length} of {rows.length} tools.</p>}
      </div>
    </div>
  );
}

/* ============================ Categories ============================ */

interface AdminCat { id: string; name: string; slug: string; description: string; icon: string; sortOrder: number; toolCount: number; runs: number }

export function AdminCategories() {
  const [rows, setRows] = useState<AdminCat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [edit, setEdit] = useState<{ id: string; name: string; description: string; sortOrder: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await adminFetch<{ categories: AdminCat[] }>('/api/v1/admin/categories');
    if (r.ok && r.data) { setRows(r.data.categories); setError(''); } else setError(r.error || 'Could not load categories.');
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!edit) return;
    setNotice(null);
    const r = await adminFetch(`/api/v1/admin/categories/${edit.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: edit.name, description: edit.description, sortOrder: edit.sortOrder }) });
    if (r.ok) { const msg = `Category “${edit.name}” updated.`; setNotice({ type: 'success', text: msg }); showActionToast(msg); setEdit(null); void load(); } else setNotice({ type: 'error', text: r.error || 'Update failed.' });
  };

  return (
    <div>
      <PageHead title="Category management" icon="Layers" subtitle="Rename categories, edit descriptions and control display order. Slugs are fixed because they are used in URLs." />
      {notice && <div className="mb-4"><Alert type={notice.type}>{notice.text}</Alert></div>}
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      {loading ? <div className="card flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading categories…</div> : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((c) => (
            <div key={c.id} className="card p-5">
              {edit?.id === c.id ? (
                <div className="space-y-3">
                  <div><label className="label">Name</label><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
                  <div><label className="label">Description</label><textarea className="input" rows={2} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
                  <div><label className="label">Sort order</label><input type="number" className="input" min={0} max={999} value={edit.sortOrder} onChange={(e) => setEdit({ ...edit, sortOrder: Math.max(0, Number(e.target.value) || 0) })} /></div>
                  <div className="flex gap-2"><button type="button" className="btn btn-primary btn-sm" onClick={save}>Save changes</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => setEdit(null)}>Cancel</button></div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand"><Icon name={c.icon} size={19} /></span>
                      <div>
                        <p className="font-bold text-ink">{c.name}</p>
                        <p className="text-[11px] text-muted">slug: {c.slug} · order {c.sortOrder}</p>
                      </div>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEdit({ id: c.id, name: c.name, description: c.description, sortOrder: c.sortOrder })}><Icon name="PenLine" size={13} /> Edit</button>
                  </div>
                  <p className="mt-3 text-sm text-slate-600">{c.description}</p>
                  <div className="mt-3 flex gap-2"><span className="chip">{c.toolCount} tools</span><span className="chip badge-success">{c.runs} runs</span></div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export { formatDuration };
