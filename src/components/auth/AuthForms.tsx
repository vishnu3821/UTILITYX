'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, Spinner } from '@/components/tools/ui';

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '';
  return raw;
}

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
      <div className="pointer-events-none absolute -top-10 left-1/2 -z-10 h-72 w-[42rem] max-w-full -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />
      <div className="card grid overflow-hidden lg:grid-cols-[1.05fr_1fr]">
        <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand via-brand-dark to-[#1e3a8a] p-10 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(255,255,255,0.22),transparent_40%),radial-gradient(circle_at_85%_80%,rgba(125,211,252,0.28),transparent_45%)]" />
          <div className="relative">
            <Link href="/" className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 backdrop-blur"><Icon name="Sparkles" size={18} /></span>
              UTILITYX
            </Link>
            <h2 className="mt-10 text-3xl font-extrabold leading-tight tracking-tight">One Platform.<br />Every Tool.<br /><span className="text-sky-200">Zero Cost.</span></h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-blue-100">Join thousands of people who merge PDFs, edit images, convert files, write better text and calculate everything in one free place.</p>
          </div>
          <ul className="relative mt-10 space-y-3 text-sm">
            {[
              ['Gift', '157 real tools, free forever for registered users'],
              ['ShieldCheck', 'Private by design: browser-first processing and auto-deleted files'],
              ['Zap', 'No watermarks, no trials, no hidden limits on features'],
            ].map(([icon, text]) => (
              <li key={text} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/15"><Icon name={icon} size={14} /></span>
                <span className="text-blue-50">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="p-6 sm:p-9">
          <div className="mb-6 flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-2 text-sm font-bold text-ink">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-dark text-white lg:hidden"><Icon name="Sparkles" size={15} /></span>
              <span className="lg:hidden">UTILITYX</span>
            </Link>
            <Link href="/tools" className="text-xs font-semibold text-slate-500 hover:text-brand">Browse tools <Icon name="ArrowRight" size={12} className="inline" /></Link>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 border-t border-slate-100 pt-5 text-sm text-slate-600">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

function PasswordInput({ id, value, onChange, placeholder = '••••••••', autoComplete = 'current-password', label = 'Password' }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string; label?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} type={show ? 'text' : 'password'} className="input pr-12" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label={show ? 'Hide password' : 'Show password'}>
          <Icon name={show ? 'EyeOff' : 'Eye'} size={16} />
        </button>
      </div>
    </div>
  );
}

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; json: { success?: boolean; data?: Record<string, unknown>; error?: string } | null }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let json = null;
    try { json = await res.json(); } catch { json = null; }
    return { ok: res.ok && !!json?.success, status: res.status, json };
  } catch {
    return { ok: false, status: 0, json: { success: false, error: 'Network error. Check your connection and try again.' } };
  }
}

function GoogleButton({ next, label }: { next: string; label: string }) {
  const href = next ? `/api/v1/auth/google?next=${encodeURIComponent(next)}` : '/api/v1/auth/google';
  return (
    <a
      href={href}
      className="btn btn-secondary w-full !py-2.5 flex items-center justify-center gap-2.5 font-semibold"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.09A12 12 0 0 0 12 24Z" />
        <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.09Z" />
        <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.09c.95-2.84 3.6-4.96 6.72-4.96Z" />
      </svg>
      <span>{label}</span>
    </a>
  );
}

/* ============================ Login ============================ */

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const oauthError = params.get('error') || '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(oauthError);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const r = await postJson('/api/v1/auth/login', { email: email.trim(), password });
    if (!r.ok) {
      setError(r.json?.error || `Login failed (HTTP ${r.status}).`);
      setBusy(false);
      return;
    }
    const user = (r.json?.data?.user || {}) as { role?: string };
    router.push(next || (user.role === 'admin' ? '/admin' : '/dashboard'));
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Alert type="error">{error}</Alert>}
      <div>
        <label className="label" htmlFor="login-email">Email address</label>
        <input id="login-email" type="email" className="input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      </div>
      <PasswordInput id="login-password" value={password} onChange={setPassword} autoComplete="current-password" />
      <div className="flex items-center justify-between gap-2 text-sm">
        <label className="flex cursor-pointer items-center gap-2 text-slate-600"><input type="checkbox" defaultChecked /> Remember me on this device</label>
        <Link href="/forgot-password" className="font-semibold text-brand hover:underline">Forgot password?</Link>
      </div>
      <button type="submit" className="btn btn-primary w-full !py-3" disabled={busy}>{busy ? <Spinner /> : <Icon name="LogOut" size={16} className="rotate-180" />} {busy ? 'Signing in…' : 'Sign in'}</button>
      <div className="relative flex items-center py-1">
        <span className="flex-1 border-t border-slate-200" />
        <span className="px-3 text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
        <span className="flex-1 border-t border-slate-200" />
      </div>
      <GoogleButton next={next} label="Continue with Google" />
    </form>
  );
}

