import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireUser, ok, fail, assertSameOrigin } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

const schema = z.object({
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().max(1000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await requireUser({ admin: true });
    const data = schema.parse(await req.json());
    const seed = [data.title, data.body].filter(Boolean).join(' — ').trim();
    if (!seed) {
      return ok({
        title: 'New Updates Now Live on UTILITYX',
        body: 'We have rolled out new improvements and tools on UTILITYX to make your workflow faster and easier. Try them out today and share your feedback!',
      });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey) {
      const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
      const model = process.env.OPENAI_MODEL || (base.includes('generativelanguage.googleapis.com') ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini');
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          signal: AbortSignal.timeout(15000),
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model,
            temperature: 0.5,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  'You write official, friendly product announcement emails and notifications for UTILITYX (an all-in-one online tools platform). Turn the admin\'s short note into valid JSON only: {"title":"concise polished title under 70 chars","body":"2-3 clear, engaging sentences explaining the update, its benefit to users, and inviting them to try it and share feedback."}',
              },
              { role: 'user', content: `Short admin note: ${seed}` },
            ],
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
          const raw = (json.choices?.[0]?.message?.content || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
          const parsed = JSON.parse(raw) as { title?: string; body?: string };
          if (parsed.title && parsed.body) {
            return ok({ title: String(parsed.title).slice(0, 120), body: String(parsed.body).slice(0, 2000) });
          }
        }
      } catch {
        /* fall back to clean template */
      }
    }

    const cleanTitle = data.title?.trim() || 'New Update on UTILITYX';
    return ok({
      title: cleanTitle,
      body: `We are excited to share a new update on UTILITYX: ${seed}. Visit the platform to try it out right away, and let us know your feedback so we can keep improving your experience!`,
    });
  } catch (e) {
    return fail(e);
  }
}
