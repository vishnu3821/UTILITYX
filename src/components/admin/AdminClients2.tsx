'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { showActionToast } from '@/components/ui/ActionToast';
import { Alert, Spinner } from '@/components/tools/ui';
import { formatBytes, formatDuration } from '@/lib/client/download';
import { adminFetch, PageHead, Pager } from './AdminClients';

function when(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/* ============================ Jobs ============================ */

interface AdminJob { id: string; userId: string; userEmail: string | null; toolId: string; toolName: string; status: string; inputFiles: { name?: string; size?: number }[]; outputName: string | null; outputFileId: string | null; error: string | null; durationMs: number | null; createdAt: string; startedAt: string | null; finishedAt: string | null }
const JOB_CHIP: Record<string, string> = { completed: 'badge-success', failed: 'badge-danger', processing: 'badge-beta', queued: 'badge-beta' };

export function AdminJobs() {
  const [rows, setRows] = useState<AdminJob[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const limit = 25;

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status) sp.set('status', status);
    const r = await adminFetch<{ jobs: AdminJob[]; total: number }>(`/api/v1/admin/jobs?${sp}`);
    if (r.ok && r.data) { setRows(r.data.jobs); setTotal(r.data.total); setError(''); } else setError(r.error || 'Could not load jobs.');
    setLoading(false);
  }, [page, status]);
  useEffect(() => { void load(); }, [load]);

  return (
    <div>
      <PageHead title="Processing jobs" icon="DatabaseZap" subtitle={`${total} server-side processing job${total === 1 ? '' : 's'} recorded.`} right={<div className="flex gap-2"><select className="input w-auto! py-2! text-sm" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter jobs"><option value="">All statuses</option><option value="completed">Completed</option><option value="failed">Failed</option><option value="processing">Processing</option></select><button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}><Icon name="RefreshCw" size={14} /> Refresh</button></div>} />
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      <div className="card overflow-hidden p-0">
        {loading ? <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading jobs…</div> : rows.length === 0 ? <p className="p-10 text-center text-sm text-muted">No processing jobs yet. Jobs appear when users run server tools such as PDF merge or video conversion.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-245 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3 font-semibold">Job</th><th className="px-4 py-3 font-semibold">User</th><th className="px-4 py-3 font-semibold">Tool</th><th className="px-4 py-3 font-semibold">Input</th><th className="px-4 py-3 font-semibold">Output</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 font-semibold">Time</th><th className="px-4 py-3 font-semibold">Created</th></tr></thead>
              <tbody>
                {rows.map((j) => (
                  <tr key={j.id} className="border-t border-slate-100 align-top odd:bg-white even:bg-slate-50/40">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{j.id}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{j.userEmail || j.userId}</td>
                    <td className="px-4 py-2.5 font-semibold text-ink"><Link href={`/tools/${j.toolId}`} className="hover:text-brand">{j.toolName}</Link><span className="block text-[11px] font-normal text-muted">{j.toolId}</span></td>
                    <td className="max-w-50 px-4 py-2.5 text-xs text-slate-600 wrap-anywhere">{(j.inputFiles || []).map((f, i) => <span key={i} className="block">{f.name || 'file'}{f.size ? ` · ${formatBytes(f.size)}` : ''}</span>)}{(!j.inputFiles || !j.inputFiles.length) && '—'}</td>
                    <td className="max-w-45 px-4 py-2.5 text-xs text-slate-600 wrap-anywhere">{j.outputName || '—'}</td>
                    <td className="px-4 py-2.5"><span className={`chip capitalize ${JOB_CHIP[j.status] || ''}`}>{j.status}</span>{j.error && <p className="mt-1 max-w-55 text-[11px] text-rose-600 wrap-anywhere">{j.error}</p>}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{j.durationMs !== null ? formatDuration(j.durationMs) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{when(j.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={Math.max(1, Math.ceil(total / limit))} onPage={setPage} />
      </div>
    </div>
  );
}

/* ============================ Feedback ============================ */

interface AdminFeedback { id: string; userId: string; userEmail: string | null; toolId: string | null; toolName: string | null; rating: number; message: string; status: string; createdAt: string }

export function AdminFeedback() {
  const [rows, setRows] = useState<AdminFeedback[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const limit = 25;

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status) sp.set('status', status);
    const r = await adminFetch<{ feedback: AdminFeedback[]; total: number }>(`/api/v1/admin/feedback?${sp}`);
    if (r.ok && r.data) { setRows(r.data.feedback); setTotal(r.data.total); setError(''); } else setError(r.error || 'Could not load feedback.');
    setLoading(false);
  }, [page, status]);
  useEffect(() => { void load(); }, [load]);

  const mark = async (id: string, next: string) => {
    setNotice('');
    const r = await adminFetch(`/api/v1/admin/feedback?id=${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: next }) });
    if (r.ok) { const msg = `Feedback marked as ${next}.`; setNotice(msg); showActionToast(msg); void load(); } else setError(r.error || 'Update failed.');
  };

  return (
    <div>
      <PageHead title="User feedback" icon="MessageSquareText" subtitle={`${total} rating${total === 1 ? '' : 's'} and message${total === 1 ? '' : 's'} from users.`} right={<select className="input w-auto! py-2! text-sm" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter feedback"><option value="">All statuses</option><option value="open">Open</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option></select>} />
      {notice && <div className="mb-4"><Alert type="success">{notice}</Alert></div>}
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      {loading ? <div className="card flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading feedback…</div> : rows.length === 0 ? <div className="card p-10 text-center text-sm text-muted">No feedback yet. Users can rate any tool from its page.</div> : (
        <div className="space-y-3">
          {rows.map((f) => (
            <div key={f.id} className="card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-0.5 text-amber-400">{Array.from({ length: 5 }).map((_, i) => <Icon key={i} name="Star" size={14} fill={i < f.rating ? 'currentColor' : 'none'} className={i < f.rating ? '' : 'text-slate-300'} />)}</span>
                    <span className="text-xs font-bold text-ink">{f.rating}/5</span>
                    {f.toolId ? <Link href={`/tools/${f.toolId}`} className="chip hover:border-brand hover:text-brand">{f.toolName || f.toolId}</Link> : <span className="chip">General</span>}
                    <span className={`chip capitalize ${f.status === 'open' ? 'badge-beta' : f.status === 'resolved' ? 'badge-success' : ''}`}>{f.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted">{f.userEmail || f.userId} · {when(f.createdAt)}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {f.status !== 'reviewed' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => mark(f.id, 'reviewed')}>Mark reviewed</button>}
                  {f.status !== 'resolved' && <button type="button" className="btn btn-secondary btn-sm text-emerald-700!" onClick={() => mark(f.id, 'resolved')}>Resolve</button>}
                </div>
              </div>
              {f.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">{f.message}</p>}
            </div>
          ))}
          <div className="card p-0"><Pager page={page} pages={Math.max(1, Math.ceil(total / limit))} onPage={setPage} /></div>
        </div>
      )}
    </div>
  );
}

/* ============================ Tickets ============================ */

interface AdminTicket { id: string; userId: string; userEmail: string | null; subject: string; message: string; status: string; priority: string; createdAt: string; updatedAt: string }
const TSTATUS: Record<string, { label: string; cls: string }> = { open: { label: 'Open', cls: 'badge-beta' }, in_progress: { label: 'In progress', cls: 'badge-key' }, closed: { label: 'Closed', cls: 'badge-success' } };

export function AdminTickets() {
  const [rows, setRows] = useState<AdminTicket[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const limit = 25;

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status) sp.set('status', status);
    const r = await adminFetch<{ tickets: AdminTicket[]; total: number }>(`/api/v1/admin/tickets?${sp}`);
    if (r.ok && r.data) { setRows(r.data.tickets); setTotal(r.data.total); setError(''); } else setError(r.error || 'Could not load tickets.');
    setLoading(false);
  }, [page, status]);
  useEffect(() => { void load(); }, [load]);

  const setTicketStatus = async (id: string, next: string) => {
    setNotice('');
    const r = await adminFetch(`/api/v1/admin/tickets?id=${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: next }) });
    if (r.ok) { const msg = next === 'closed' ? 'Ticket closed. The user was notified.' : `Ticket marked as ${TSTATUS[next]?.label || next}.`; setNotice(msg); showActionToast(msg); void load(); } else setError(r.error || 'Update failed.');
  };

  return (
    <div>
      <PageHead title="Support tickets" icon="LifeBuoy" subtitle={`${total} ticket${total === 1 ? '' : 's'} from users. Closing a ticket notifies the user.`} right={<select className="input w-auto! py-2! text-sm" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter tickets"><option value="">All statuses</option><option value="open">Open</option><option value="in_progress">In progress</option><option value="closed">Closed</option></select>} />
      {notice && <div className="mb-4"><Alert type="success">{notice}</Alert></div>}
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      {loading ? <div className="card flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading tickets…</div> : rows.length === 0 ? <div className="card p-10 text-center text-sm text-muted">No support tickets yet.</div> : (
        <div className="space-y-3">
          {rows.map((t) => (
            <div key={t.id} className="card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-ink">{t.subject}</p>
                  <p className="mt-0.5 text-xs text-muted">{t.userEmail || t.userId} · opened {when(t.createdAt)} · priority <span className="font-semibold capitalize">{t.priority}</span></p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`chip ${TSTATUS[t.status]?.cls || ''}`}>{TSTATUS[t.status]?.label || t.status}</span>
                  {t.status !== 'in_progress' && t.status !== 'closed' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTicketStatus(t.id, 'in_progress')}>Start progress</button>}
                  {t.status !== 'closed' && <button type="button" className="btn btn-secondary btn-sm text-emerald-700!" onClick={() => setTicketStatus(t.id, 'closed')}>Close ticket</button>}
                  {t.status === 'closed' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTicketStatus(t.id, 'open')}>Reopen</button>}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">{t.message}</p>
            </div>
          ))}
          <div className="card p-0"><Pager page={page} pages={Math.max(1, Math.ceil(total / limit))} onPage={setPage} /></div>
        </div>
      )}
    </div>
  );
}

