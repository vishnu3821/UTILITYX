import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, newId, nowIso, setSetting, audit } from '@/lib/server/db';
import { requireUser, ok, fail, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

const schema = z.object({
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().max(500).optional(),
  bannerText: z.string().trim().max(240).optional(),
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
    if (data.mode === 'notify' || data.mode === 'both') {
      const title = data.title?.trim();
      const body = data.body?.trim() || '';
      if (title) {
        const db = await getDb();
        const users = (await db.prepare("SELECT id FROM users WHERE status = 'active'").all()) as { id: string }[];
        const now = nowIso();
        const stmt = db.prepare('INSERT INTO notifications(id, user_id, title, body, type, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)');
        for (const u of users) {
          await stmt.run(newId('ntf'), u.id, title, body, 'info', now);
          notified++;
        }
      }
    }

    await audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'admin.announcement_sent',
      target: data.mode,
      meta: { notified, hasBanner: !!data.bannerText },
    });
    return ok({ notified, bannerUpdated: data.mode === 'banner' || data.mode === 'both' });
  } catch (e) {
    return fail(e);
  }
}
