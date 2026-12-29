'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { AuthUser } from '@/lib/server/auth';
import { Spinner } from '@/components/tools/ui';

const NAV = [
  { href: '/dashboard', label: 'Overview', icon: 'LayoutDashboard' },
  { href: '/dashboard/favorites', label: 'Favorites', icon: 'Heart' },
  { href: '/dashboard/history', label: 'History', icon: 'History' },
  { href: '/dashboard/saved', label: 'Saved results', icon: 'Star' },
  { href: '/dashboard/notifications', label: 'Notifications', icon: 'Bell' },
  { href: '/dashboard/support', label: 'Support', icon: 'MessageSquareText' },
  { href: '/dashboard/settings', label: 'Settings', icon: 'Settings' },
];

export default function DashboardShell({ user, children }: { user: AuthUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || 'U';

  const logout = async () => {
    setBusy(true);
    try {
      await fetch('/api/v1/auth/logout', { method: 'POST' });
    } catch { /* ignore */ }
    router.push('/');
    router.refresh();
  };

  const nav = (
    <nav className="space-y-1" aria-label="Dashboard">
      {NAV.map((n) => {
        const active = n.href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${active ? 'bg-brand text-white shadow-[0_10px_20px_-12px_rgba(37,99,235,0.9)]' : 'text-slate-600 hover:bg-brand-50 hover:text-brand'}`}>
            <Icon name={n.icon} size={17} /> {n.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        <aside className="hidden lg:block">
          <div className="card sticky top-24 p-4">
            <div className="mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-brand-50 to-white p-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark text-sm font-extrabold text-white">{initials}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{user.name}</p>
                <p className="truncate text-[11px] text-muted">{user.email}</p>
              </div>
            </div>
            {nav}
            <div className="mt-4 space-y-1 border-t border-slate-100 pt-3">
              <Link href="/tools" className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-brand-50 hover:text-brand"><Icon name="Wrench" size={17} /> All tools</Link>
              {user.role === 'admin' && <Link href="/admin" className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-brand-50 hover:text-brand"><Icon name="Shield" size={17} /> Admin portal</Link>}
              <button type="button" onClick={logout} disabled={busy} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50">
                {busy ? <Spinner /> : <Icon name="LogOut" size={17} />} Sign out
              </button>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="mb-5 flex items-center justify-between gap-3 lg:hidden">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}><Icon name={open ? 'X' : 'Menu'} size={16} /> Menu</button>
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-dark text-[11px] font-extrabold text-white">{initials}</span>
              <span className="max-w-[140px] truncate text-sm font-semibold text-ink">{user.name}</span>
            </div>
          </div>
          {open && (
            <div className="card mb-5 p-4 lg:hidden">
              {nav}
              <div className="mt-3 space-y-1 border-t border-slate-100 pt-3">
                <Link href="/tools" className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600"><Icon name="Wrench" size={17} /> All tools</Link>
                {user.role === 'admin' && <Link href="/admin" className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-600"><Icon name="Shield" size={17} /> Admin portal</Link>}
                <button type="button" onClick={logout} disabled={busy} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-rose-600"><Icon name="LogOut" size={17} /> Sign out</button>
              </div>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
