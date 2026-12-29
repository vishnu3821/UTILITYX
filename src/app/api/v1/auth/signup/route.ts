import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, newId, nowIso, getSetting, audit } from '@/lib/server/db';
import { hashPassword, passwordProblem, createSession, setSessionCookie, notify } from '@/lib/server/auth';
import { ApiError, ok, fail, rateLimitRequest, assertSameOrigin, clientIp } from '@/lib/server/api';

const schema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(200),
  password: z.string().min(1, 'Password is required').max(200),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    rateLimitRequest(req, 'signup', 5, 10 * 60 * 1000);
    if ((await getSetting('signups_enabled', 'true')) !== 'true') throw new ApiError('New registrations are temporarily closed.', 403, 'signups_disabled');
    const body = schema.parse(await req.json());
    const problem = passwordProblem(body.password);
    if (problem) throw new ApiError(problem, 422, 'weak_password');
    const db = await getDb();
    const existing = await db.prepare('SELECT id FROM users WHERE email = ?').get(body.email);
    if (existing) throw new ApiError('An account with this email already exists. Try logging in.', 409, 'email_taken');
    const id = newId('usr');
    const now = nowIso();
    await db.prepare('INSERT INTO users(id, email, name, password_hash, role, email_verified, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)').run(
      id, body.email, body.name, hashPassword(body.password), 'user', 'active', now, now
    );
    await notify(id, 'Welcome to UTILITYX! 🎉', 'All 150+ free tools are ready for your account.');
    const session = await createSession(id, clientIp(req), req.headers.get('user-agent'));
    await setSessionCookie(session.token, session.expiresAt);
    await audit({ actorId: id, actorEmail: body.email, action: 'auth.signup', target: id, ip: clientIp(req) });
    return ok(
      {
        user: { id, email: body.email, name: body.name, role: 'user', emailVerified: true },
      },
      201
    );
  } catch (e) {
    return fail(e);
  }
}
