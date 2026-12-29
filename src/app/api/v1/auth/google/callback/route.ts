import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getDb, getSetting, newId, nowIso, audit } from '@/lib/server/db';
import { createSession, setSessionCookie, hashPassword, notify } from '@/lib/server/auth';
import { clientIp } from '@/lib/server/api';
import { baseUrl } from '@/lib/server/url';

export const dynamic = 'force-dynamic';

function redirectWithError(origin: string, message: string): NextResponse {
  const url = new URL('/login', origin);
  url.searchParams.set('error', message);
  return NextResponse.redirect(url);
}

export async function GET(req: NextRequest) {
  const origin = await baseUrl(req);
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return redirectWithError(origin, 'Google sign-in is not configured on this server.');
  }

  const oauthError = req.nextUrl.searchParams.get('error');
  if (oauthError) {
    return redirectWithError(origin, 'Google sign-in was cancelled or denied.');
  }

  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const store = await cookies();
  const rawCookie = store.get('ux_oauth_state')?.value;
  store.set('ux_oauth_state', '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });

  if (!code || !state || !rawCookie) {
    return redirectWithError(origin, 'Invalid or expired Google sign-in session. Please try again.');
  }

  let saved: { state?: string; next?: string } = {};
  try {
    saved = JSON.parse(rawCookie);
  } catch {
    return redirectWithError(origin, 'Invalid Google sign-in state. Please try again.');
  }
  if (!saved.state || saved.state !== state) {
    return redirectWithError(origin, 'Google sign-in verification failed. Please try again.');
  }

  const redirectUri = `${origin}/api/v1/auth/google/callback`;
  let accessToken = '';
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenJson = (await tokenRes.json().catch(() => null)) as { access_token?: string } | null;
    if (!tokenRes.ok || !tokenJson?.access_token) {
      return redirectWithError(origin, 'Could not complete Google sign-in. Check your OAuth configuration.');
    }
    accessToken = tokenJson.access_token;
  } catch {
    return redirectWithError(origin, 'Network error while contacting Google.');
  }

  let profile: { email?: string; name?: string } | null = null;
  try {
    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (userRes.ok) profile = (await userRes.json()) as { email?: string; name?: string };
  } catch {
    profile = null;
  }

  const email = profile?.email?.trim().toLowerCase();
  if (!email) {
    return redirectWithError(origin, 'Google did not return an email address for your account.');
  }

  const db = await getDb();
  const existing = (await db.prepare('SELECT id, email, role, status FROM users WHERE email = ?').get(email)) as
    | { id: string; email: string; role: string; status: string }
    | undefined;

  let userId: string;
  let role = 'user';
  const now = nowIso();

  if (existing) {
    if (existing.status !== 'active') {
      return redirectWithError(origin, 'This account has been suspended. Contact support for help.');
    }
    userId = existing.id;
    role = existing.role;
    await db.prepare('UPDATE users SET email_verified = 1, last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, userId);
    await audit({ actorId: userId, actorEmail: email, action: 'auth.google_login', target: userId, ip: clientIp(req) });
  } else {
    if ((await getSetting('signups_enabled', 'true')) !== 'true') {
      return redirectWithError(origin, 'New registrations are temporarily closed.');
    }
    userId = newId('usr');
    const name = (profile?.name || email.split('@')[0] || 'User').trim().slice(0, 80);
    const randomPass = crypto.randomBytes(32).toString('hex');
    await db
      .prepare('INSERT INTO users(id, email, name, password_hash, role, email_verified, status, created_at, updated_at, last_login_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)')
      .run(userId, email, name, hashPassword(randomPass), 'user', 'active', now, now, now);
    await notify(userId, 'Welcome to UTILITYX! 🎉', 'All 150+ free tools are ready for your account.');
    await audit({ actorId: userId, actorEmail: email, action: 'auth.google_signup', target: userId, ip: clientIp(req) });
  }

  const session = await createSession(userId, clientIp(req), req.headers.get('user-agent'));
  await setSessionCookie(session.token, session.expiresAt);

  const nextPath = saved.next && saved.next.startsWith('/') && !saved.next.startsWith('//') ? saved.next : role === 'admin' ? '/admin' : '/dashboard';
  return NextResponse.redirect(new URL(nextPath, origin));
}
