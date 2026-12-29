import { redirect } from 'next/navigation';
import { AdminUsers } from '@/components/admin/AdminClients';
import { getCurrentUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  const me = await getCurrentUser().catch(() => null);
  if (!me) redirect('/login?next=/admin');
  return <AdminUsers meId={me.id} />;
}
