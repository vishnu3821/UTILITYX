import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireUser, ok, fail, ApiError, assertSameOrigin, rateLimit } from '@/lib/server/api';

export const runtime = 'nodejs';
export const maxDuration = 60;

const schema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(8000),
      })
    )
    .min(1)
    .max(30),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const user = await requireUser({ verified: true });
    rateLimit(`chat:${user.id}`, 30, 60 * 60 * 1000);
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new ApiError(
        'The AI chatbot is not connected on this server. Ask the administrator to set OPENAI_API_KEY (and optionally OPENAI_BASE_URL and OPENAI_MODEL) in the server environment.',
        503,
        'ai_not_configured'
      );
    }
    const body = schema.parse(await req.json());
    const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = process.env.OPENAI_MODEL || (base.includes('generativelanguage.googleapis.com') ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini');
    let res: Response;
    try {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content:
                'You are the UTILITYX AI assistant. Provide clean, well-structured, medium-to-detailed explanations with clear section headings, practical examples, and key takeaways. Keep the tone clear and easy to follow, and if you are unsure about something, say so.',
            },
            ...body.messages,
          ],
          temperature: 0.7,
          max_tokens: 1600,
        }),
        signal: AbortSignal.timeout(45000),
      });
    } catch (e) {
      throw new ApiError(`Could not reach the AI provider: ${(e as Error).message}`, 502, 'ai_unreachable');
    }
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        const first = Array.isArray(err) ? err[0] : err;
        detail = first?.error?.message || first?.message || detail;
      } catch {
        /* ignore */
      }
      throw new ApiError(`The AI provider returned an error: ${String(detail).slice(0, 300)}`, 502, 'ai_provider_error');
    }
    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) throw new ApiError('The AI provider returned an empty response.', 502, 'ai_empty');
    return ok({ reply, model: data.model || model });
  } catch (e) {
    return fail(e);
  }
}
