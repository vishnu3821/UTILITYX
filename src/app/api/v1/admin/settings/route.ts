import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, setSetting, audit } from '@/lib/server/db';
import { requireUser, ok, fail, assertSameOrigin } from '@/lib/server/api';
import { cleanupExpiredFiles } from '@/lib/server/files';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireUser({ admin: true });
    const db = await getDb();
    const rows = (await db.prepare('SELECT key, value FROM settings ORDER BY key').all()) as { key: string; value: string }[];
    const all = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    return ok({
      settings: {
        site_name: all.site_name || 'UTILITYX',
        tagline: all.tagline || '',
        signups_enabled: all.signups_enabled === 'true',
        max_upload_mb: Number(all.max_upload_mb || 50),
        file_ttl_hours: Number(all.file_ttl_hours || 24),
        maintenance_mode: all.maintenance_mode === 'true',
        announcement_text: all.announcement_text || '',
      },
      environment: {
        emailDelivery: !!(process.env.SMTP_HOST && process.env.SMTP_PORT),
        aiChatbot: !!process.env.OPENAI_API_KEY,
        appSecretCustom: !!process.env.APP_SECRET && process.env.APP_SECRET !== 'utilityx-development-secret-change-me',
        nodeEnv: process.env.NODE_ENV || 'development',
      },
    });
  } catch (e) {
    return fail(e);
  }
}

const schema = z.object({
  site_name: z.string().trim().min(2).max(40).optional(),
  tagline: z.string().trim().max(120).optional(),
  signups_enabled: z.boolean().optional(),
  max_upload_mb: z.number().int().min(1).max(200).optional(),
  file_ttl_hours: z.number().int().min(1).max(720).optional(),
  maintenance_mode: z.boolean().optional(),
  cleanup_files: z.boolean().optional(),
});

export async function PUT(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const body = schema.parse(await req.json());
    const { cleanup_files, ...rest } = body;
    for (const [k, v] of Object.entries(rest)) {
      if (v === undefined) continue;
      await setSetting(k, typeof v === 'boolean' ? String(v) : String(v));
    }
    if (cleanup_files) {
      const removed = await cleanupExpiredFiles();
      await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.files_cleaned', target: 'files', meta: { removed } });
      return ok({ updated: true, cleaned: removed });
    }
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.settings_updated', target: 'settings', meta: rest });
    return ok({ updated: true });
  } catch (e) {
    return fail(e);
  }
}
