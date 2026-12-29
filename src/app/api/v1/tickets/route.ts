import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, newId, nowIso, audit } from '@/lib/server/db';
import { notify } from '@/lib/server/auth';
import { requireUser, ok, fail, assertSameOrigin, rateLimit } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const rows = (await db.prepare('SELECT id, subject, message, status, priority, created_at, updated_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(user.id)) as {
      id: string; subject: string; message: string; status: string; priority: string; created_at: string; updated_at: string;
    }[];
    return ok({ tickets: rows.map((r) => ({ id: r.id, subject: r.subject, message: r.message, status: r.status, priority: r.priority, createdAt: r.created_at, updatedAt: r.updated_at })) });
  } catch (e) {
    return fail(e);
  }
}

const schema = z.object({
  subject: z.string().trim().min(3, 'Subject is too short').max(160),
  message: z.string().trim().min(10, 'Please describe the issue in at least 10 characters').max(5000),
  priority: z.enum(['low', 'normal', 'high']).optional(),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    rateLimit(`tickets:${user.id}`, 5, 30 * 60 * 1000);
    const body = schema.parse(await req.json());
    const id = newId('tkt');
    const now = nowIso();
    const db = await getDb();
    await db
      .prepare('INSERT INTO support_tickets(id, user_id, subject, message, status, priority, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, user.id, body.subject, body.message, 'open', body.priority || 'normal', now, now);
    await notify(user.id, 'Support ticket received', `We received your ticket: "${body.subject}". Our team will reply by email.`);
    await audit({ actorId: user.id, actorEmail: user.email, action: 'support.ticket_created', target: id });
    return ok({ id, status: 'open' }, 201);
  } catch (e) {
    return fail(e);
  }
}
