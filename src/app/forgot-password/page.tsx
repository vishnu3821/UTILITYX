import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell, ForgotPasswordForm } from '@/components/auth/AuthForms';

export const metadata: Metadata = { title: 'Forgot password — UTILITYX', robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we will send you a secure link to set a new password. The link expires in 60 minutes."
      footer={<>Remembered it? <Link href="/login" className="font-semibold text-brand hover:underline">Back to sign in</Link></>}
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
