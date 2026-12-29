import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso, audit } from '@/lib/server/db';
import { consumeEmailToken, hashPassword, passwordProblem, notify } from '@/lib/server/auth';
import { ApiError, ok, fail, rateLimitRequest, assertSameOrigin } from '@/lib/server/api';

const schema = z.object({ token: z.string().min(10), password: z.string().min(1).max(200) });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    rateLimitRequest(req, 'reset', 10, 15 * 60 * 1000);
    const body = schema.parse(await req.json());
    const problem = passwordProblem(body.password);
    if (problem) throw new ApiError(problem, 422, 'weak_password');
    const res = await consumeEmailToken(body.token, 'reset');
    if (!res) throw new ApiError('This reset link is invalid or has expired. Request a new one.', 400, 'invalid_token');
    const db = await getDb();
    await db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hashPassword(body.password), nowIso(), res.userId);
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').run(res.userId);
    await notify(res.userId, 'Password changed', 'Your password was reset. All other sessions were signed out.');
    const u = (await db.prepare('SELECT email FROM users WHERE id = ?').get(res.userId)) as { email: string } | undefined;
    await audit({ actorId: res.userId, actorEmail: u?.email, action: 'auth.password_reset', target: res.userId });
    return ok({ reset: true });
  } catch (e) {
    return fail(e);
  }
}
