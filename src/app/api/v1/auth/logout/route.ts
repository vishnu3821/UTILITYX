import { NextRequest } from 'next/server';
import { destroyCurrentSession, clearSessionCookie, getCurrentUser } from '@/lib/server/auth';
import { ok, fail, assertSameOrigin } from '@/lib/server/api';
import { audit } from '@/lib/server/db';

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await getCurrentUser();
    await destroyCurrentSession();
    await clearSessionCookie();
    if (user) audit({ actorId: user.id, actorEmail: user.email, action: 'auth.logout', target: user.id });
    return ok({ loggedOut: true });
  } catch (e) {
    return fail(e);
  }
}
