import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { requireUser, fail } from '@/lib/server/api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Serves random incompressible bytes for the upload/download speed test. */
export async function GET(req: NextRequest) {
  try {
    await requireUser({ verified: true });
    const mb = Math.min(10, Math.max(1, Number(req.nextUrl.searchParams.get('mb')) || 8));
    const buffer = crypto.randomBytes(mb * 1024 * 1024);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buffer.length),
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (e) {
    return fail(e);
  }
}
