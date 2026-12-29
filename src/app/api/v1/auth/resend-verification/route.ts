import { NextRequest } from 'next/server';
import { getDb } from '@/lib/server/db';
import { createEmailToken } from '@/lib/server/auth';
import { ok, fail, rateLimitRequest, assertSameOrigin, requireUser, ApiError } from '@/lib/server/api';
import { sendMail, smtpIsConfigured } from '@/lib/server/mail';
import { baseUrl } from '@/lib/server/url';

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    rateLimitRequest(req, 'resend-verify', 5, 10 * 60 * 1000);
    if (user.emailVerified) throw new ApiError('Your email address is already verified.', 400, 'already_verified');
    const token = await createEmailToken(user.id, 'verify', 24 * 60);
    const url = `${await baseUrl(req)}/verify-email?token=${token}`;
    const mail = await sendMail(user.email, 'Verify your UTILITYX account', `Open this link to verify your email (valid for 24 hours):\n${url}`);
    void (await getDb());
    return ok({
      emailDelivered: mail.delivered,
      emailNote: mail.delivered ? 'Verification email sent.' : 'Email delivery is not configured, so the link is shown here.',
      verificationUrl: !smtpIsConfigured() ? url : undefined,
    });
  } catch (e) {
    return fail(e);
  }
}
