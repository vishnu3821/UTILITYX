import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getDb, audit } from '@/lib/server/db';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

const schema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const admin = await requireUser({ admin: true });
    const { id } = await ctx.params;
    const body = schema.parse(await req.json());
    const db = await getDb();
    const row = (await db.prepare('SELECT * FROM categories WHERE id = ?').get(id)) as Record<string, unknown> | undefined;
    if (!row) throw new ApiError('Category not found.', 404, 'not_found');
    const name = body.name ?? (row.name as string);
    const description = body.description ?? (row.description as string);
    const sortOrder = body.sortOrder ?? (row.sort_order as number);
    await db.prepare('UPDATE categories SET name = ?, description = ?, sort_order = ? WHERE id = ?').run(name, description, sortOrder, id);
    await audit({ actorId: admin.id, actorEmail: admin.email, action: 'admin.category_updated', target: id, meta: body });
    return ok({ category: { id, name, description, sortOrder } });
  } catch (e) {
    return fail(e);
  }
}
