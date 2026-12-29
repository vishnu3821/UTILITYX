import crypto from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { getDb, newId, nowIso, audit } from './db';

export const SESSION_COOKIE = 'ux_session';
const SESSION_DAYS = 30;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  status: string;
  createdAt: string;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  email_verified: number;
  status: string;
  created_at: string;
  password_hash?: string;
}

export function toAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role === 'admin' ? 'admin' : 'user',
    emailVerified: !!row.email_verified,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, hash] = stored.split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const expected = Buffer.from(hash, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function passwordProblem(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters long.';
  if (password.length > 128) return 'Password must be 128 characters or fewer.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Password must contain at least one letter and one number.';
  return null;
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function createSession(userId: string, ip?: string | null, userAgent?: string | null): Promise<{ token: string; expiresAt: string }> {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 3600 * 1000);
  const db = await getDb();
  await db
    .prepare('INSERT INTO sessions(id, user_id, created_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)')
    .run(sha256(token), userId, now.toISOString(), expires.toISOString(), ip ?? null, userAgent ?? null);
  return { token, expiresAt: expires.toISOString() };
}

export async function setSessionCookie(token: string, expiresAt: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: new Date(expiresAt),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
}

export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.prepare('DELETE FROM sessions WHERE id = ?').run(sha256(token));
  }
}

export async function getUserBySessionToken(token: string | undefined): Promise<AuthUser | null> {
  if (!token) return null;
  const db = await getDb();
  const row = (await db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.email_verified, u.status, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`
    )
    .get(sha256(token))) as (UserRow & { expires_at: string }) | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE id = ?').run(sha256(token));
    return null;
  }
  if (row.status !== 'active') return null;
  return toAuthUser(row);
}

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const store = await cookies();
  return getUserBySessionToken(store.get(SESSION_COOKIE)?.value);
});

export async function createEmailToken(userId: string, type: 'verify' | 'reset', ttlMinutes: number): Promise<string> {
  const db = await getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + ttlMinutes * 60 * 1000);
  await db.prepare('UPDATE email_tokens SET used_at = ? WHERE user_id = ? AND type = ? AND used_at IS NULL').run(now.toISOString(), userId, type);
  await db
    .prepare('INSERT INTO email_tokens(id, user_id, type, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(newId('tok'), userId, type, sha256(token), expires.toISOString(), now.toISOString());
  return token;
}

export async function consumeEmailToken(token: string, type: 'verify' | 'reset'): Promise<{ userId: string } | null> {
  const db = await getDb();
  const row = (await db
    .prepare('SELECT id, user_id, expires_at, used_at FROM email_tokens WHERE token_hash = ? AND type = ?')
    .get(sha256(token), type)) as { id: string; user_id: string; expires_at: string; used_at: string | null } | undefined;
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) return null;
  await db.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ?').run(nowIso(), row.id);
  return { userId: row.user_id };
}

export async function notify(userId: string, title: string, body = '', type = 'info'): Promise<void> {
  const db = await getDb();
  await db
    .prepare('INSERT INTO notifications(id, user_id, title, body, type, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)')
    .run(newId('ntf'), userId, title, body, type, nowIso());
}

export function logAudit(user: AuthUser | null, action: string, target = '', meta: Record<string, unknown> = {}, ip?: string | null): void {
  void audit({ actorId: user?.id ?? null, actorEmail: user?.email ?? null, action, target, meta, ip });
}
