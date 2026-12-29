import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import DashboardShell from '@/components/dashboard/DashboardShell';
import { getCurrentUser } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Dashboard — UTILITYX', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) redirect('/login?next=/dashboard');
  return <DashboardShell user={user}>{children}</DashboardShell>;
}
