import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, newId, nowIso, audit } from '@/lib/server/db';
import { hashPassword, passwordProblem, notify } from '@/lib/server/auth';
import { requireUser, ok, fail, parsePagination, ApiError, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser({ admin: true });
    const url = new URL(req.url);
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const role = url.searchParams.get('role') || '';
    const status = url.searchParams.get('status') || '';
    const { page, limit, offset } = parsePagination(url, 20, 100);
    const db = await getDb();
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (q) {
      where.push('(lower(email) LIKE ? OR lower(name) LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (role) {
      where.push('role = ?');
      params.push(role);
    }
    if (status) {
      where.push('status = ?');
      params.push(status);
    }
    const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = ((await db.prepare(`SELECT COUNT(*) AS c FROM users ${clause}`).get(...params)) as { c: number }).c;
    const rows = (await db
      .prepare(
        `SELECT u.id, u.email, u.name, u.role, u.email_verified, u.status, u.created_at, u.last_login_at,
          (SELECT COUNT(*) FROM history h WHERE h.user_id = u.id) AS runs,
          (SELECT COUNT(*) FROM saved_results s WHERE s.user_id = u.id) AS saved
         FROM users u ${clause} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset)) as Record<string, unknown>[];
    return ok({
      users: rows.map((r) => ({
        id: r.id, email: r.email, name: r.name, role: r.role, emailVerified: !!r.email_verified, status: r.status,
        createdAt: r.created_at, lastLoginAt: r.last_login_at, runs: r.runs, saved: r.saved,
      })),
      total, page, limit,
    });
  } catch (e) {
    return fail(e);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(200),
  password: z.string().min(1, 'Password is required').max(200),
  role: z.enum(['user', 'admin']).optional(),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const body = createSchema.parse(await req.json());
    const problem = passwordProblem(body.password);
    if (problem) throw new ApiError(problem, 422, 'weak_password');
    const db = await getDb();
    const existing = await db.prepare('SELECT id FROM users WHERE email = ?').get(body.email);
    if (existing) throw new ApiError('An account with this email already exists.', 409, 'email_taken');
    const id = newId('usr');
    const now = nowIso();
    const role = body.role || 'user';
    await db
      .prepare('INSERT INTO users(id, email, name, password_hash, role, email_verified, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)')
      .run(id, body.email, body.name, hashPassword(body.password), role, 'active', now, now);
    await notify(id, 'Welcome to UTILITYX!', 'Your account was created by an administrator.');
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.user_created', target: body.email, meta: { role } });
    return ok({ user: { id, email: body.email, name: body.name, role } }, 201);
  } catch (e) {
    return fail(e);
  }
}
