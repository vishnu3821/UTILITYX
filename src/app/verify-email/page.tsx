import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthShell, VerifyEmailClient } from '@/components/auth/AuthForms';

export const metadata: Metadata = { title: 'Verify your email — UTILITYX', robots: { index: false } };

export default function VerifyEmailPage() {
  return (
    <AuthShell title="Email verification" subtitle="Confirm your email address to unlock all tools.">
      <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-slate-100" />}>
        <VerifyEmailClient />
      </Suspense>
    </AuthShell>
  );
}
