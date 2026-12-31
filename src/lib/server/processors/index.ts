import { ApiError } from '../api';
import { type Processor, type ProcessorFile, type ProcessorResult } from './pdf';
import { PDF_OPS } from './pdfops';
import { MEDIA_OPS } from './media';
import { OFFICE_OPS } from './office';
import { buildOutline, splitSentences, type Slide } from '@/lib/tools/writing';

async function generateSlidesWithAI(topic: string, audience: string, slideCount: number, keyPoints: string): Promise<{ title: string; slides: Slide[] } | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || (base.includes('generativelanguage.googleapis.com') ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini');
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You create clear, accurate presentation decks. Return valid JSON only: {"title":"...","slides":[{"title":"...","bullets":["...","...","..."],"notes":"..."}]}. Every slide must have 3-5 concise, informative, topic-specific bullets with real facts and explanations (never generic placeholders).',
          },
          {
            role: 'user',
            content: `Create a ${slideCount}-slide presentation on "${topic}" for ${audience || 'a general audience'}.${keyPoints ? `\nInclude these key points:\n${keyPoints}` : ''}`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = json.choices?.[0]?.message?.content;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { title?: string; slides?: Slide[] };
    if (!Array.isArray(parsed.slides) || parsed.slides.length < 2) return null;
    return {
      title: String(parsed.title || topic),
      slides: parsed.slides.slice(0, slideCount).map((s) => ({
        title: String(s.title || topic),
        bullets: Array.isArray(s.bullets) ? s.bullets.map(String).filter(Boolean).slice(0, 6) : [],
        notes: s.notes ? String(s.notes) : undefined,
      })),
    };
  } catch {
    return null;
  }
}

const QUESTION_WORDS = new Set(['will', 'how', 'why', 'what', 'when', 'where', 'who', 'which', 'does', 'do', 'did', 'can', 'could', 'should', 'would', 'is', 'are', 'the', 'a', 'an', 'in', 'on', 'of', 'for', 'to', 'and', 'or']);

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !QUESTION_WORDS.has(w));
}

async function searchWikiSentences(query: string, limit = 3): Promise<string[]> {
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${limit}&format=json`;
    const sRes = await fetch(searchUrl, { signal: AbortSignal.timeout(4500), headers: { 'User-Agent': 'UTILITYX/1.0' } });
    if (!sRes.ok) return [];
    const sJson = (await sRes.json()) as { query?: { search?: { title: string }[] } };
    const titles = (sJson.query?.search || []).map((r) => r.title).slice(0, limit);
    if (!titles.length) return [];

    const extractUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exchars=12000&titles=${encodeURIComponent(titles.join('|'))}&format=json`;
    const eRes = await fetch(extractUrl, { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'UTILITYX/1.0' } });
    if (!eRes.ok) return [];
    const eJson = (await eRes.json()) as { query?: { pages?: Record<string, { extract?: string }> } };
    const pages = Object.values(eJson.query?.pages || {});
    const sentences: string[] = [];
    for (const p of pages) {
      if (!p.extract) continue;
      // Strip Wikipedia section headings like "== History =="
      const cleaned = p.extract.replace(/==+[^=]+==+/g, ' ');
      for (const s of splitSentences(cleaned)) {
        if (s.length >= 40 && s.length <= 220 && !/^(See also|References|External links|Further reading)/i.test(s)) {
          sentences.push(s);
        }
      }
    }
    return sentences;
  } catch {
    return [];
  }
}

async function fetchTopicFacts(topic: string, slideTitles: string[]): Promise<string[]> {
  const keywords = extractKeywords(topic);
  const queries = [topic];
  if (keywords.length >= 2) queries.push(keywords.join(' '));
  if (keywords.length >= 3) queries.push(keywords.slice(0, 2).join(' '));

  const pool: string[] = [];
  const seen = new Set<string>();
  const addAll = (items: string[]) => {
    for (const s of items) {
      const k = s.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        pool.push(s);
      }
    }
  };

  for (const q of queries) {
    addAll(await searchWikiSentences(q, 3));
    if (pool.length >= 24) break;
  }

  // Also fetch targeted sentences for up to 3 custom slide headings when available.
  const customQueries = slideTitles.slice(0, 3).map((t) => `${keywords.slice(0, 2).join(' ')} ${extractKeywords(t).slice(0, 2).join(' ')}`.trim()).filter(Boolean);
  if (customQueries.length) {
    const extra = await Promise.all(customQueries.map((q) => searchWikiSentences(q, 2)));
    for (const list of extra) addAll(list);
  }

  return pool;
}

