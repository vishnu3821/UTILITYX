import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso, audit } from '@/lib/server/db';
import { requireUser, ok, fail, assertSameOrigin, ApiError, rateLimitRequest } from '@/lib/server/api';
import { verifyPassword, hashPassword, passwordProblem, notify, getCurrentUser } from '@/lib/server/auth';

const schema = z.object({ currentPassword: z.string().optional().default(''), newPassword: z.string().min(1).max(200) });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    rateLimitRequest(req, 'change-password', 8, 15 * 60 * 1000);
    const body = schema.parse(await req.json());
    const problem = passwordProblem(body.newPassword);
    if (problem) throw new ApiError(problem, 422, 'weak_password');
    const db = await getDb();
    const googleSignup = await db.prepare("SELECT 1 AS ok FROM audit_logs WHERE actor_id = ? AND action = 'auth.google_signup' LIMIT 1").get(user.id);
    const pwSet = await db.prepare("SELECT 1 AS ok FROM audit_logs WHERE actor_id = ? AND action IN ('user.change_password', 'auth.password_reset') LIMIT 1").get(user.id);
    const isGoogleOnly = !!googleSignup && !pwSet;

    const row = (await db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id)) as { password_hash: string } | undefined;
    if (!isGoogleOnly) {
      if (!body.currentPassword) throw new ApiError('Enter your current password.', 400, 'missing_password');
      if (!row || !verifyPassword(body.currentPassword, row.password_hash)) throw new ApiError('Your current password is incorrect.', 401, 'invalid_credentials');
      if (body.currentPassword === body.newPassword) throw new ApiError('The new password must be different from the current one.', 422, 'same_password');
    }
    await db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hashPassword(body.newPassword), nowIso(), user.id);
    // Sign out every other session; keep this one.
    const { cookies } = await import('next/headers');
    const { sha256 } = await import('@/lib/server/auth');
    const token = (await cookies()).get('ux_session')?.value;
    if (token) await db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(user.id, sha256(token));
    await notify(user.id, 'Password updated', 'Your password was changed successfully.');
    await audit({ actorId: user.id, actorEmail: user.email, action: 'user.change_password', target: user.id });
    void getCurrentUser;
    return ok({ changed: true });
  } catch (e) {
    return fail(e);
  }
}
