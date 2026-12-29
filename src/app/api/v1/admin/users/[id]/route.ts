import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso, audit } from '@/lib/server/db';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';
import { notify } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

const schema = z.object({
  role: z.enum(['user', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  emailVerified: z.boolean().optional(),
  name: z.string().trim().min(2).max(80).optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const { id } = await ctx.params;
    const body = schema.parse(await req.json());
    const db = await getDb();
    const target = (await db.prepare('SELECT id, email, role, status, email_verified FROM users WHERE id = ?').get(id)) as
      | { id: string; email: string; role: string; status: string; email_verified: number }
      | undefined;
    if (!target) throw new ApiError('User not found.', 404, 'not_found');
    if (target.id === admin.id && (body.role === 'user' || body.status === 'suspended')) {
      throw new ApiError('You cannot remove your own admin access or suspend your own account.', 400, 'self_action');
    }
    const updates: string[] = [];
    const params: (string | number)[] = [];
    if (body.role && body.role !== target.role) {
      updates.push('role = ?');
      params.push(body.role);
    }
    if (body.status && body.status !== target.status) {
      updates.push('status = ?');
      params.push(body.status);
    }
    if (body.emailVerified !== undefined && (body.emailVerified ? 1 : 0) !== target.email_verified) {
      updates.push('email_verified = ?');
      params.push(body.emailVerified ? 1 : 0);
    }
    if (body.name) {
      updates.push('name = ?');
      params.push(body.name);
    }
    if (!updates.length) return ok({ updated: false });
    updates.push('updated_at = ?');
    params.push(nowIso());
    await db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params, id);
    if (body.status === 'suspended') await db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.user_updated', target: target.email, meta: body });
    if (body.role === 'admin' && target.role !== 'admin') await notify(id, 'Administrator access granted', 'Your account now has administrator access.');
    if (body.status === 'suspended') await notify(id, 'Account suspended', 'Your account was suspended by an administrator. Contact support for help.');
    return ok({ updated: true });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const { id } = await ctx.params;
    if (id === admin.id) throw new ApiError('You cannot delete your own account from the admin portal.', 400, 'self_action');
    const db = await getDb();
    const target = (await db.prepare('SELECT id, email, role FROM users WHERE id = ?').get(id)) as { id: string; email: string; role: string } | undefined;
    if (!target) throw new ApiError('User not found.', 404, 'not_found');
    await db.prepare('DELETE FROM files WHERE user_id = ?').run(id);
    await db.prepare('DELETE FROM users WHERE id = ?').run(id);
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.user_deleted', target: target.email });
    return ok({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
