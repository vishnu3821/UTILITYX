import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { baseUrl } from '@/lib/server/url';

export const dynamic = 'force-dynamic';

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '';
  return raw;
}

export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const origin = await baseUrl(req);
  const next = safeNext(req.nextUrl.searchParams.get('next'));

  if (!clientId || !clientSecret) {
    const target = new URL('/login', origin);
    target.searchParams.set('error', 'Google sign-in is not configured on this server yet.');
    return NextResponse.redirect(target);
  }

  const state = crypto.randomBytes(24).toString('hex');
  const store = await cookies();
  store.set('ux_oauth_state', JSON.stringify({ state, next }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });

  const redirectUri = `${origin}/api/v1/auth/google/callback`;
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('prompt', 'select_account');

  return NextResponse.redirect(authUrl);
}
