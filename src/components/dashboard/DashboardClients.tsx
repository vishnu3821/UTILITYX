'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, CopyButton, Spinner } from '@/components/tools/ui';
import { downloadBlob, formatDuration } from '@/lib/client/download';
import type { AuthUser } from '@/lib/server/auth';

function when(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/* ============================ History ============================ */

interface HistRow { id: string; toolId: string; toolName: string; toolCategory: string; summary: string; status: string; durationMs: number; createdAt: string }

export function HistoryClient() {
  const [rows, setRows] = useState<HistRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const limit = 20;

  const load = useCallback(async (p: number) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/history?page=${p}&limit=${limit}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not load history.');
      setRows(json.data.history || []);
      setTotal(json.data.total || 0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(page); }, [page, load]);

  const remove = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/history?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) { setRows((r) => r.filter((x) => x.id !== id)); setTotal((t) => Math.max(0, t - 1)); } else setError('Could not delete that entry.');
    } catch { setError('Could not delete that entry.'); }
    setBusy(false);
  };

  const clearAll = async () => {
    if (!confirm('Delete your entire processing history? This cannot be undone.')) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/history', { method: 'DELETE' });
      if (res.ok) { setRows([]); setTotal(0); setPage(1); } else setError('Could not clear history.');
    } catch { setError('Could not clear history.'); }
    setBusy(false);
  };

  const pages = Math.max(1, Math.ceil(total / limit));

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ink"><Icon name="History" size={22} className="text-brand" /> Processing history</h1>
          <p className="mt-1 text-sm text-muted">{total} record{total === 1 ? '' : 's'} of tools you ran, newest first.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm text-rose-600!" onClick={clearAll} disabled={busy || total === 0}><Icon name="Trash2" size={14} /> Clear all history</button>
      </div>
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      <div className="card overflow-hidden p-0">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading history…</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Icon name="History" size={26} /></span>
            <h2 className="mt-3 text-lg font-bold text-ink">No history yet</h2>
            <p className="mt-1 text-sm text-muted">Every tool you use is recorded here so you can find it again.</p>
            <Link href="/tools" className="btn btn-primary mt-4"><Icon name="Play" size={15} /> Try a tool</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-180 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tool</th>
                  <th className="px-4 py-3 font-semibold">Result</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Time</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="w-12 px-2 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">
                    <td className="px-4 py-3 font-semibold text-ink"><Link href={`/tools/${r.toolId}`} className="hover:text-brand">{r.toolName}</Link></td>
                    <td className="max-w-70 px-4 py-3 text-slate-600 wrap-anywhere">{r.summary || '—'}</td>
                    <td className="px-4 py-3"><span className={`chip ${r.status === 'success' ? 'badge-success' : 'badge-danger'}`}>{r.status === 'success' ? 'Success' : 'Failed'}</span></td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{r.durationMs ? formatDuration(r.durationMs) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{when(r.createdAt)}</td>
                    <td className="px-2 py-3">
                      <button type="button" onClick={() => remove(r.id)} disabled={busy} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label="Delete history entry"><Icon name="X" size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
            <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}><Icon name="ChevronLeft" size={14} /> Previous</button>
            <span className="text-xs text-muted">Page {page} of {pages}</span>
            <button type="button" className="btn btn-secondary btn-sm" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>Next <Icon name="ChevronRight" size={14} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================ Saved results ============================ */

interface SavedRow { id: string; toolId: string; toolName: string; title: string; content: string; updatedAt: string }

