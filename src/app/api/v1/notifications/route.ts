import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const rows = (await db.prepare('SELECT id, title, body, type, read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(user.id)) as {
      id: string; title: string; body: string; type: string; read: number; created_at: string;
    }[];
    const unread = ((await db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read = 0').get(user.id)) as { c: number }).c;
    return ok({ notifications: rows.map((r) => ({ id: r.id, title: r.title, body: r.body, type: r.type, read: !!r.read, createdAt: r.created_at })), unread });
  } catch (e) {
    return fail(e);
  }
}

const schema = z.object({ id: z.string().max(80).optional(), all: z.boolean().optional() });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = schema.parse(await req.json().catch(() => ({})));
    const db = await getDb();
    if (body.all || !body.id) await db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(user.id);
    else await db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?').run(body.id, user.id);
    return ok({ updated: true });
  } catch (e) {
    return fail(e);
  }
}
