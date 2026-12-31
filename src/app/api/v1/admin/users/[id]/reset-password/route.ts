import { NextRequest } from 'next/server';
import { getDb, audit } from '@/lib/server/db';
import { createEmailToken } from '@/lib/server/auth';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';
import { sendMail } from '@/lib/server/mail';
import { baseUrl } from '@/lib/server/url';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const { id } = await ctx.params;
    const db = await getDb();
    const target = (await db.prepare('SELECT id, email, status FROM users WHERE id = ?').get(id)) as
      | { id: string; email: string; status: string }
      | undefined;
    if (!target) throw new ApiError('User not found.', 404, 'not_found');

    const token = await createEmailToken(target.id, 'reset', 60);
    const resetUrl = `${await baseUrl(req)}/reset-password?token=${token}`;
    const mail = await sendMail(
      target.email,
      'Reset your UTILITYX password',
      `An administrator generated a password reset link for your UTILITYX account.\n\nOpen this link within 60 minutes:\n${resetUrl}`
    );
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.user_password_reset', target: target.email });
    return ok({ resetUrl, emailDelivered: mail.delivered });
  } catch (e) {
    return fail(e);
  }
}
