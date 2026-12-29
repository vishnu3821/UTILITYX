import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, nowIso, audit } from '@/lib/server/db';
import { requireUser, ok, fail, assertSameOrigin, ApiError } from '@/lib/server/api';
import { verifyPassword, destroyCurrentSession, clearSessionCookie } from '@/lib/server/auth';
import { deleteFileRecord, type FileRecord } from '@/lib/server/files';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({ name: z.string().trim().min(2).max(80) });

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const stats = {
      history: ((await db.prepare('SELECT COUNT(*) AS c FROM history WHERE user_id = ?').get(user.id)) as { c: number }).c,
      favorites: ((await db.prepare('SELECT COUNT(*) AS c FROM favorites WHERE user_id = ?').get(user.id)) as { c: number }).c,
      saved: ((await db.prepare('SELECT COUNT(*) AS c FROM saved_results WHERE user_id = ?').get(user.id)) as { c: number }).c,
      files: ((await db.prepare('SELECT COUNT(*) AS c FROM files WHERE user_id = ? AND deleted_at IS NULL').get(user.id)) as { c: number }).c,
    };
    return ok({ user, stats });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = patchSchema.parse(await req.json());
    const db = await getDb();
    await db.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?').run(body.name, nowIso(), user.id);
    await audit({ actorId: user.id, actorEmail: user.email, action: 'user.update_profile', target: user.id });
    return ok({ user: { ...user, name: body.name } });
  } catch (e) {
    return fail(e);
  }
}

const deleteSchema = z.object({ password: z.string().min(1, 'Enter your password to confirm') });

export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = deleteSchema.parse(await req.json());
    const db = await getDb();
    const row = (await db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id)) as { password_hash: string } | undefined;
    if (!row || !verifyPassword(body.password, row.password_hash)) throw new ApiError('Password is incorrect.', 401, 'invalid_credentials');
    // Remove private files from storage before deleting the database rows.
    const files = (await db.prepare('SELECT * FROM files WHERE user_id = ?').all(user.id)) as FileRecord[];
    for (const f of files) {
      await deleteFileRecord(f);
    }
    await db.prepare('DELETE FROM files WHERE user_id = ?').run(user.id);
    await db.prepare('DELETE FROM audit_logs WHERE actor_id = ?').run(user.id);
    await db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    await audit({ actorId: null, actorEmail: user.email, action: 'user.delete_account', target: user.id });
    await destroyCurrentSession();
    await clearSessionCookie();
    return ok({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