export function LoginFooter() {
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  return (
    <>
      New to UTILITYX? <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'} className="font-semibold text-brand hover:underline">Create a free account</Link> — every tool is free.
    </>
  );
}

/* ============================ Signup ============================ */

export function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const checks = [
    { ok: password.length >= 8, label: 'At least 8 characters' },
    { ok: /[A-Za-z]/.test(password) && /\d/.test(password), label: 'Letters and numbers' },
    { ok: /[^A-Za-z0-9]/.test(password) || password.length >= 12, label: 'Bonus: a symbol or 12+ characters' },
  ];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    if (!agree) {
      setError('Please accept the terms to create your account.');
      return;
    }
    setBusy(true);
    const r = await postJson('/api/v1/auth/signup', { name: name.trim(), email: email.trim(), password });
    setBusy(false);
    if (!r.ok) {
      setError(r.json?.error || `Signup failed (HTTP ${r.status}).`);
      return;
    }
    router.push(next || '/dashboard');
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Alert type="error">{error}</Alert>}
      <div>
        <label className="label" htmlFor="su-name">Full name</label>
        <input id="su-name" type="text" className="input" placeholder="Alex Morgan" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} />
      </div>
      <div>
        <label className="label" htmlFor="su-email">Email address</label>
        <input id="su-email" type="email" className="input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <PasswordInput id="su-password" label="Password" value={password} onChange={setPassword} autoComplete="new-password" />
        <PasswordInput id="su-confirm" label="Confirm password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
      </div>
      <ul className="grid gap-1.5 sm:grid-cols-3">
        {checks.map((c) => (
          <li key={c.label} className={`flex items-center gap-1.5 text-xs ${c.ok ? 'font-semibold text-emerald-700' : 'text-slate-500'}`}>
            <Icon name={c.ok ? 'CircleCheck' : 'CircleDot'} size={13} /> {c.label}
          </li>
        ))}
      </ul>
      <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-600">
        <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>I agree to use UTILITYX lawfully and understand that tools are provided free, as-is, with no warranty. I can delete my account and data at any time.</span>
      </label>
      <button type="submit" className="btn btn-primary w-full !py-3" disabled={busy}>{busy ? <Spinner /> : <Icon name="Sparkles" size={16} />} {busy ? 'Creating account…' : 'Create free account'}</button>
      <div className="relative flex items-center py-1">
        <span className="flex-1 border-t border-slate-200" />
        <span className="px-3 text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
        <span className="flex-1 border-t border-slate-200" />
      </div>
      <GoogleButton next={next} label="Sign up with Google" />
    </form>
  );
}

export function SignupFooter() {
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  return (
    <>
      Already have an account? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="font-semibold text-brand hover:underline">Sign in</Link>
    </>
  );
}

/* ============================ Verify email ============================ */

export function VerifyEmailClient() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>(token ? 'busy' : 'error');
  const [message, setMessage] = useState(token ? '' : 'This link has no verification token. Open the full link from your email, or request a new one from your dashboard.');
  const ran = useRef(false);

  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    (async () => {
      const r = await postJson('/api/v1/auth/verify-email', { token });
      if (r.ok) {
        setState('done');
        setMessage('Your email address is verified. All 157 tools are now unlocked for your account.');
      } else {
        setState('error');
        setMessage(r.json?.error || 'This verification link is invalid or has expired.');
      }
    })();
  }, [token]);

  return (
    <div className="space-y-4" role="status" aria-live="polite">
      {state === 'busy' && (
        <div className="flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-blue-900">
          <Spinner /> Verifying your email address…
        </div>
      )}
      {state === 'done' && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Icon name="CircleCheck" size={20} /></span>
          <div>
            <p className="text-sm font-bold text-emerald-900">Email verified</p>
            <p className="mt-1 text-sm text-emerald-800">{message}</p>
          </div>
        </div>
      )}
      {state === 'error' && <Alert type="error">{message}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Link href="/dashboard" className="btn btn-primary"><Icon name="LayoutDashboard" size={15} /> Go to dashboard</Link>
        <Link href="/tools" className="btn btn-secondary"><Icon name="Wrench" size={15} /> Browse tools</Link>
        <Link href="/login" className="btn btn-secondary"><Icon name="LogOut" size={15} className="rotate-180" /> Sign in</Link>
      </div>
      <p className="text-xs text-muted">The link works once and expires after 24 hours. If it expired, sign in and press “Resend verification email” on the dashboard.</p>
    </div>
  );
}

