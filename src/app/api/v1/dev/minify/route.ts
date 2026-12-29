import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireUser, ok, fail, ApiError, assertSameOrigin, rateLimit } from '@/lib/server/api';

export const runtime = 'nodejs';

const schema = z.object({
  type: z.enum(['css', 'js']),
  code: z.string().min(1, 'Paste some code first').max(300000),
  mangle: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser({ verified: true });
    rateLimit(`minify:${user.id}`, 60, 5 * 60 * 1000);
    const body = schema.parse(await req.json());
    const before = Buffer.byteLength(body.code, 'utf8');
    if (body.type === 'css') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mod: any = await import('clean-css');
      const CleanCSS = mod.default || mod;
      const result = new CleanCSS({ level: 1 }).minify(body.code) as unknown as { styles: string; errors?: string[]; warnings?: string[] };
      const errors: string[] = result.errors || [];
      const warnings: string[] = result.warnings || [];
      if (errors.length) throw new ApiError(`CSS error: ${errors[0]}`, 422, 'css_error');
      const out = result.styles;
      return ok({
        output: out,
        beforeBytes: before,
        afterBytes: Buffer.byteLength(out, 'utf8'),
        warnings: warnings.slice(0, 5),
        note: warnings.length ? `${warnings.length} warning(s) — the CSS is still valid.` : 'Minified with clean-css.',
      });
    }
    const terser = await import('terser');
    let result;
    try {
      result = await terser.minify(body.code, {
        compress: true,
        mangle: body.mangle !== false,
        format: { comments: false },
        sourceMap: false,
      });
    } catch (e) {
      throw new ApiError(`JavaScript error: ${(e as Error).message}`, 422, 'js_error');
    }
    if (!result.code) throw new ApiError('Terser could not produce output for this code.', 422, 'js_error');
    return ok({
      output: result.code,
      beforeBytes: before,
      afterBytes: Buffer.byteLength(result.code, 'utf8'),
      warnings: (result as { warnings?: string[] }).warnings?.slice(0, 5) || [],
      note: 'Minified with Terser.',
    });
  } catch (e) {
    return fail(e);
  }
}
