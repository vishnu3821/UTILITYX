import { NextRequest } from 'next/server';
import { requireUser, ok, fail, ApiError, rateLimit } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

interface CacheEntry {
  base: string;
  date: string;
  rates: Record<string, number>;
  fetchedAt: number;
}

const cache: Map<string, CacheEntry> = ((globalThis as unknown as { __uxRates?: Map<string, CacheEntry> }).__uxRates ??= new Map());
const ONE_HOUR = 60 * 60 * 1000;

const SUPPORTED = 'AUD BGN BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR'.split(' ');

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser({ verified: true });
    rateLimit(`rates:${user.id}`, 30, 60 * 1000);
    const url = new URL(req.url);
    const from = (url.searchParams.get('from') || 'USD').toUpperCase();
    const to = (url.searchParams.get('to') || '').toUpperCase();
    if (!SUPPORTED.includes(from)) throw new ApiError(`Currency ${from} is not supported by the rate provider.`, 400, 'unsupported_currency');
    if (to && !SUPPORTED.includes(to)) throw new ApiError(`Currency ${to} is not supported by the rate provider.`, 400, 'unsupported_currency');

    let entry = cache.get(from);
    if (!entry || Date.now() - entry.fetchedAt > ONE_HOUR) {
      try {
        const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(from)}`, {
          signal: AbortSignal.timeout(8000),
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`Rate service responded with ${res.status}`);
        const data = (await res.json()) as { base: string; date: string; rates: Record<string, number> };
        if (!data || !data.rates) throw new Error('Rate service returned an unexpected payload');
        entry = { base: from, date: data.date, rates: { ...data.rates, [from]: 1 }, fetchedAt: Date.now() };
        cache.set(from, entry);
      } catch (e) {
        if (entry) {
          // Serve the cached entry if the provider is temporarily unreachable.
          // It is at most a few hours old and the date is shown in the result note.
        } else {
          throw new ApiError(`Could not fetch exchange rates: ${(e as Error).message}. Try again in a moment.`, 503, 'rate_service_unavailable');
        }
      }
    }
    const e = entry!;
    const rate = to ? e.rates[to] : undefined;
    if (to && (rate === undefined || !Number.isFinite(rate))) throw new ApiError(`No rate is available for ${from} → ${to}.`, 422, 'no_rate');
    return ok({ base: e.base, date: e.date, rate, rates: e.rates });
  } catch (e) {
    return fail(e);
  }
}