export function SavedResultsClient() {
  const [rows, setRows] = useState<SavedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const [shareTarget, setShareTarget] = useState<string | null>(null);
  const [shareExpiry, setShareExpiry] = useState<string>('168');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareLinks, setShareLinks] = useState<Record<string, { url: string; expiresAt: string | null }>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/v1/results', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not load saved results.');
      setRows(json.data.results || []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const remove = async (id: string) => {
    if (!confirm('Delete this saved result?')) return;
    const res = await fetch(`/api/v1/results/${id}`, { method: 'DELETE' });
    if (res.ok) setRows((r) => r.filter((x) => x.id !== id));
    else setError('Could not delete that result.');
  };

  const rename = async () => {
    if (!editing || !editing.title.trim()) return;
    const res = await fetch(`/api/v1/results/${editing.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: editing.title.trim() }) });
    if (res.ok) {
      setRows((r) => r.map((x) => (x.id === editing.id ? { ...x, title: editing.title.trim() } : x)));
      setEditing(null);
    } else setError('Could not rename that result.');
  };

  const createShare = async (id: string) => {
    setShareBusy(true);
    setError('');
    try {
      const hours = shareExpiry === 'never' ? null : Number(shareExpiry);
      const res = await fetch(`/api/v1/results/${id}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresInHours: hours }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not create share link.');
      const fullUrl = typeof window !== 'undefined' ? `${window.location.origin}${json.data.shareUrl}` : json.data.shareUrl;
      setShareLinks((prev) => ({ ...prev, [id]: { url: fullUrl, expiresAt: json.data.expiresAt } }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setShareBusy(false);
    }
  };

  const revokeShare = async (id: string) => {
    setShareBusy(true);
    try {
      await fetch(`/api/v1/results/${id}/share`, { method: 'DELETE' });
      setShareLinks((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setShareTarget(null);
    } finally {
      setShareBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ink"><Icon name="Star" size={22} className="text-brand" /> Saved results</h1>
        <p className="mt-1 text-sm text-muted">Notes, flashcard decks, quizzes and checklists you saved from tools. Stored in your account (up to 500).</p>
      </div>
      {error && <div className="mb-4"><Alert type="error">{error}</Alert></div>}
      {loading ? (
        <div className="card flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading saved results…</div>
      ) : rows.length === 0 ? (
        <div className="card p-10 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-400"><Icon name="Star" size={26} /></span>
          <h2 className="mt-3 text-lg font-bold text-ink">Nothing saved yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Open Notes, Flashcards, Quiz Maker or Packing Checklist and press “Save to account”.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/tools/notes" className="btn btn-primary btn-sm"><Icon name="NotebookPen" size={14} /> Open Notes</Link>
            <Link href="/tools/flashcards" className="btn btn-secondary btn-sm"><Icon name="Layers" size={14} /> Flashcards</Link>
          </div>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="card overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand"><Icon name="Star" size={18} /></span>
                  <div className="min-w-0">
                    {editing?.id === r.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input className="input w-56! py-1.5! text-sm" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} aria-label="Result title" />
                        <button type="button" className="btn btn-primary btn-sm" onClick={rename}>Save</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                      </div>
                    ) : (
                      <p className="truncate text-sm font-bold text-ink">{r.title}</p>
                    )}
                    <p className="mt-0.5 text-xs text-muted">{r.toolName} · {r.content.length} characters · updated {when(r.updatedAt)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpenId(openId === r.id ? null : r.id)}><Icon name={openId === r.id ? 'EyeOff' : 'Eye'} size={14} /> {openId === r.id ? 'Hide' : 'View'}</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShareTarget(shareTarget === r.id ? null : r.id)}><Icon name="Share2" size={14} /> Share</button>
                  <CopyButton text={r.content} label="" className="btn btn-secondary btn-sm px-2.5!" />
                  <button type="button" className="btn btn-secondary btn-sm px-2.5!" onClick={() => downloadBlob(`${r.title.replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '-').toLowerCase() || 'saved-result'}.txt`, new Blob([r.content], { type: 'text/plain;charset=utf-8' }))} aria-label="Download result"><Icon name="Download" size={14} /></button>
                  <button type="button" className="btn btn-secondary btn-sm px-2.5!" onClick={() => setEditing({ id: r.id, title: r.title })} aria-label="Rename result"><Icon name="PenLine" size={14} /></button>
                  <button type="button" className="btn btn-secondary btn-sm px-2.5! text-rose-600!" onClick={() => remove(r.id)} aria-label="Delete result"><Icon name="Trash2" size={14} /></button>
                </div>
              </div>
              {shareTarget === r.id && (
                <div className="border-t border-slate-100 bg-brand-50/40 px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink">Public link expiry:</span>
                      <select className="input w-auto! py-1! text-xs" value={shareExpiry} onChange={(e) => setShareExpiry(e.target.value)} aria-label="Share link expiry">
                        <option value="24">24 hours</option>
                        <option value="168">7 days</option>
                        <option value="720">30 days</option>
                        <option value="never">Never expires</option>
                      </select>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => void createShare(r.id)} disabled={shareBusy}>
                        {shareBusy ? <Spinner /> : <Icon name="Link2" size={13} />} {shareLinks[r.id] ? 'Regenerate link' : 'Create share link'}
                      </button>
                      {shareLinks[r.id] && (
                        <button type="button" className="btn btn-secondary btn-sm text-rose-600!" onClick={() => void revokeShare(r.id)} disabled={shareBusy}>
                          Revoke
                        </button>
                      )}
                    </div>
                    {shareLinks[r.id] && (
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="max-w-xs truncate rounded bg-white px-2 py-1 text-xs text-slate-700 border border-slate-200">{shareLinks[r.id].url}</code>
                        <CopyButton text={shareLinks[r.id].url} label="Copy link" />
                      </div>
                    )}
                  </div>
                </div>
              )}
              {openId === r.id && <pre className="max-h-96 overflow-auto whitespace-pre-wrap wrap-break-word border-t border-slate-100 bg-slate-50 p-4 font-mono text-[12.5px] leading-relaxed text-slate-800 scrollbar-thin">{r.content}</pre>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ============================ Settings ============================ */

export function SettingsClient({ user, signInMethods = { google: false, password: true } }: { user: AuthUser; signInMethods?: { google: boolean; password: boolean } }) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [hasPw, setHasPw] = useState(signInMethods.password);
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delAgree, setDelAgree] = useState(false);
  const [delMsg, setDelMsg] = useState('');
  const [delBusy, setDelBusy] = useState(false);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileBusy(true);
    try {
      const res = await fetch('/api/v1/users/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }) });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || 'Could not update profile.');
      setProfileMsg({ type: 'success', text: 'Profile updated.' });
      router.refresh();
    } catch (err) {
      setProfileMsg({ type: 'error', text: (err as Error).message });
    }
    setProfileBusy(false);
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (pw.next !== pw.confirm) { setPwMsg({ type: 'error', text: 'The new passwords do not match.' }); return; }
    setPwBusy(true);
    try {
      const res = await fetch('/api/v1/users/me/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }) });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || 'Could not change the password.');
      setPwMsg({ type: 'success', text: hasPw ? 'Password changed. Other devices were signed out.' : 'Password set! You can now sign in with email and password too.' });
      setHasPw(true);
      setPw({ current: '', next: '', confirm: '' });
    } catch (err) {
      setPwMsg({ type: 'error', text: (err as Error).message });
    }
    setPwBusy(false);
  };

  const exportData = async () => {
    setExportBusy(true);
    try {
      const res = await fetch('/api/v1/users/me/export', { cache: 'no-store' });
      if (!res.ok) throw new Error('Export failed.');
      const text = await res.text();
      downloadBlob(`utilityx-data-export-${new Date().toISOString().slice(0, 10)}.json`, new Blob([text], { type: 'application/json' }));
    } catch {
      setProfileMsg({ type: 'error', text: 'Could not export your data. Try again.' });
    }
    setExportBusy(false);
  };

  const deleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDelMsg('');
    if (!delAgree) { setDelMsg('Tick the confirmation box first.'); return; }
    if (!delPw) { setDelMsg('Enter your password to confirm.'); return; }
    if (!confirm('Delete your account and all of your data permanently? This cannot be undone.')) return;
    setDelBusy(true);
    try {
      const res = await fetch('/api/v1/users/me', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: delPw }) });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || 'Could not delete the account.');
      router.push('/');
      router.refresh();
    } catch (err) {
      setDelMsg((err as Error).message);
      setDelBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ink"><Icon name="Settings" size={22} className="text-brand" /> Settings</h1>
        <p className="mt-1 text-sm text-muted">Manage your profile, password and data.</p>
      </div>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Profile</h2>
        <form onSubmit={saveProfile} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="set-name">Full name</label>
            <input id="set-name" className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required />
          </div>
          <div>
            <label className="label" htmlFor="set-email">Email address</label>
            <input id="set-email" className="input" value={user.email} readOnly disabled />
            <p className="mt-1 text-xs text-muted">Email cannot be changed. Contact support if you need help.</p>
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-primary" disabled={profileBusy || name.trim() === user.name}>{profileBusy ? <Spinner /> : <Icon name="Check" size={15} />} Save profile</button>
            <span className="text-xs text-muted">Member since {when(user.createdAt)}{user.role === 'admin' ? ' · Administrator' : ''}</span>
          </div>
        </form>
        {profileMsg && <div className="mt-3"><Alert type={profileMsg.type === 'success' ? 'success' : 'error'}>{profileMsg.text}</Alert></div>}
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Connected sign-in methods</h2>
        <p className="mt-1 text-sm text-muted">Ways you can sign in to {user.email}.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-brand shadow-sm"><Icon name="KeyRound" size={16} /></span>
              <div>
                <p className="text-sm font-bold text-ink">Email &amp; password</p>
                <p className="text-xs text-muted">{hasPw ? 'Password sign-in is enabled.' : 'No password set yet (Google-only account).'}</p>
              </div>
            </div>
            <span className={`chip ${hasPw ? 'badge-success' : 'badge-beta'}`}>{hasPw ? 'Active' : 'Not set'}</span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-brand shadow-sm"><Icon name="Globe" size={16} /></span>
              <div>
                <p className="text-sm font-bold text-ink">Google account</p>
                <p className="text-xs text-muted">{signInMethods.google ? 'Connected via Google OAuth.' : 'Sign in with Google using the same email.'}</p>
              </div>
            </div>
            {signInMethods.google ? (
              <span className="chip badge-success">Connected</span>
            ) : (
              <a href="/api/v1/auth/google?next=/dashboard/settings" className="btn btn-secondary btn-sm">Connect</a>
            )}
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">{hasPw ? 'Change password' : 'Set a password'}</h2>
        <form onSubmit={changePassword} className={`mt-4 grid gap-4 ${hasPw ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {hasPw && (
            <div><label className="label" htmlFor="pw-cur">Current password</label><input id="pw-cur" type="password" className="input" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required /></div>
          )}
          <div><label className="label" htmlFor="pw-new">New password</label><input id="pw-new" type="password" className="input" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" required /></div>
          <div><label className="label" htmlFor="pw-conf">Confirm new password</label><input id="pw-conf" type="password" className="input" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" required /></div>
          <div className="sm:col-span-full flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-primary" disabled={pwBusy}>{pwBusy ? <Spinner /> : <Icon name="KeyRound" size={15} />} {hasPw ? 'Update password' : 'Set password'}</button>
            <span className="text-xs text-muted">Use at least 8 characters with letters and numbers.</span>
          </div>
        </form>
        {pwMsg && <div className="mt-3"><Alert type={pwMsg.type === 'success' ? 'success' : 'error'}>{pwMsg.text}</Alert></div>}
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Your data & privacy</h2>
        <p className="mt-1 text-sm text-slate-600">Download a JSON file with your profile, favorites, history, saved results, files list and tickets. You can also delete your account below.</p>
        <button type="button" className="btn btn-secondary mt-3" onClick={exportData} disabled={exportBusy}>{exportBusy ? <Spinner /> : <Icon name="Download" size={15} />} {exportBusy ? 'Preparing export…' : 'Export my data (JSON)'}</button>
      </section>

      <section className="card border-rose-200 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-rose-700"><Icon name="Shield" size={18} /> Danger zone: delete account</h2>
        <p className="mt-1 text-sm text-slate-600">This permanently deletes your account, favorites, history, saved results, files and tickets. It cannot be undone.</p>
        <form onSubmit={deleteAccount} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="del-pw">Confirm your password</label>
            <input id="del-pw" type="password" className="input" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoComplete="current-password" placeholder="Your current password" />
          </div>
          <label className="flex cursor-pointer items-start gap-2 self-end text-sm text-slate-700 sm:pb-2.5">
            <input type="checkbox" className="mt-1" checked={delAgree} onChange={(e) => setDelAgree(e.target.checked)} />
            <span>I understand that all my UTILITYX data will be erased permanently.</span>
          </label>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <button type="submit" className="btn btn-danger" disabled={delBusy || !delAgree || !delPw}>{delBusy ? <Spinner /> : <Icon name="Trash2" size={15} />} {delBusy ? 'Deleting…' : 'Delete my account permanently'}</button>
            {delMsg && <span className="text-sm font-semibold text-rose-700">{delMsg}</span>}
          </div>
        </form>
      </section>
    </div>
  );
}

/* ============================ Support ============================ */

interface Ticket { id: string; subject: string; message: string; status: string; priority: string; createdAt: string; updatedAt: string }
const TICKET_STATUS: Record<string, string> = { open: 'badge-beta', answered: 'badge-success', closed: '' };

export function SupportClient() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState('normal');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/tickets', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.success) setTickets(json.data.tickets || []);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (subject.trim().length < 3) { setNotice({ type: 'error', text: 'Enter a subject (at least 3 characters).' }); return; }
    if (message.trim().length < 10) { setNotice({ type: 'error', text: 'Describe the issue in at least 10 characters.' }); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/v1/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject: subject.trim(), message: message.trim(), priority }) });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || 'Could not create the ticket.');
      setSubject('');
      setMessage('');
      setPriority('normal');
      setNotice({ type: 'success', text: 'Ticket sent. Our team will reply in your notifications and on this page.' });
      void load();
    } catch (err) {
      setNotice({ type: 'error', text: (err as Error).message });
    }
    setBusy(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ink"><Icon name="MessageSquareText" size={22} className="text-brand" /> Support</h1>
        <p className="mt-1 text-sm text-muted">Report a bug, ask a question or request help with your account.</p>
      </div>

      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-ink">Open a new ticket</h2>
        <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
            <div><label className="label" htmlFor="tk-subj">Subject</label><input id="tk-subj" className="input" placeholder="Short summary of the issue" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={160} /></div>
            <div>
              <label className="label" htmlFor="tk-prio">Priority</label>
              <select id="tk-prio" className="input" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="tk-msg">Description</label>
            <textarea id="tk-msg" className="input" rows={5} maxLength={5000} placeholder="What happened? Which tool were you using? Include any error message you saw." value={message} onChange={(e) => setMessage(e.target.value)} />
            <p className="mt-1 text-right text-xs text-muted">{message.length} / 5000</p>
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <Icon name="Send" size={15} />} {busy ? 'Sending…' : 'Submit ticket'}</button>
          {notice && <Alert type={notice.type}>{notice.text}</Alert>}
        </form>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink">Your tickets</h2>
          <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => void load()}>Refresh</button>
        </div>
        {loading ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted"><Spinner /> Loading tickets…</p>
        ) : tickets.length === 0 ? (
          <p className="mt-2 text-sm text-muted">You have not opened any tickets yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {tickets.map((t) => (
              <li key={t.id} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-ink">{t.subject}</p>
                  <div className="flex items-center gap-1.5">
                    <span className="chip capitalize">{t.priority}</span>
                    <span className={`chip capitalize ${TICKET_STATUS[t.status] || ''}`}>{t.status}</span>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{t.message}</p>
                <p className="mt-2 text-[11px] text-muted">Opened {when(t.createdAt)} · updated {when(t.updatedAt)} · ticket {t.id}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ============================ Notifications ============================ */

interface Notif { id: string; title: string; body: string; type: string; read: boolean; createdAt: string }

export function NotificationsClient() {
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/notifications', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.success) { setItems(json.data.notifications || []); setUnread(json.data.unread || 0); }
    } catch { /* ignore */ }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const mark = async (id?: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/v1/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(id ? { id } : { all: true }) });
      if (res.ok) {
        setItems((list) => list.map((n) => (id ? (n.id === id ? { ...n, read: true } : n) : { ...n, read: true })));
        setUnread(id ? (items.find((n) => n.id === id && !n.read) ? Math.max(0, unread - 1) : unread) : 0);
      }
    } catch { /* ignore */ }
    setBusy(false);
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ink"><Icon name="Bell" size={22} className="text-brand" /> Notifications</h1>
          <p className="mt-1 text-sm text-muted">{unread} unread of {items.length} message{items.length === 1 ? '' : 's'}. Account alerts and support replies appear here.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void mark()} disabled={busy || unread === 0}><Icon name="Check" size={14} /> Mark all as read</button>
      </div>
      {loading ? (
        <div className="card flex items-center justify-center gap-2 p-10 text-sm text-muted"><Spinner /> Loading notifications…</div>
      ) : items.length === 0 ? (
        <div className="card p-10 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Icon name="Bell" size={26} /></span>
          <h2 className="mt-3 text-lg font-bold text-ink">No notifications</h2>
          <p className="mt-1 text-sm text-muted">We will notify you here when something important happens on your account.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((n) => (
            <li key={n.id} className={`card flex items-start justify-between gap-3 p-4 ${n.read ? '' : 'border-blue-200 bg-brand-50/40'}`}>
              <div className="flex min-w-0 items-start gap-3">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${n.read ? 'bg-slate-100 text-slate-500' : 'bg-brand text-white'}`}><Icon name={n.type === 'success' ? 'CircleCheck' : n.type === 'warning' ? 'Info' : 'Bell'} size={16} /></span>
                <div className="min-w-0">
                  <p className={`text-sm ${n.read ? 'font-semibold text-slate-700' : 'font-bold text-ink'}`}>{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{n.body}</p>}
                  <p className="mt-1 text-[11px] text-muted">{when(n.createdAt)}</p>
                </div>
              </div>
              {!n.read && <button type="button" className="btn btn-secondary btn-sm shrink-0" onClick={() => void mark(n.id)} disabled={busy}>Mark read</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
