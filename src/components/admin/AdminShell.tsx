'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { AuthUser } from '@/lib/server/auth';
import { Spinner } from '@/components/tools/ui';

const NAV = [
  { href: '/admin', label: 'Overview', icon: 'LayoutDashboard' },
  { href: '/admin/users', label: 'Users', icon: 'Users' },
  { href: '/admin/tools', label: 'Tools', icon: 'Wrench' },
  { href: '/admin/categories', label: 'Categories', icon: 'Layers' },
  { href: '/admin/jobs', label: 'Processing jobs', icon: 'DatabaseZap' },
  { href: '/admin/feedback', label: 'Feedback', icon: 'MessageSquareText' },
  { href: '/admin/tickets', label: 'Support tickets', icon: 'LifeBuoy' },
  { href: '/admin/files', label: 'Files', icon: 'FolderOpen' },
  { href: '/admin/audit', label: 'Audit logs', icon: 'FileSearch' },
  { href: '/admin/settings', label: 'System settings', icon: 'Settings' },
];

export default function AdminShell({ user, children }: { user: AuthUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'A';

  const logout = async () => {
    setBusy(true);
    try { await fetch('/api/v1/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    router.push('/');
    router.refresh();
  };

  const nav = (
    <nav className="space-y-1" aria-label="Admin">
      {NAV.map((n) => {
        const active = n.href === '/admin' ? pathname === '/admin' : pathname.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${active ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
            <Icon name={n.icon} size={17} /> {n.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F7FAFF]">
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-6 overflow-hidden rounded-3xl bg-gradient-to-b from-[#0f1d4a] to-[#172554] p-4 text-white shadow-[0_24px_60px_-30px_rgba(23,37,84,0.8)]">
              <Link href="/admin" className="flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-sky-400 text-white"><Icon name="Shield" size={18} /></span>
                <span>
                  <span className="block text-sm font-extrabold tracking-tight">UTILITYX Admin</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-widest text-blue-300">Control portal</span>
                </span>
              </Link>
              <div className="mt-4">{nav}</div>
              <div className="mt-4 space-y-1 border-t border-white/10 pt-3">
                <Link href="/dashboard" className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/10 hover:text-white"><Icon name="LayoutDashboard" size={17} /> My dashboard</Link>
                <Link href="/" className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-300 hover:bg-white/10 hover:text-white"><Icon name="Home" size={17} /> View site</Link>
                <button type="button" onClick={logout} disabled={busy} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200">{busy ? <Spinner /> : <Icon name="LogOut" size={17} />} Sign out</button>
              </div>
              <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-white/5 p-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15 text-xs font-extrabold">{initials}</span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{user.name}</p>
                  <p className="truncate text-[10px] text-blue-200">{user.email}</p>
                </div>
              </div>
            </div>
          </aside>

          <div className="min-w-0">
            <div className="mb-5 flex items-center justify-between gap-3 lg:hidden">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}><Icon name={open ? 'X' : 'Menu'} size={16} /> Admin menu</button>
              <span className="flex items-center gap-2 text-sm font-extrabold text-ink"><Icon name="Shield" size={16} className="text-brand" /> UTILITYX Admin</span>
            </div>
            {open && (
              <div className="mb-5 rounded-3xl bg-gradient-to-b from-[#0f1d4a] to-[#172554] p-3 lg:hidden">
                {nav}
                <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                  <Link href="/dashboard" className="btn btn-sm border-white/20 bg-white/10 text-white">My dashboard</Link>
                  <Link href="/" className="btn btn-sm border-white/20 bg-white/10 text-white">View site</Link>
                  <button type="button" onClick={logout} className="btn btn-sm border-rose-400/30 bg-rose-500/20 text-rose-100">Sign out</button>
                </div>
              </div>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
