import { NextRequest } from 'next/server';
import { requireUser, ok, fail, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Receives random bytes for the upload speed test and reports how many bytes arrived. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await requireUser({ verified: true });
    const buffer = await req.arrayBuffer();
    return ok({ receivedBytes: buffer.byteLength });
  } catch (e) {
    return fail(e);
  }
}
