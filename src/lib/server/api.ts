import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { getCurrentUser, type AuthUser } from './auth';
import { getSetting } from './db';

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'bad_request') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ success: true, data }, { status });
}

export function fail(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ success: false, error: error.message, code: error.code }, { status: error.status });
  }
  if (error instanceof ZodError) {
    const first = error.issues[0];
    return NextResponse.json(
      { success: false, error: first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input', code: 'validation_error' },
      { status: 422 }
    );
  }
  console.error('[api] unexpected error:', error);
  const message = process.env.NODE_ENV === 'production' ? 'Unexpected server error. Please try again.' : `Unexpected server error: ${(error as Error)?.message || error}`;
  return NextResponse.json({ success: false, error: message, code: 'server_error' }, { status: 500 });
}

export function clientIp(req: Request): string {
  const h = req.headers;
  const fwd = h.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return h.get('x-real-ip') || 'local';
}

export function assertSameOrigin(req: Request): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;
  const origin = req.headers.get('origin');
  if (!origin) return; // Non-browser clients (curl, tests) may omit Origin.
  let originHost = '';
  let originHostname = '';
  try {
    const u = new URL(origin);
    originHost = u.host.toLowerCase();
    originHostname = u.hostname.toLowerCase();
  } catch {
    throw new ApiError('Invalid Origin header.', 403, 'csrf');
  }
  // Browsers tell us directly whether this is a same-origin request. This still works
  // behind a reverse proxy or preview tunnel that rewrites the Host header.
  const site = (req.headers.get('sec-fetch-site') || '').toLowerCase();
  if (site === 'same-origin' || site === 'none') return;
  // Build the list of hosts this server can be reached on.
  const candidates: string[] = [];
  const addHostList = (value: string | null) => {
    if (!value) return;
    for (const part of value.split(',')) {
      const h = part.trim().toLowerCase();
      if (h) candidates.push(h);
    }
  };
  addHostList(req.headers.get('x-forwarded-host'));
  addHostList(req.headers.get('host'));
  for (const key of ['NEXT_PUBLIC_APP_URL', 'APP_URL', 'ALLOWED_ORIGINS']) {
    const raw = process.env[key];
    if (!raw) continue;
    for (const item of raw.split(',')) {
      const t = item.trim();
      if (!t) continue;
      try {
        candidates.push(new URL(t.includes('://') ? t : `http://${t}`).host.toLowerCase());
      } catch {
        /* ignore malformed entries */
      }
    }
  }
  const norm = (h: string) => h.replace(/:(80|443)$/, '');
  const allowed =
    candidates.some((h) => h === originHost || norm(h) === norm(originHost) || h.split(':')[0] === originHostname);
  if (!allowed && site === 'cross-site') {
    throw new ApiError('Cross-site request blocked.', 403, 'csrf');
  }
  // Last resort: compare against the Referer host (also set by the browser, also rewritten only by a proxy).
  if (!allowed) {
    const referer = req.headers.get('referer');
    let refHostname = '';
    try {
      refHostname = referer ? new URL(referer).hostname.toLowerCase() : '';
    } catch {
      refHostname = '';
    }
    if (!refHostname || refHostname !== originHostname) {
      throw new ApiError('Cross-site request blocked.', 403, 'csrf');
    }
  }
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets: Map<string, Bucket> = ((globalThis as unknown as { __uxBuckets?: Map<string, Bucket> }).__uxBuckets ??= new Map());

/** Simple in-memory fixed-window rate limiter. */
export function rateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  if (buckets.size > 20000) buckets.clear();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    const retry = Math.ceil((b.resetAt - now) / 1000);
    throw new ApiError(`Too many requests. Try again in ${retry} seconds.`, 429, 'rate_limited');
  }
}

export function rateLimitRequest(req: Request, scope: string, limit: number, windowMs: number): void {
  rateLimit(`${scope}:${clientIp(req)}`, limit, windowMs);
}

export async function getOptionalUser(): Promise<AuthUser | null> {
  return getCurrentUser();
}

export async function requireUser(opts: { verified?: boolean; admin?: boolean } = {}): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError('You must be logged in to do that.', 401, 'unauthenticated');
  if (user.status !== 'active') throw new ApiError('This account is suspended.', 403, 'suspended');
  if (opts.admin && user.role !== 'admin') throw new ApiError('Administrator access is required.', 403, 'forbidden');
  if (user.role !== 'admin' && (await getSetting('maintenance_mode', 'false')) === 'true') {
    throw new ApiError('UTILITYX is currently in maintenance mode. Please check back shortly.', 503, 'maintenance_mode');
  }
  return user;
}

export function parsePagination(url: URL, defaultLimit = 20, maxLimit = 100): { page: number; limit: number; offset: number } {
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(url.searchParams.get('limit') || String(defaultLimit), 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}
