import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso, audit } from '@/lib/server/db';
import { consumeEmailToken, notify } from '@/lib/server/auth';
import { ApiError, ok, fail, rateLimitRequest, assertSameOrigin } from '@/lib/server/api';

const schema = z.object({ token: z.string().min(10, 'Verification token is missing') });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    rateLimitRequest(req, 'verify', 20, 10 * 60 * 1000);
    const body = schema.parse(await req.json());
    const res = await consumeEmailToken(body.token, 'verify');
    if (!res) throw new ApiError('This verification link is invalid or has expired. Request a new one from your account.', 400, 'invalid_token');
    const db = await getDb();
    await db.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?').run(nowIso(), res.userId);
    const u = (await db.prepare('SELECT email FROM users WHERE id = ?').get(res.userId)) as { email: string } | undefined;
    await notify(res.userId, 'Email verified ✅', 'All tools are now unlocked. Enjoy UTILITYX!');
    await audit({ actorId: res.userId, actorEmail: u?.email, action: 'auth.email_verified', target: res.userId });
    return ok({ verified: true });
  } catch (e) {
    return fail(e);
  }
}
