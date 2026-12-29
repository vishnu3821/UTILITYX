import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { AuthShell, ResetPasswordForm } from '@/components/auth/AuthForms';

export const metadata: Metadata = { title: 'Reset password — UTILITYX', robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose a strong password you do not use anywhere else."
      footer={<>Need a new link? <Link href="/forgot-password" className="font-semibold text-brand hover:underline">Request another reset email</Link></>}
    >
      <Suspense fallback={<div className="h-56 animate-pulse rounded-2xl bg-slate-100" />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
