import { NextRequest, NextResponse } from 'next/server';
import { getFileRecord, readFileBuffer, verifyDownloadSignature } from '@/lib/server/files';
import { getOptionalUser, fail, ApiError } from '@/lib/server/api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Files that could execute scripts in the browser are always served as downloads. */
const ACTIVE_TYPES = new Set(['text/html', 'application/xhtml+xml', 'image/svg+xml', 'text/xml', 'application/xml', 'text/javascript', 'application/javascript']);

function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const file = await getFileRecord(id);
    if (!file || file.deleted_at) throw new ApiError('This file does not exist or was already deleted.', 404, 'not_found');
    if (new Date(file.expires_at).getTime() < Date.now()) throw new ApiError('This download link has expired. Temporary files are deleted automatically.', 410, 'expired');
    const token = req.nextUrl.searchParams.get('token');
    let authorised = false;
    if (token) {
      const check = verifyDownloadSignature(id, token);
      if (check.expired) throw new ApiError('This download link has expired. Run the tool again to get a new link.', 410, 'link_expired');
      authorised = check.ok;
    }
    if (!authorised) {
      const user = await getOptionalUser();
      authorised = !!user && (file.user_id === user.id || user.role === 'admin');
    }
    if (!authorised) throw new ApiError('You are not allowed to download this file.', 403, 'forbidden');
    const buffer = await readFileBuffer(file);
    if (!buffer) throw new ApiError('The file is no longer stored on the server.', 410, 'gone');
    const mime = ACTIVE_TYPES.has((file.mime || '').toLowerCase().split(';')[0]) ? 'application/octet-stream' : file.mime || 'application/octet-stream';
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Length': String(buffer.length),
        'Content-Disposition': contentDisposition(file.name),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    return fail(e);
  }
}
