import { redirect } from 'next/navigation';
import { SettingsClient } from '@/components/dashboard/DashboardClients';
import { getCurrentUser } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) redirect('/login?next=/dashboard');

  let googleConnected = false;
  let hasPassword = true;
  try {
    const db = await getDb();
    const googleRow = await db
      .prepare("SELECT 1 AS ok FROM audit_logs WHERE actor_id = ? AND action IN ('auth.google_login', 'auth.google_signup') LIMIT 1")
      .get(user.id);
    googleConnected = !!googleRow;
    const googleSignup = await db
      .prepare("SELECT 1 AS ok FROM audit_logs WHERE actor_id = ? AND action = 'auth.google_signup' LIMIT 1")
      .get(user.id);
    const pwSet = await db
      .prepare("SELECT 1 AS ok FROM audit_logs WHERE actor_id = ? AND action IN ('user.change_password', 'auth.password_reset') LIMIT 1")
      .get(user.id);
    if (googleSignup && !pwSet) hasPassword = false;
  } catch {
    // fallback defaults
  }

  return <SettingsClient user={user} signInMethods={{ google: googleConnected, password: hasPassword }} />;
}
