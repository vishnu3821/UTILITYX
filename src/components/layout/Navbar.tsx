'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import CommandSearch, { type SearchTool } from '@/components/layout/CommandSearch';
import ThemeToggle from '@/components/layout/ThemeToggle';
import NotificationBell from '@/components/layout/NotificationBell';
import { CATEGORIES } from '@/lib/categories';
import type { AuthUser } from '@/lib/server/auth';

export default function Navbar({ user, tools }: { user: AuthUser | null; tools: SearchTool[] }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    setCatOpen(false);
    setMobileOpen(false);
    setUserMenu(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setCatOpen(false);
        setUserMenu(false);
        setMobileOpen(false);
      } else if (document.activeElement === document.body && !typing) {
        // Keyboard shortcuts: g t → tools, g d → dashboard
        if (e.key === 'g') {
          const handler = (e2: KeyboardEvent) => {
            window.removeEventListener('keydown', handler);
            if (e2.key === 't') router.push('/tools');
            if (e2.key === 'd') router.push('/dashboard');
          };
          window.addEventListener('keydown', handler, { once: true });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    const onOpenSearch = () => setSearchOpen(true);
    window.addEventListener('utilityx:open-search', onOpenSearch);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('utilityx:open-search', onOpenSearch);
    };
  }, [router]);

  const signOut = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  };

  const initials = user?.name
    ? user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
    : '';

  return (
    <>
      <header className={`sticky top-0 z-50 border-b transition-all duration-300 ${scrolled ? 'bg-white/85 shadow-[0_8px_30px_-18px_rgba(37,99,235,0.45)] backdrop-blur-xl border-blue-100/70' : 'bg-white/60 backdrop-blur-md border-transparent'}`}>
        <div className="container-ux flex h-16 items-center justify-between gap-3">
          <Link href="/" className="group flex items-center gap-2.5" aria-label="UTILITYX home">
            <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-dark text-white shadow-[0_8px_18px_-6px_rgba(37,99,235,0.7)] transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-105">
              <Icon name="Layers" size={19} strokeWidth={2.4} />
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-sky-300 ring-2 ring-white" />
            </span>
            <span className="text-[1.15rem] font-extrabold tracking-tight text-ink">
              UTILITY<span className="text-brand">X</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            <Link href="/tools" className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${pathname.startsWith('/tools') ? 'text-brand bg-brand-50' : 'text-slate-600 hover:text-brand hover:bg-brand-50/60'}`}>
              All Tools
            </Link>
            <div className="relative">
              <button
                type="button"
                onClick={() => setCatOpen((v) => !v)}
                aria-expanded={catOpen}
                aria-haspopup="true"
                className={`flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${catOpen ? 'text-brand bg-brand-50' : 'text-slate-600 hover:text-brand hover:bg-brand-50/60'}`}
              >
                Categories
                <Icon name="ChevronDown" size={15} className={`transition-transform ${catOpen ? 'rotate-180' : ''}`} />
              </button>
              <AnimatePresence>
                {catOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.18 }}
                    className="absolute left-1/2 top-full z-50 mt-3 w-[640px] -translate-x-1/2 rounded-2xl border border-blue-100 bg-white p-3 shadow-[0_30px_60px_-20px_rgba(23,37,84,0.35)]"
                  >
                    <div className="grid grid-cols-3 gap-1.5">
                      {CATEGORIES.map((c) => (
                        <Link
                          key={c.id}
                          href={`/tools?category=${c.id}`}
                          className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-brand-50"
                        >
                          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${c.gradient} text-white`}>
                            <Icon name={c.icon} size={15} />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-semibold text-ink">{c.name}</span>
                            <span className="block text-[11px] text-muted">{tools.filter((t) => t.category === c.id).length} tools</span>
                          </span>
                        </Link>
                      ))}
                    </div>
                    <Link href="/categories" className="mt-2 flex items-center justify-center gap-1 rounded-xl bg-brand-50 py-2 text-[13px] font-semibold text-brand hover:bg-brand-100">
                      Browse all categories <Icon name="ArrowRight" size={14} />
                    </Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <Link href="/tools?category=ai" className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${pathname.includes('category=ai') ? 'text-brand bg-brand-50' : 'text-slate-600 hover:text-brand hover:bg-brand-50/60'}`}>
              AI Tools
            </Link>
            {user && (
              <Link href="/dashboard" className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${pathname.startsWith('/dashboard') ? 'text-brand bg-brand-50' : 'text-slate-600 hover:text-brand hover:bg-brand-50/60'}`}>
                Dashboard
              </Link>
            )}
            {user?.role === 'admin' && (
              <Link href="/admin" className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${pathname.startsWith('/admin') ? 'text-brand bg-brand-50' : 'text-slate-600 hover:text-brand hover:bg-brand-50/60'}`}>
                Admin
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="group hidden items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-sm text-muted transition-all hover:border-blue-300 hover:shadow-[0_6px_16px_-10px_rgba(37,99,235,0.6)] md:flex"
              aria-label="Search tools"
            >
              <Icon name="Search" size={15} className="text-slate-400 group-hover:text-brand" />
              <span className="w-28 text-left lg:w-36">Search tools…</span>
              <kbd className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 lg:inline">⌘K</kbd>
            </button>
            <button type="button" onClick={() => setSearchOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-brand-50 hover:text-brand md:hidden" aria-label="Search tools">
              <Icon name="Search" size={19} />
            </button>
            <ThemeToggle />
            {user && <NotificationBell />}

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenu((v) => !v)}
                  aria-expanded={userMenu}
                  aria-haspopup="true"
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1 pl-1 pr-2 transition-colors hover:border-blue-300"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-brand to-brand-dark text-xs font-bold text-white">{initials || 'U'}</span>
                  <span className="hidden max-w-[90px] truncate text-sm font-semibold text-ink sm:block">{user.name.split(' ')[0]}</span>
                  <Icon name="ChevronDown" size={14} className="text-slate-400" />
                </button>
                <AnimatePresence>
                  {userMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-blue-100 bg-white p-1.5 shadow-[0_24px_48px_-18px_rgba(23,37,84,0.35)]"
                    >
                      <div className="border-b border-slate-100 px-3 py-2.5">
                        <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                        <p className="truncate text-xs text-muted">{user.email}</p>
                      </div>
                      <Link href="/dashboard" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand">
                        <Icon name="LayoutDashboard" size={16} /> Dashboard
                      </Link>
                      <Link href="/dashboard/saved" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand">
                        <Icon name="Star" size={16} /> Favorites & saved
                      </Link>
                      <Link href="/dashboard/settings" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand">
                        <Icon name="Settings" size={16} /> Account settings
                      </Link>
                      {user.role === 'admin' && (
                        <Link href="/admin" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand">
                          <Icon name="Shield" size={16} /> Admin portal
                        </Link>
                      )}
                      <button type="button" onClick={signOut} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-rose-600 hover:bg-rose-50">
                        <Icon name="LogOut" size={16} /> Sign out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
                <Link href="/signup" className="btn btn-primary btn-sm">Sign up free</Link>
              </div>
            )}

            <button type="button" onClick={() => setMobileOpen((v) => !v)} className="grid h-10 w-10 place-items-center rounded-xl text-slate-700 hover:bg-brand-50 lg:hidden" aria-label="Toggle menu" aria-expanded={mobileOpen}>
              <Icon name={mobileOpen ? 'X' : 'Menu'} size={21} />
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden border-t border-blue-100 bg-white/95 backdrop-blur-xl lg:hidden"
            >
              <div className="container-ux max-h-[75vh] space-y-4 overflow-y-auto py-4">
                <div className="grid grid-cols-2 gap-2">
                  <Link href="/tools" className="btn btn-secondary btn-sm justify-start"><Icon name="LayoutDashboard" size={15} /> All Tools</Link>
                  <Link href="/categories" className="btn btn-secondary btn-sm justify-start"><Icon name="Layers" size={15} /> Categories</Link>
                  <Link href="/tools?category=ai" className="btn btn-secondary btn-sm justify-start"><Icon name="Sparkles" size={15} /> AI Tools</Link>
                  {user ? (
                    <Link href="/dashboard" className="btn btn-secondary btn-sm justify-start"><Icon name="LayoutDashboard" size={15} /> Dashboard</Link>
                  ) : (
                    <Link href="/signup" className="btn btn-primary btn-sm justify-start"><Icon name="Sparkles" size={15} /> Sign up free</Link>
                  )}
                </div>
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Categories</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CATEGORIES.map((c) => (
                      <Link key={c.id} href={`/tools?category=${c.id}`} className="flex items-center gap-2 rounded-xl px-2 py-2 text-[13px] font-medium text-slate-700 hover:bg-brand-50">
                        <span className={`grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br ${c.gradient} text-white`}><Icon name={c.icon} size={13} /></span>
                        {c.name}
                      </Link>
                    ))}
                  </div>
                </div>
                {!user && (
                  <div className="flex gap-2">
                    <Link href="/login" className="btn btn-secondary flex-1">Log in</Link>
                    <Link href="/signup" className="btn btn-primary flex-1">Sign up free</Link>
                  </div>
                )}
                {user && (
                  <div className="flex gap-2">
                    <Link href="/dashboard/settings" className="btn btn-secondary flex-1"><Icon name="Settings" size={15} /> Settings</Link>
                    <button type="button" onClick={signOut} className="btn btn-danger flex-1"><Icon name="LogOut" size={15} /> Sign out</button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <CommandSearch open={searchOpen} onClose={() => setSearchOpen(false)} tools={tools} />
    </>
  );
}
