import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/server/db';
import { createEmailToken } from '@/lib/server/auth';
import { ok, fail, rateLimitRequest, assertSameOrigin } from '@/lib/server/api';
import { sendMail, smtpIsConfigured } from '@/lib/server/mail';
import { baseUrl } from '@/lib/server/url';

const schema = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email address') });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    rateLimitRequest(req, 'forgot', 5, 15 * 60 * 1000);
    const { email } = schema.parse(await req.json());
    const db = await getDb();
    const row = (await db.prepare('SELECT id, status FROM users WHERE email = ?').get(email)) as { id: string; status: string } | undefined;
    let resetUrl: string | undefined;
    if (row && row.status === 'active') {
      const token = await createEmailToken(row.id, 'reset', 60);
      resetUrl = `${await baseUrl(req)}/reset-password?token=${token}`;
      await sendMail(email, 'Reset your UTILITYX password', `We received a request to reset your password.\n\nOpen this link within 60 minutes:\n${resetUrl}\n\nIf you did not request this, ignore this email — your password will not change.`);
    }
    // Always return the same message so this endpoint cannot be used to discover accounts.
    return ok({
      message: 'If an account exists for that email, a password reset link has been sent.',
      resetUrl: resetUrl && !smtpIsConfigured() ? resetUrl : undefined,
      emailNote: !smtpIsConfigured() ? 'Email delivery is not configured on this server. If the account exists, the reset link is shown here.' : undefined,
    });
  } catch (e) {
    return fail(e);
  }
}
