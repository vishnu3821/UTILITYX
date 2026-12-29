import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthShell, LoginForm, LoginFooter } from '@/components/auth/AuthForms';
import { getCurrentUser } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Sign in — UTILITYX', description: 'Sign in to your free UTILITYX account to use all 157 tools.' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(user.role === 'admin' ? '/admin' : '/dashboard');
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to unlock every tool. Free, fast and private."
      footer={<Suspense fallback={null}><LoginFooter /></Suspense>}
    >
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-100" />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
