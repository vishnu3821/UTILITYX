'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import type { AuthUser } from '@/lib/server/auth';

export default function MobileBottomNav({ user }: { user: AuthUser | null }) {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const isTools = pathname.startsWith('/tools') || pathname.startsWith('/categories');
  const isDash = pathname.startsWith('/dashboard') || pathname.startsWith('/admin') || pathname === '/login';

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-lg md:hidden"
    >
      <div className="grid h-15 grid-cols-4 items-center">
        <Link
          href="/"
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${isHome ? 'text-brand' : 'text-slate-500 hover:text-brand'}`}
        >
          <Icon name="Home" size={19} />
          <span>Home</span>
        </Link>
        <Link
          href="/tools"
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${isTools ? 'text-brand' : 'text-slate-500 hover:text-brand'}`}
        >
          <Icon name="LayoutGrid" size={19} />
          <span>All Tools</span>
        </Link>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('utilityx:open-search'))}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-500 transition-colors hover:text-brand"
        >
          <Icon name="Search" size={19} />
          <span>Search</span>
        </button>
        <Link
          href={user ? '/dashboard' : '/login'}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${isDash ? 'text-brand' : 'text-slate-500 hover:text-brand'}`}
        >
          <Icon name={user ? 'LayoutDashboard' : 'LogIn'} size={19} />
          <span>{user ? 'Dashboard' : 'Sign in'}</span>
        </Link>
      </div>
    </nav>
  );
}
