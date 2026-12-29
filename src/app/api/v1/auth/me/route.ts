import { getOptionalUser, ok, fail } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getOptionalUser();
    return ok({ user });
  } catch (e) {
    return fail(e);
  }
}