/* ============================ Forgot password ============================ */

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: string; url?: string } | null>(null);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const r = await postJson('/api/v1/auth/forgot-password', { email: email.trim() });
    setBusy(false);
    if (!r.ok) {
      setError(r.json?.error || `Request failed (HTTP ${r.status}).`);
      return;
    }
    const d = r.json?.data || {};
    setResult({ message: String(d.message || 'If an account exists for that email, a password reset link has been sent.'), url: d.resetUrl ? String(d.resetUrl) : undefined });
  };

  if (result) {
    const resetPath = result.url ? result.url.replace(/^https?:\/\/[^/]+/, '') : '';
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <Alert type="success">{result.message} The link is valid for 60 minutes.</Alert>
        {resetPath && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">Email delivery is not configured on this server</p>
            <p className="mt-1 text-sm text-slate-700">If an account exists for {email}, use this link to reset the password now:</p>
            <Link href={resetPath} className="btn btn-primary mt-3"><Icon name="KeyRound" size={15} /> Reset password now</Link>
          </div>
        )}
        <Link href="/login" className="btn btn-secondary"><Icon name="LogOut" size={15} className="rotate-180" /> Back to sign in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Alert type="error">{error}</Alert>}
      <div>
        <label className="label" htmlFor="fp-email">Email address</label>
        <input id="fp-email" type="email" className="input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      </div>
      <button type="submit" className="btn btn-primary w-full !py-3" disabled={busy}>{busy ? <Spinner /> : <Icon name="Send" size={16} />} {busy ? 'Sending…' : 'Send reset link'}</button>
    </form>
  );
}

/* ============================ Reset password ============================ */

export function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token) {
      setError('This link has no reset token. Request a new link from the forgot password page.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    const r = await postJson('/api/v1/auth/reset-password', { token, password });
    setBusy(false);
    if (!r.ok) {
      setError(r.json?.error || 'Could not reset the password. The link may have expired.');
      return;
    }
    setDone(true);
  };

  if (done) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Icon name="CircleCheck" size={20} /></span>
          <div>
            <p className="text-sm font-bold text-emerald-900">Password changed</p>
            <p className="mt-1 text-sm text-emerald-800">All other sessions were signed out. Sign in with your new password.</p>
          </div>
        </div>
        <Link href="/login" className="btn btn-primary"><Icon name="LogOut" size={15} className="rotate-180" /> Sign in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {error && <Alert type="error">{error}</Alert>}
      {!token && <Alert type="warning">No reset token found in this link. <Link href="/forgot-password" className="font-semibold underline">Request a new link</Link>.</Alert>}
      <PasswordInput id="rp-password" label="New password" value={password} onChange={setPassword} autoComplete="new-password" />
      <PasswordInput id="rp-confirm" label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
      <ul className="grid gap-1.5 text-xs">
        <li className={`flex items-center gap-1.5 ${password.length >= 8 ? 'font-semibold text-emerald-700' : 'text-slate-500'}`}><Icon name={password.length >= 8 ? 'CircleCheck' : 'CircleDot'} size={13} /> At least 8 characters</li>
        <li className={`flex items-center gap-1.5 ${/[A-Za-z]/.test(password) && /\d/.test(password) ? 'font-semibold text-emerald-700' : 'text-slate-500'}`}><Icon name={/[A-Za-z]/.test(password) && /\d/.test(password) ? 'CircleCheck' : 'CircleDot'} size={13} /> Letters and numbers</li>
      </ul>
      <button type="submit" className="btn btn-primary w-full !py-3" disabled={busy || !token}>{busy ? <Spinner /> : <Icon name="KeyRound" size={16} />} {busy ? 'Updating…' : 'Set new password'}</button>
    </form>
  );
}
