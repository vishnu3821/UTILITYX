import { NextRequest } from 'next/server';
import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail, ApiError, assertSameOrigin, rateLimit } from '@/lib/server/api';
import { validateUpload, saveBuffer, downloadUrl, maxUploadMb } from '@/lib/server/files';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const rows = (await db
      .prepare('SELECT id, name, mime, size, is_output, expires_at, created_at FROM files WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200')
      .all(user.id)) as { id: string; name: string; mime: string; size: number; is_output: number; expires_at: string; created_at: string }[];
    return ok({ files: rows.map((r) => ({ ...r, downloadUrl: downloadUrl(r.id, 30), expired: new Date(r.expires_at).getTime() < Date.now() })) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser({ verified: true });
    rateLimit(`upload:${user.id}`, 30, 5 * 60 * 1000);
    const form = await req.formData();
    const entries = form.getAll('files').filter((e): e is File => typeof e !== 'string');
    if (!entries.length) throw new ApiError('Add at least one file.', 400, 'missing_file');
    if (entries.length > 10) throw new ApiError('You can upload up to 10 files at a time.', 400, 'too_many_files');
    const saved = [];
    const maxMb = await maxUploadMb();
    for (const f of entries) {
      validateUpload({ name: f.name || 'file', size: f.size, type: f.type }, maxMb);
      const buffer = Buffer.from(await f.arrayBuffer());
      const rec = await saveBuffer({ userId: user.id, name: f.name || 'file', mime: f.type || 'application/octet-stream', buffer, isOutput: false });
      saved.push({ id: rec.id, name: rec.name, size: rec.size, mime: rec.mime, expiresAt: rec.expires_at, downloadUrl: downloadUrl(rec.id, 30) });
    }
    return ok({ files: saved }, 201);
  } catch (e) {
    return fail(e);
  }
}
