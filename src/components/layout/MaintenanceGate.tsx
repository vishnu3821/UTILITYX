'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';

const ALLOWED_PATHS = ['/login', '/forgot-password', '/reset-password'];

export default function MaintenanceGate({
  enabled,
  isAdmin,
  siteName,
  children,
}: {
  enabled: boolean;
  isAdmin: boolean;
  siteName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  if (!enabled) return <>{children}</>;

  if (isAdmin) {
    return (
      <>
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-900">
          Maintenance mode is active — regular users see the maintenance notice.{' '}
          <Link href="/admin/settings" className="underline hover:text-amber-700">Manage in System settings</Link>
        </div>
        {children}
      </>
    );
  }

  if (ALLOWED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-4 py-16">
      <div className="card w-full p-8 text-center sm:p-10">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700">
          <Icon name="Wrench" size={26} />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-ink">{siteName} is in maintenance</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          We are performing scheduled maintenance right now. Tools and accounts will be back online shortly.
        </p>
        <div className="mt-6 flex justify-center">
          <Link href="/login" className="btn btn-secondary btn-sm">
            <Icon name="Shield" size={14} /> Administrator sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
