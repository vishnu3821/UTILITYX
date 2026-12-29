import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireUser, ok, fail, ApiError, assertSameOrigin, rateLimit } from '@/lib/server/api';

export const runtime = 'nodejs';

const schema = z.object({
  text: z.string().trim().min(1, 'Enter text to translate').max(500, 'The free translation API accepts up to 500 characters at a time.'),
  source: z.string().min(2).max(8),
  target: z.string().min(2).max(8),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser({ verified: true });
    rateLimit(`translate:${user.id}`, 40, 60 * 60 * 1000);
    const body = schema.parse(await req.json());
    if (body.source === body.target) throw new ApiError('Choose two different languages.', 400, 'same_language');
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(body.text)}&langpair=${encodeURIComponent(body.source + '|' + body.target)}`;
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { Accept: 'application/json' } });
    } catch (e) {
      throw new ApiError(`Could not reach the translation service: ${(e as Error).message}`, 502, 'translate_unreachable');
    }
    if (!res.ok) throw new ApiError(`The translation service returned HTTP ${res.status}. Try again later.`, 502, 'translate_error');
    const data = await res.json();
    const translated: string | undefined = data?.responseData?.translatedText;
    if (!translated) throw new ApiError('The translation service returned no text.', 502, 'translate_empty');
    if (/MYMEMORY WARNING|QUERY LENGTH LIMIT|USED ALL AVAILABLE FREE TRANSLATIONS/i.test(translated) || data?.responseStatus === 429) {
      throw new ApiError('The free translation service quota is used up for now. Try again later or use shorter text.', 429, 'translate_quota');
    }
    return ok({
      translatedText: translated,
      detectedSource: data?.responseData?.detectedLanguage || null,
      match: data?.responseData?.match ?? null,
      note: 'Translated with the free MyMemory API. Machine translation can miss nuance — check important text.',
    });
  } catch (e) {
    return fail(e);
  }
}