function pickRelevantSentences(slideTitle: string, topic: string, pool: string[], used: Set<string>, count = 3): string[] {
  const targetWords = new Set([...extractKeywords(slideTitle), ...extractKeywords(topic)]);
  const candidates = pool
    .filter((s) => !used.has(s))
    .map((s) => {
      const ws = extractKeywords(s);
      const overlap = ws.filter((w) => targetWords.has(w)).length;
      return { s, score: overlap + (s.length >= 60 && s.length <= 180 ? 0.5 : 0) };
    })
    .sort((a, b) => b.score - a.score);

  const picked = candidates.slice(0, count).map((c) => c.s);
  for (const p of picked) used.add(p);
  return picked;
}

/** Build a real PowerPoint file from AI or topic-grounded slide content. */
const presentation: Processor = async (_files, options) => {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const topic = (options.topic || '').trim();
  if (!topic) throw new ApiError('Enter a presentation topic.', 400, 'missing_topic');
  const audience = (options.audience || '').trim() || 'a general audience';
  const slideCount = Math.min(20, Math.max(3, Math.round(Number(options.slideCount) || 8)));
  const keyPoints = (options.keyPoints || '').trim();

  let deck = await generateSlidesWithAI(topic, audience, slideCount, keyPoints);
  let usedSource = deck ? 'AI model' : 'topic outline';

  if (!deck) {
    deck = buildOutline(options);
    const middleTitles = deck.slides.slice(1, -2).map((s) => s.title);
    const facts = await fetchTopicFacts(topic, middleTitles);
    if (facts.length > 0) {
      usedSource = 'Wikipedia knowledge base';
      const used = new Set<string>();
      for (let i = 1; i < deck.slides.length - 2; i++) {
        const s = deck.slides[i];
        const picked = pickRelevantSentences(s.title, topic, facts, used, 3);
        if (picked.length > 0) {
          s.bullets = picked;
          s.notes = picked.join(' ');
        }
      }
      // Also enrich Key Takeaways if it has generic bullets and we still have unused facts.
      const takeaways = deck.slides[deck.slides.length - 2];
      if (takeaways && takeaways.title === 'Key Takeaways' && !keyPoints) {
        const summaryPick = pickRelevantSentences(topic, topic, facts, used, 3);
        if (summaryPick.length > 0) takeaways.bullets = summaryPick;
      }
    }
  }

  const { title, slides } = deck;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'UTILITYX';
  pptx.title = title;
  const blue = '2563EB';
  const dark = '172554';
  const slate = '64748B';

  // Title slide
  const first = pptx.addSlide();
  first.background = { color: 'F7FAFF' };
  first.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.35, h: 5.63, fill: { color: blue } });
  first.addText(title, { x: 0.8, y: 1.5, w: 8.6, h: 1.4, fontSize: 38, bold: true, color: dark, fontFace: 'Arial' });
  first.addText(slides[0].bullets.join('  ·  '), { x: 0.8, y: 3.0, w: 8.6, h: 1.2, fontSize: 16, color: slate, fontFace: 'Arial' });

  for (let i = 1; i < slides.length; i++) {
    const s = slides[i];
    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.16, fill: { color: blue } });
    slide.addText(s.title, { x: 0.6, y: 0.45, w: 8.8, h: 0.8, fontSize: 26, bold: true, color: dark, fontFace: 'Arial' });
    slide.addText(
      s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true, paraSpaceAfter: 8 } })),
      { x: 0.8, y: 1.45, w: 8.4, h: 3.6, fontSize: 15, color: '334155', fontFace: 'Arial', valign: 'top' }
    );
    if (s.notes) slide.addNotes(s.notes);
    slide.addText(`UTILITYX · ${i + 1} / ${slides.length}`, { x: 7.2, y: 5.15, w: 2.3, h: 0.3, fontSize: 10, color: slate, align: 'right', fontFace: 'Arial' });
  }

  const data = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
  return {
    buffer,
    filename: `${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'presentation'}.pptx`,
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    meta: { slides: slides.length, source: usedSource },
    note: `${slides.length} slides created (${usedSource}). Open the file in PowerPoint, Google Slides, or Keynote.`,
  };
};

export const PROCESSORS: Record<string, Processor> = {
  ...PDF_OPS,
  ...MEDIA_OPS,
  ...OFFICE_OPS,
  'ai:pptx': presentation,
};

export async function runProcessor(op: string, files: ProcessorFile[], options: Record<string, string>): Promise<ProcessorResult> {
  const proc = PROCESSORS[op];
  if (!proc) throw new ApiError(`No processor is registered for "${op}".`, 400, 'unknown_processor');
  return proc(files, options);
}

export type { ProcessorFile, ProcessorResult };
