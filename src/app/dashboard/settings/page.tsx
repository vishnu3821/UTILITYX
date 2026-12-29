import { redirect } from 'next/navigation';
import { SettingsClient } from '@/components/dashboard/DashboardClients';
import { getCurrentUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) redirect('/login?next=/dashboard');
  return <SettingsClient user={user} />;
}
