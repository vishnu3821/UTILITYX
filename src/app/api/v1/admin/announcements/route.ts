import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, newId, nowIso, setSetting, audit } from '@/lib/server/db';
import { requireUser, ok, fail, assertSameOrigin } from '@/lib/server/api';
import { sendMail, buildBrandedEmailHtml, smtpIsConfigured } from '@/lib/server/mail';
import { baseUrl } from '@/lib/server/url';

export const dynamic = 'force-dynamic';

const schema = z.object({
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().max(2000).optional(),
  bannerText: z.string().trim().max(240).optional(),
  sendEmail: z.boolean().optional(),
  target: z.enum(['all', 'selected']).optional(),
  userIds: z.array(z.string()).optional(),
  mode: z.enum(['notify', 'banner', 'both', 'clear_banner']),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const data = schema.parse(await req.json());

    if (data.mode === 'clear_banner') {
      await setSetting('announcement_text', '');
      await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.banner_cleared', target: 'settings' });
      return ok({ cleared: true });
    }

    if ((data.mode === 'banner' || data.mode === 'both') && data.bannerText !== undefined) {
      await setSetting('announcement_text', data.bannerText);
    }

    let notified = 0;
    let emailed = 0;
    if (data.mode === 'notify' || data.mode === 'both') {
      const title = data.title?.trim();
      const body = data.body?.trim() || '';
      if (title) {
        const db = await getDb();
        let users = (await db.prepare("SELECT id, email, name FROM users WHERE status = 'active'").all()) as { id: string; email: string; name: string }[];
        if (data.target === 'selected') {
          const picked = new Set(data.userIds || []);
          users = users.filter((u) => picked.has(u.id));
        }
        const now = nowIso();
        const stmt = db.prepare('INSERT INTO notifications(id, user_id, title, body, type, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)');
        for (const u of users) {
          await stmt.run(newId('ntf'), u.id, title, body, 'info', now);
          notified++;
        }
        if (data.sendEmail && smtpIsConfigured()) {
          const appLink = `${await baseUrl(req)}/tools`;
          const recipients = users.filter((u) => u.email && !u.email.endsWith('.local'));
          for (const u of recipients) {
            const text = [
              `Hi ${u.name || 'there'},`,
              '',
              title,
              body ? `\n${body}` : '',
              '',
              `Explore all tools on UTILITYX: ${appLink}`,
              '',
              '— The UTILITYX Team',
            ].filter((l) => l !== undefined).join('\n');
            const html = buildBrandedEmailHtml({
              badge: 'Product Update',
              heading: title,
              greeting: `Hi ${u.name || 'there'},`,
              body: body || 'We just shipped new updates on UTILITYX. Check them out and share your feedback!',
              ctaLabel: 'Explore UTILITYX Tools',
              ctaUrl: appLink,
            });
            const res = await sendMail(u.email, `UTILITYX: ${title}`, text, html);
            if (res.delivered) emailed++;
          }
        }
      }
    }

    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'admin.announcement_sent',
      target: data.mode,
      meta: { notified, emailed, hasBanner: !!data.bannerText },
    });
    return ok({ notified, emailed, emailConfigured: smtpIsConfigured(), bannerUpdated: data.mode === 'banner' || data.mode === 'both' });
  } catch (e) {
    return fail(e);
  }
}
