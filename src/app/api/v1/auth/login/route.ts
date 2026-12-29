import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso } from '@/lib/server/db';
import { verifyPassword, createSession, setSessionCookie, toAuthUser } from '@/lib/server/auth';
import { ApiError, ok, fail, rateLimitRequest, assertSameOrigin, clientIp } from '@/lib/server/api';
import { audit } from '@/lib/server/db';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    rateLimitRequest(req, 'login', 12, 5 * 60 * 1000);
    const body = schema.parse(await req.json());
    const db = await getDb();
    const row = (await db.prepare('SELECT * FROM users WHERE email = ?').get(body.email)) as
      | { id: string; email: string; name: string; role: string; email_verified: number; status: string; created_at: string; password_hash: string }
      | undefined;
    if (!row || !verifyPassword(body.password, row.password_hash)) {
      await audit({ actorEmail: body.email, action: 'auth.login_failed', target: body.email, ip: clientIp(req) });
      throw new ApiError('Invalid email or password.', 401, 'invalid_credentials');
    }
    if (row.status !== 'active') throw new ApiError('This account has been suspended. Contact support for help.', 403, 'suspended');
    const session = await createSession(row.id, clientIp(req), req.headers.get('user-agent'));
    await setSessionCookie(session.token, session.expiresAt);
    await db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(nowIso(), row.id);
    await audit({ actorId: row.id, actorEmail: row.email, action: 'auth.login', target: row.id, ip: clientIp(req) });
    return ok({ user: toAuthUser(row) });
  } catch (e) {
    return fail(e);
  }
}
