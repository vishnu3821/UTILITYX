import { NextRequest } from 'next/server';
import { requireUser, ok, fail, ApiError, assertSameOrigin } from '@/lib/server/api';
import { getFileRecord, deleteFileRecord } from '@/lib/server/files';

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { id } = await ctx.params;
    const file = await getFileRecord(id);
    if (!file || file.user_id !== user.id) throw new ApiError('File not found.', 404, 'not_found');
    await deleteFileRecord(file);
    return ok({ deleted: true });
  } catch (e) {
    return fail(e);
  }
}