/* ============================ Files ============================ */

interface AdminFile { id: string; userId: string; userEmail: string | null; name: string; mime: string; size: number; isOutput: boolean; createdAt: string; expiresAt: string; deletedAt: string | null }

export function AdminFiles() {
  const [rows, setRows] = useState<AdminFile[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState({ active: 0, bytes: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const limit = 25;

  const load = useCallback(async () => {
    setLoading(true);
    const r = await adminFetch<{ files: AdminFile[]; total: number; summary: { active: number; bytes: number } }>(`/api/v1/admin/files?page=${page}&limit=${limit}`);
    if (r.ok && r.data) { setRows(r.data.files); setTotal(r.data.total); setSummary(r.data.summary); setError(''); } else setError(r.error || 'Could not load files.');
    setLoading(false);
  }, [page]);
  useEffect(() => { void load(); }, [load]);

  const remove = async (f: AdminFile) => {
    if (!confirm(`Delete stored file “${f.name}” from disk?`)) return;
    setBusy(true);
    const r = await adminFetch(`/api/v1/admin/files?id=${encodeURIComponent(f.id)}`, { method: 'DELETE' });
    setBusy(false);
    if (r.ok) { const msg = `Deleted ${f.name}.`; setNotice(msg); showActionToast(msg); void load(); } else setError(r.error || 'Delete failed.');
  };

  const cleanup = async () => {
    setBusy(true);
    const r = await adminFetch<{ cleaned: number }>('/api/v1/admin/files', { method: 'DELETE' });
    setBusy(false);
    if (r.ok && r.data) { const msg = `Cleanup finished: ${r.data.cleaned} expired file${r.data.cleaned === 1 ? '' : 's'} removed.`; setNotice(msg); showActionToast(msg); void load(); } else setError(r.error || 'Cleanup failed.');
  };

  return (
    <div>
      <PageHead
        title="File monitoring"
        icon="FolderOpen"
        subtitle={`${summary.active} active file${summary.active === 1 ? '' : 's'} · ${formatBytes(summary.bytes)} stored. Files expire automatically and are deleted.`}
        right={<div className="flex flex-wrap gap-2"><button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}><Icon name="RefreshCw" size={14} /> Refresh</button><button type="button" className="btn btn-secondary btn-sm text-rose-600!" onClick={cleanup} disabled={busy}>{busy ? <Spinner /> : <Icon name="Trash2" size={14} />} Clean up expired files</button></div>}
      />
      {notice && <div className="mb-4"><Alert type="success">{notice}</Alert></div>}
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      <div className="card overflow-hidden p-0">
        {loading ? <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading files…</div> : rows.length === 0 ? <p className="p-10 text-center text-sm text-muted">No files stored yet. Uploaded and generated files from server tools appear here with their expiry time.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-225 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3 font-semibold">File</th><th className="px-4 py-3 font-semibold">Owner</th><th className="px-4 py-3 font-semibold">Type</th><th className="px-4 py-3 font-semibold">Size</th><th className="px-4 py-3 font-semibold">Kind</th><th className="px-4 py-3 font-semibold">Created</th><th className="px-4 py-3 font-semibold">Expires</th><th className="px-4 py-3 font-semibold">State</th><th className="w-10 px-2 py-3" /></tr></thead>
              <tbody>
                {rows.map((f) => {
                  const expired = new Date(f.expiresAt).getTime() < Date.now();
                  return (
                    <tr key={f.id} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">
                      <td className="max-w-55 px-4 py-2.5"><p className="truncate font-semibold text-ink">{f.name}</p><p className="font-mono text-[10px] text-muted">{f.id}</p></td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{f.userEmail || f.userId}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{f.mime}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-600">{formatBytes(f.size)}</td>
                      <td className="px-4 py-2.5"><span className="chip">{f.isOutput ? 'Output' : 'Input'}</span></td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{when(f.createdAt)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{when(f.expiresAt)}</td>
                      <td className="px-4 py-2.5">{f.deletedAt ? <span className="chip badge-danger">Deleted</span> : expired ? <span className="chip badge-beta">Expired</span> : <span className="chip badge-success">Active</span>}</td>
                      <td className="px-2 py-2.5">{!f.deletedAt && <button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500" onClick={() => remove(f)} disabled={busy} aria-label={`Delete ${f.name}`}><Icon name="Trash2" size={14} /></button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={Math.max(1, Math.ceil(total / limit))} onPage={setPage} />
      </div>
    </div>
  );
}

/* ============================ Audit ============================ */

interface AuditRow { id: string; actorId: string | null; actorEmail: string | null; action: string; target: string | null; meta: Record<string, unknown>; ip: string | null; createdAt: string }

export function AdminAudit() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [deb, setDeb] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const limit = 40;

  useEffect(() => { const t = setTimeout(() => { setDeb(action); setPage(1); }, 300); return () => clearTimeout(t); }, [action]);

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (deb) sp.set('action', deb);
    const r = await adminFetch<{ logs: AuditRow[]; total: number }>(`/api/v1/admin/audit?${sp}`);
    if (r.ok && r.data) { setRows(r.data.logs); setTotal(r.data.total); setError(''); } else setError(r.error || 'Could not load audit logs.');
    setLoading(false);
  }, [page, deb]);
  useEffect(() => { void load(); }, [load]);

  return (
    <div>
      <PageHead title="Audit logs" icon="FileSearch" subtitle={`${total} security-relevant event${total === 1 ? '' : 's'}: logins, signups, admin actions, deletions and more.`} right={<div className="flex gap-2"><input className="input w-56! py-2! text-sm" placeholder="Filter by action (e.g. auth.)" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter audit action" /><button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}><Icon name="RefreshCw" size={14} /> Refresh</button></div>} />
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      <div className="card overflow-hidden p-0">
        {loading ? <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading audit logs…</div> : rows.length === 0 ? <p className="p-10 text-center text-sm text-muted">No audit events found.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-225 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3 font-semibold">When</th><th className="px-4 py-3 font-semibold">Actor</th><th className="px-4 py-3 font-semibold">Action</th><th className="px-4 py-3 font-semibold">Target</th><th className="px-4 py-3 font-semibold">Details</th><th className="px-4 py-3 font-semibold">IP</th></tr></thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id} className="border-t border-slate-100 align-top odd:bg-white even:bg-slate-50/40">
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{when(l.createdAt)}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{l.actorEmail || 'system'}</td>
                    <td className="px-4 py-2.5"><span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">{l.action}</span></td>
                    <td className="max-w-40 px-4 py-2.5 font-mono text-[11px] text-slate-500 wrap-anywhere">{l.target || '—'}</td>
                    <td className="max-w-65 px-4 py-2.5 font-mono text-[10.5px] text-slate-500 wrap-anywhere">{l.meta && Object.keys(l.meta).length ? JSON.stringify(l.meta) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-500">{l.ip || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} pages={Math.max(1, Math.ceil(total / limit))} onPage={setPage} />
      </div>
    </div>
  );
}

/* ============================ Settings ============================ */

interface SettingsData {
  settings: { site_name: string; tagline: string; signups_enabled: boolean; max_upload_mb: number; file_ttl_hours: number; maintenance_mode: boolean; announcement_text?: string };
  environment: { emailDelivery: boolean; aiChatbot: boolean; appSecretCustom: boolean; nodeEnv: string };
}

export function AdminSettings() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [form, setForm] = useState<SettingsData['settings'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annEmail, setAnnEmail] = useState(true);
  const [annTarget, setAnnTarget] = useState<'all' | 'selected'>('all');
  const [memberList, setMemberList] = useState<{ id: string; name: string; email: string }[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [memberFilter, setMemberFilter] = useState('');
  const [bannerText, setBannerText] = useState('');
  const [annBusy, setAnnBusy] = useState(false);
  const [draftBusy, setDraftBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [r, uRes] = await Promise.all([
      adminFetch<SettingsData>('/api/v1/admin/settings'),
      adminFetch<{ users: { id: string; name: string; email: string }[] }>('/api/v1/admin/users?limit=200&status=active'),
    ]);
    if (r.ok && r.data) { setData(r.data); setForm(r.data.settings); setBannerText(r.data.settings.announcement_text || ''); setError(''); } else setError(r.error || 'Could not load settings.');
    if (uRes.ok && uRes.data) setMemberList(uRes.data.users || []);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setNotice('');
    setBusy(true);
    const r = await adminFetch('/api/v1/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    setBusy(false);
    if (r.ok) { setNotice('Settings saved.'); showActionToast('System settings updated.'); void load(); } else setError(r.error || 'Could not save settings.');
  };

  const cleanup = async () => {
    setNotice('');
    setBusy(true);
    const r = await adminFetch<{ cleaned: number }>('/api/v1/admin/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cleanup_files: true }) });
    setBusy(false);
    if (r.ok && r.data) { const msg = `Cleanup done: ${r.data.cleaned} expired file${r.data.cleaned === 1 ? '' : 's'} removed.`; setNotice(msg); showActionToast(msg); void load(); } else setError(r.error || 'Cleanup failed.');
  };

  const sendAnnouncement = async (mode: 'notify' | 'banner' | 'both' | 'clear_banner') => {
    setNotice('');
    setError('');
    setAnnBusy(true);
    const r = await adminFetch<{ notified?: number; emailed?: number; cleared?: boolean }>('/api/v1/admin/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: annTitle,
        body: annBody,
        bannerText,
        sendEmail: annEmail,
        target: annTarget,
        userIds: annTarget === 'selected' ? selectedIds : undefined,
        mode,
      }),
    });
    setAnnBusy(false);
    if (r.ok) {
      if (mode === 'clear_banner') {
        setBannerText('');
        setNotice('Site announcement banner cleared.');
        showActionToast('Site announcement cleared.');
      } else if (mode === 'banner') {
        setNotice('Site announcement banner updated.');
        showActionToast('Live announcement updated.');
      } else {
        const emailNote = r.data?.emailed ? ` and emailed ${r.data.emailed} user${r.data.emailed === 1 ? '' : 's'}` : '';
        const msg = `Sent notification to ${r.data?.notified ?? 0} active users${emailNote}${mode === 'both' ? ' and updated top banner' : ''}.`;
        setNotice(msg);
        showActionToast(msg, 'Broadcast sent!');
        setAnnTitle('');
        setAnnBody('');
      }
      void load();
    } else setError(r.error || 'Could not send announcement.');
  };

  const elaborateAnnouncement = async () => {
    setError('');
    setDraftBusy(true);
    const r = await adminFetch<{ title: string; body: string }>('/api/v1/admin/announcements/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: annTitle, body: annBody }),
    });
    setDraftBusy(false);
    if (r.ok && r.data) {
      setAnnTitle(r.data.title);
      setAnnBody(r.data.body);
    } else {
      setError(r.error || 'Could not generate announcement text.');
    }
  };

  if (loading && !data) return <div className="card flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading settings…</div>;
  if (!form || !data) return <div><PageHead title="System settings" icon="Settings" /><Alert type="error">{error || 'Settings unavailable.'}</Alert></div>;

  const env = data.environment;
  return (
    <div className="space-y-5">
      <PageHead title="System settings" icon="Settings" subtitle="Platform-wide configuration stored in the database. Some integrations are controlled only by server environment variables." />
      {notice && <Alert type="success">{notice}</Alert>}
      {error && <Alert type="error">{error}</Alert>}

      <form onSubmit={save} className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">General</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="as-name">Site name</label><input id="as-name" className="input" value={form.site_name} onChange={(e) => setForm({ ...form, site_name: e.target.value })} minLength={2} maxLength={40} required /></div>
          <div><label className="label" htmlFor="as-tag">Tagline</label><input id="as-tag" className="input" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} maxLength={120} /></div>
          <div><label className="label" htmlFor="as-mb">Max upload size (MB)</label><input id="as-mb" type="number" className="input" min={1} max={200} value={form.max_upload_mb} onChange={(e) => setForm({ ...form, max_upload_mb: Math.min(200, Math.max(1, Number(e.target.value) || 1)) })} /></div>
          <div><label className="label" htmlFor="as-ttl">File lifetime (hours)</label><input id="as-ttl" type="number" className="input" min={1} max={720} value={form.file_ttl_hours} onChange={(e) => setForm({ ...form, file_ttl_hours: Math.min(720, Math.max(1, Number(e.target.value) || 1)) })} /></div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4"><input type="checkbox" className="mt-1" checked={form.signups_enabled} onChange={(e) => setForm({ ...form, signups_enabled: e.target.checked })} /><span><span className="block text-sm font-bold text-ink">Allow new signups</span><span className="block text-xs text-muted">When off, the signup page stops accepting new users.</span></span></label>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4"><input type="checkbox" className="mt-1" checked={form.maintenance_mode} onChange={(e) => setForm({ ...form, maintenance_mode: e.target.checked })} /><span><span className="block text-sm font-bold text-ink">Maintenance mode</span><span className="block text-xs text-muted">Shows a maintenance notice to regular users. Admins can still sign in.</span></span></label>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <Icon name="Check" size={15} />} Save settings</button>
          <button type="button" className="btn btn-secondary" onClick={cleanup} disabled={busy}><Icon name="Trash2" size={15} /> Clean up expired files now</button>
        </div>
      </form>

      <div className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Broadcast announcements</h2>
        <p className="mt-1 text-sm text-muted">Send an in-app notification to all active users or show a top announcement banner across the site.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Top site banner</p>
            <div>
              <label className="label" htmlFor="ann-banner">Banner message</label>
              <input id="ann-banner" className="input" placeholder="New AI Background Remover is live!" value={bannerText} onChange={(e) => setBannerText(e.target.value)} maxLength={240} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary btn-sm" disabled={annBusy || !bannerText.trim()} onClick={() => sendAnnouncement('banner')}>Update banner</button>
              {form.announcement_text && <button type="button" className="btn btn-secondary btn-sm" disabled={annBusy} onClick={() => sendAnnouncement('clear_banner')}>Clear banner</button>}
            </div>
          </div>
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Notify &amp; email members</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setAnnTarget('all')}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${annTarget === 'all' ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600'}`}
              >
                All active ({memberList.length})
              </button>
              <button
                type="button"
                onClick={() => setAnnTarget('selected')}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${annTarget === 'selected' ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600'}`}
              >
                Selected members ({selectedIds.length})
              </button>
            </div>
            {annTarget === 'selected' && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5">
                <div className="flex items-center gap-2">
                  <input
                    className="input py-1.5! text-xs"
                    placeholder="Search member name or email…"
                    value={memberFilter}
                    onChange={(e) => setMemberFilter(e.target.value)}
                  />
                  <button type="button" className="text-[11px] font-semibold text-brand hover:underline shrink-0" onClick={() => setSelectedIds(memberList.map((m) => m.id))}>All</button>
                  <button type="button" className="text-[11px] font-semibold text-slate-500 hover:underline shrink-0" onClick={() => setSelectedIds([])}>Clear</button>
                </div>
                <div className="max-h-36 space-y-1 overflow-y-auto scrollbar-thin">
                  {memberList
                    .filter((m) => !memberFilter.trim() || `${m.name} ${m.email}`.toLowerCase().includes(memberFilter.trim().toLowerCase()))
                    .map((m) => {
                      const checked = selectedIds.includes(m.id);
                      return (
                        <label key={m.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => setSelectedIds((prev) => (checked ? prev.filter((x) => x !== m.id) : [...prev, m.id]))}
                          />
                          <span className="truncate font-semibold text-ink">{m.name}</span>
                          <span className="truncate text-[11px] text-muted">{m.email}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            )}
            <div>
              <label className="label" htmlFor="ann-title">Notification title</label>
              <input id="ann-title" className="input" placeholder="New tools added" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} maxLength={120} />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="label mb-0!" htmlFor="ann-body">Message (optional)</label>
                <button
                  type="button"
                  disabled={draftBusy || annBusy || (!annTitle.trim() && !annBody.trim())}
                  onClick={() => void elaborateAnnouncement()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline disabled:opacity-45"
                >
                  {draftBusy ? <Spinner /> : <Icon name="Sparkles" size={13} />} {draftBusy ? 'Elaborating…' : 'Elaborate with AI'}
                </button>
              </div>
              <textarea id="ann-body" className="input mt-1.5" rows={3} placeholder="Type a short note (e.g. New chatbot added) and click Elaborate with AI…" value={annBody} onChange={(e) => setAnnBody(e.target.value)} maxLength={2000} />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
              <input type="checkbox" checked={annEmail} onChange={(e) => setAnnEmail(e.target.checked)} disabled={!env.emailDelivery} />
              <span>Also email {annTarget === 'selected' ? `${selectedIds.length} selected` : 'all active'} users {env.emailDelivery ? '(SMTP ready)' : '(configure SMTP first)'}</span>
            </label>
            <button type="button" className="btn btn-primary btn-sm" disabled={annBusy || !annTitle.trim() || (annTarget === 'selected' && selectedIds.length === 0)} onClick={() => sendAnnouncement('notify')}>
              <Icon name="Send" size={14} /> {annEmail && env.emailDelivery ? 'Send notification & email' : 'Send notification'}
            </button>
          </div>
        </div>
      </div>

      <div className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Environment check</h2>
        <p className="mt-1 text-sm text-muted">Read-only status of server integrations. Secrets are never shown here, only whether they are configured.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            { label: 'Email delivery (SMTP)', ok: env.emailDelivery, on: 'Configured — verification and reset emails are sent by SMTP.', off: 'Not configured — verification and reset links are shown on screen (development mode).' },
            { label: 'AI Chatbot (OPENAI_API_KEY)', ok: env.aiChatbot, on: 'Configured — the AI Chatbot can call the provider.', off: 'Not configured — the AI Chatbot reports this and does not fake answers.' },
            { label: 'APP_SECRET', ok: env.appSecretCustom, on: 'A custom secret is set.', off: 'Using the development default. Set APP_SECRET before going to production.' },
            { label: 'Node environment', ok: env.nodeEnv === 'production', on: 'Running in production mode.', off: `Running in ${env.nodeEnv} mode.` },
          ].map((row) => (
            <div key={row.label} className={`flex items-start gap-3 rounded-2xl border p-4 ${row.ok ? 'border-emerald-200 bg-emerald-50/50' : 'border-amber-200 bg-amber-50/50'}`}>
              <Icon name={row.ok ? 'CircleCheck' : 'Info'} size={18} className={`mt-0.5 shrink-0 ${row.ok ? 'text-emerald-600' : 'text-amber-600'}`} />
              <div>
                <p className="text-sm font-bold text-ink">{row.label}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{row.ok ? row.on : row.off}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
