import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthShell, SignupForm, SignupFooter } from '@/components/auth/AuthForms';
import { getCurrentUser } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Create a free account — UTILITYX', description: 'Create a free UTILITYX account and use all 157 online tools at zero cost.' };
export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(user.role === 'admin' ? '/admin' : '/dashboard');
  return (
    <AuthShell
      title="Create your free account"
      subtitle="One account, every tool, zero cost. No card, no trial, no watermarks."
      footer={<Suspense fallback={null}><SignupFooter /></Suspense>}
    >
      <Suspense fallback={<div className="h-80 animate-pulse rounded-2xl bg-slate-100" />}>
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}
