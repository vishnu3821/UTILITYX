import { ApiError } from '../api';
import { type Processor, type ProcessorFile, type ProcessorResult } from './pdf';
import { PDF_OPS } from './pdfops';
import { MEDIA_OPS } from './media';
import { OFFICE_OPS } from './office';
import { buildOutline, splitSentences, type Slide } from '@/lib/tools/writing';

interface AISlide extends Slide {
  imageQuery?: string;
}

interface AIDeckResult {
  title: string;
  slides: AISlide[];
  needsClarification?: boolean;
  clarificationQuestion?: string;
}

async function generateSlidesWithGoogleSearch(
  apiKey: string,
  model: string,
  topic: string,
  audience: string,
  slideCount: number,
  keyPoints: string,
  clarification?: string
): Promise<AIDeckResult | null> {
  try {
    const prompt = [
      `Search the web for accurate, up-to-date facts about "${topic}" and create a ${slideCount}-slide presentation for ${audience || 'a general audience'}.`,
      keyPoints ? `Required key points:\n${keyPoints}` : '',
      clarification ? `User clarification: ${clarification}` : '',
      'Return valid JSON only (no markdown fences): {"title":"...","needsClarification":false,"clarificationQuestion":"","slides":[{"title":"...","bullets":["...","...","..."],"imageQuery":"MainSubject + 1-2 specific keywords","notes":"..."}]}.',
      'IMPORTANT: Every slide "imageQuery" MUST include the main subject/topic name (e.g. "Pawan Kalyan Tholi Prema", not generic "cinema debut"). If the topic is too vague/ambiguous to research accurately without more context (and no key points/clarification were given), set "needsClarification":true and write a short "clarificationQuestion". Otherwise set "needsClarification":false and write 3-5 accurate, factual bullets per slide.',
    ].filter(Boolean).join('\n');

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        tools: [{ google_search: {} }],
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3 },
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const raw = (json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/, '')
      .trim();
    if (!raw) return null;
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    const parsed = JSON.parse(raw.slice(start, end + 1)) as { title?: string; needsClarification?: boolean; clarificationQuestion?: string; slides?: AISlide[] };
    if (parsed.needsClarification && parsed.clarificationQuestion && !clarification) {
      return { title: topic, slides: [], needsClarification: true, clarificationQuestion: String(parsed.clarificationQuestion) };
    }
    if (!Array.isArray(parsed.slides) || parsed.slides.length < 2) return null;
    return {
      title: String(parsed.title || topic),
      slides: parsed.slides.slice(0, slideCount).map((s) => ({
        title: String(s.title || topic),
        bullets: Array.isArray(s.bullets) ? s.bullets.map(String).filter(Boolean).slice(0, 6) : [],
        notes: s.notes ? String(s.notes) : undefined,
        imageQuery: s.imageQuery ? String(s.imageQuery) : undefined,
      })),
    };
  } catch {
    return null;
  }
}

async function generateSlidesWithAI(topic: string, audience: string, slideCount: number, keyPoints: string, clarification?: string, webContext?: string): Promise<AIDeckResult | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || (base.includes('generativelanguage.googleapis.com') ? 'gemini-3.5-flash-lite' : 'gpt-4o-mini');

  if (base.includes('generativelanguage.googleapis.com')) {
    const grounded = await generateSlidesWithGoogleSearch(apiKey, model, topic, audience, slideCount, keyPoints, clarification);
    if (grounded) return grounded;
  }

  const payload = JSON.stringify({
    model,
    temperature: 0.35,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You create accurate, well-researched presentation decks. Return valid JSON only: {"title":"...","needsClarification":false,"clarificationQuestion":"","slides":[{"title":"...","bullets":["...","...","..."],"imageQuery":"MainSubject + 1-2 specific keywords","notes":"..."}]}. IMPORTANT: Every "imageQuery" MUST include the main subject/topic name (never generic words alone). If the topic is too vague, ambiguous, or an unclear acronym without enough context to give accurate facts (and no key points/clarification were provided), set "needsClarification":true and write a short, helpful "clarificationQuestion". Otherwise set "needsClarification":false and write 3-5 accurate, factual, topic-specific bullets per slide.',
      },
      {
        role: 'user',
        content: `Create a ${slideCount}-slide presentation on "${topic}" for ${audience || 'a general audience'}.${keyPoints ? `\nInclude these key points:\n${keyPoints}` : ''}${clarification ? `\nUser clarification: ${clarification}` : ''}${webContext ? `\n\nReference facts from web search:\n${webContext}` : ''}`,
      },
    ],
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(25000),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: payload,
      });
      if (res.status === 503 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      if (!res.ok) return null;
      const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const raw = (json.choices?.[0]?.message?.content || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { title?: string; needsClarification?: boolean; clarificationQuestion?: string; slides?: AISlide[] };
      if (parsed.needsClarification && parsed.clarificationQuestion && !clarification) {
        return { title: topic, slides: [], needsClarification: true, clarificationQuestion: String(parsed.clarificationQuestion) };
      }
      if (!Array.isArray(parsed.slides) || parsed.slides.length < 2) return null;
      return {
        title: String(parsed.title || topic),
        slides: parsed.slides.slice(0, slideCount).map((s) => ({
          title: String(s.title || topic),
          bullets: Array.isArray(s.bullets) ? s.bullets.map(String).filter(Boolean).slice(0, 6) : [],
          notes: s.notes ? String(s.notes) : undefined,
          imageQuery: s.imageQuery ? String(s.imageQuery) : undefined,
        })),
      };
    } catch {
      if (attempt === 1) return null;
    }
  }
  return null;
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

function isGoodImageUrl(u: string): boolean {
  return /\.(jpe?g|png)(\?|$)/i.test(u) && !/\.svg\.png(\?|$)/i.test(u) && !/logo|icon|flag|commons-logo|wiki|ambox|padlock|question_book|symbol/i.test(u);
}

async function searchWikiImageUrls(query: string, limit = 6, topicKeywords: string[] = []): Promise<string[]> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${limit}&prop=pageimages&piprop=thumbnail&pithumbsize=640&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'UTILITYX/1.0' } });
    if (!res.ok) return [];
    const json = (await res.json()) as { query?: { pages?: Record<string, { title?: string; thumbnail?: { source?: string } }> } };
    const pages = Object.values(json.query?.pages || {});
    const filtered = pages.filter((p) => {
      const img = p.thumbnail?.source || '';
      if (!isGoodImageUrl(img)) return false;
      if (topicKeywords.length === 0) return true;
      const pageTitle = (p.title || '').toLowerCase();
      return topicKeywords.some((k) => pageTitle.includes(k));
    });
    return Array.from(new Set(filtered.map((p) => p.thumbnail!.source!)));
  } catch {
    return [];
  }
}

async function searchWikiArticleImages(topic: string, limit = 8): Promise<string[]> {
  try {
    const sUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&srlimit=1&format=json`;
    const sRes = await fetch(sUrl, { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'UTILITYX/1.0' } });
    if (!sRes.ok) return [];
    const sJson = (await sRes.json()) as { query?: { search?: { title: string }[] } };
    const mainTitle = sJson.query?.search?.[0]?.title;
    if (!mainTitle) return [];

    const imgUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(mainTitle)}&prop=images&imlimit=25&format=json`;
    const iRes = await fetch(imgUrl, { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'UTILITYX/1.0' } });
    if (!iRes.ok) return [];
    const iJson = (await iRes.json()) as { query?: { pages?: Record<string, { images?: { title: string }[] }> } };
    const fileTitles = Object.values(iJson.query?.pages || {})
      .flatMap((p) => p.images || [])
      .map((im) => im.title)
      .filter((t) => /\.(jpe?g|png)$/i.test(t) && !/logo|icon|flag|commons|wiki|ambox|padlock|symbol|signature/i.test(t))
      .slice(0, limit);
    if (fileTitles.length === 0) return [];

    const infoUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(fileTitles.join('|'))}&prop=imageinfo&iiprop=url&iiurlwidth=640&format=json`;
    const infoRes = await fetch(infoUrl, { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'UTILITYX/1.0' } });
    if (!infoRes.ok) return [];
    const infoJson = (await infoRes.json()) as { query?: { pages?: Record<string, { imageinfo?: { thumburl?: string; url?: string }[] }> } };
    const urls = Object.values(infoJson.query?.pages || {})
      .map((p) => p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url || '')
      .filter((u) => isGoodImageUrl(u));
    return Array.from(new Set(urls));
  } catch {
    return [];
  }
}

async function fetchImageAsDataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3500), headers: { 'User-Agent': 'UTILITYX/1.0' } });
    if (!res.ok) return null;
    const mime = res.headers.get('content-type') || 'image/jpeg';
    if (!/^image\/(jpeg|jpg|png|gif)/i.test(mime)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 2 * 1024 * 1024) return null;
    return `data:${mime.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

/** Build a real PowerPoint file from AI or topic-grounded slide content. */
const presentation: Processor = async (_files, options) => {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const topic = (options.topic || '').trim();
  if (!topic) throw new ApiError('Enter a presentation topic.', 400, 'missing_topic');
  const audience = (options.audience || '').trim() || 'a general audience';
  const slideCount = Math.min(20, Math.max(3, Math.round(Number(options.slideCount) || 8)));
  const keyPoints = (options.keyPoints || '').trim();

  interface RichSlide extends Slide {
    imageUrl?: string;
    imageQuery?: string;
    align?: 'left' | 'center';
    fontSize?: 'sm' | 'md' | 'lg';
    bold?: boolean;
  }
  const clarification = (options.clarification || '').trim();
  let deck: { title: string; slides: RichSlide[] } | null = null;
  let usedSource = 'topic outline';

  if (options.customSlides) {
    try {
      const parsed = JSON.parse(options.customSlides) as { title?: string; slides?: RichSlide[] };
      if (Array.isArray(parsed.slides) && parsed.slides.length >= 1) {
        deck = {
          title: String(parsed.title || topic),
          slides: parsed.slides.slice(0, 20).map((s) => ({
            title: String(s.title || topic),
            bullets: Array.isArray(s.bullets) ? s.bullets.map(String).filter(Boolean).slice(0, 8) : [],
            notes: s.notes ? String(s.notes) : undefined,
            imageUrl: typeof s.imageUrl === 'string' ? s.imageUrl : undefined,
            align: s.align === 'center' ? 'center' : 'left',
            fontSize: s.fontSize === 'sm' || s.fontSize === 'lg' ? s.fontSize : 'md',
            bold: !!s.bold,
          })),
        };
        usedSource = 'edited slides';
      }
    } catch {
      /* fall back to normal generation */
    }
  }

  if (!deck) {
    const webFacts = await searchWikiSentences(clarification ? `${topic} ${clarification}` : topic, 3);
    const webContext = webFacts.slice(0, 10).join('\n');
    const aiDeck = await generateSlidesWithAI(topic, audience, slideCount, keyPoints, clarification, webContext);
    if (aiDeck?.needsClarification) {
      throw new ApiError(aiDeck.clarificationQuestion || 'Please clarify what specific subtopics or angle you want covered.', 400, 'needs_clarification');
    }
    if (aiDeck) {
      deck = { title: aiDeck.title, slides: aiDeck.slides };
      usedSource = 'AI + web search';
    }
  }

  if (!deck) {
    deck = buildOutline(options);
    const middleTitles = deck.slides.slice(1, -2).map((s) => s.title);
    const facts = await fetchTopicFacts(topic, middleTitles);
    if (facts.length === 0 && !keyPoints && !clarification && extractKeywords(topic).length < 2) {
      throw new ApiError(`"${topic}" is a bit too brief to gather accurate facts. Please add a few details or key points about what you want covered.`, 400, 'needs_clarification');
    }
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

const PPTX_THEMES: Record<string, { accent: string; titleBg: string; slideBg: string; heading: string; body: string; muted: string }> = {
  'corporate-blue': { accent: '2563EB', titleBg: 'F7FAFF', slideBg: 'FFFFFF', heading: '172554', body: '334155', muted: '64748B' },
  'dark-tech': { accent: '38BDF8', titleBg: '0F172A', slideBg: '0F172A', heading: 'F8FAFC', body: 'CBD5E1', muted: '94A3B8' },
  'minimal-light': { accent: '18181B', titleBg: 'FAFAFA', slideBg: 'FFFFFF', heading: '18181B', body: '3F3F46', muted: '71717A' },
  emerald: { accent: '059669', titleBg: 'ECFDF5', slideBg: 'FFFFFF', heading: '064E3B', body: '334155', muted: '64748B' },
};

  const { title, slides } = deck;
  const includeImages = options.includeImages !== 'false';
  const slideImages: (string | undefined)[] = Array(slides.length).fill(undefined);
  const slideImageData: (string | null)[] = Array(slides.length).fill(null);

  if (includeImages && slides.length > 1) {
    const isCustom = Boolean(options.customSlides);
    const targetIndices = slides.map((_, idx) => idx).filter((idx) => idx > 0 && idx < slides.length - 1);
    const urlForSlide = new Map<number, string>();

    if (isCustom) {
      targetIndices.forEach((sIdx) => {
        const u = slides[sIdx]?.imageUrl;
        if (u) urlForSlide.set(sIdx, u);
      });
    } else {
      // Search strictly within topic-matched pages & main article images so unrelated photos never appear.
      const topicKeys = Array.from(new Set([...extractKeywords(topic), ...extractKeywords(title)])).filter((k) => k.length >= 3);
      const usedUrls = new Set<string>();
      const [articleImages, topicFallback, perSlideQueries] = await Promise.all([
        searchWikiArticleImages(title || topic, 10),
        searchWikiImageUrls(title || topic, 8, topicKeys),
        Promise.all(
          targetIndices.map(async (sIdx) => {
            const s = slides[sIdx];
            const rawQ = (s.imageQuery || s.title).trim();
            const q = topicKeys.some((k) => rawQ.toLowerCase().includes(k)) ? rawQ : `${title || topic} ${rawQ}`;
            const urls = await searchWikiImageUrls(q, 5, topicKeys);
            return { sIdx, urls };
          })
        ),
      ]);
      const fallbackPool = Array.from(new Set([...articleImages, ...topicFallback]));
      for (const { sIdx, urls } of perSlideQueries) {
        const pick = urls.find((u) => !usedUrls.has(u)) || fallbackPool.find((u) => !usedUrls.has(u));
        if (pick) {
          usedUrls.add(pick);
          urlForSlide.set(sIdx, pick);
        }
      }
    }

    if (urlForSlide.size > 0) {
      const uniqueUrls = Array.from(new Set(urlForSlide.values()));
      const dataMap = new Map<string, string | null>();
      await Promise.all(uniqueUrls.map(async (u) => { dataMap.set(u, await fetchImageAsDataUri(u)); }));
      for (const [sIdx, u] of urlForSlide.entries()) {
        const d = dataMap.get(u) || null;
        if (d) {
          slideImages[sIdx] = u;
          slideImageData[sIdx] = d;
        }
      }
    }
  }

  const themeId = options.theme && PPTX_THEMES[options.theme] ? options.theme : 'corporate-blue';
  const th = PPTX_THEMES[themeId];
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'UTILITYX';
  pptx.title = title;

  // Title slide
  const first = pptx.addSlide();
  first.background = { color: th.titleBg };
  first.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.35, h: 5.63, fill: { color: th.accent } });
  first.addText(title, { x: 0.8, y: 1.5, w: 8.6, h: 1.4, fontSize: 38, bold: true, color: th.heading, fontFace: 'Arial' });
  first.addText(slides[0].bullets.join('  ·  '), { x: 0.8, y: 3.0, w: 8.6, h: 1.2, fontSize: 16, color: th.muted, fontFace: 'Arial' });

  for (let i = 1; i < slides.length; i++) {
    const s = slides[i];
    const imgData = slideImageData[i];
    const slide = pptx.addSlide();
    slide.background = { color: th.slideBg };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.16, fill: { color: th.accent } });
    const align = s.align === 'center' ? 'center' : 'left';
    const fontSize = s.fontSize === 'sm' ? 13 : s.fontSize === 'lg' ? 18 : 15;
    slide.addText(s.title, { x: 0.6, y: 0.45, w: 8.8, h: 0.8, fontSize: 26, bold: true, color: th.heading, fontFace: 'Arial', align });
    const runs = s.bullets.flatMap((b) => {
      const clean = b.replace(/^\*\*(.+)\*\*$/, '$1');
      const isBold = Boolean(s.bold) || /^\*\*.+\*\*$/.test(b.trim());
      return [{ text: clean, options: { bullet: true, breakLine: true, paraSpaceAfter: 8, bold: isBold } }];
    });
    slide.addText(
      runs,
      { x: 0.8, y: 1.45, w: imgData ? 5.0 : 8.4, h: 3.6, fontSize, color: th.body, fontFace: 'Arial', valign: 'top', align }
    );
    if (imgData) {
      slide.addImage({ data: imgData, x: 6.1, y: 1.45, w: 3.3, h: 3.15, sizing: { type: 'cover', w: 3.3, h: 3.15 } });
    }
    if (s.notes) slide.addNotes(s.notes);
    slide.addText(`UTILITYX · ${i + 1} / ${slides.length}`, { x: 7.2, y: 5.15, w: 2.3, h: 0.3, fontSize: 10, color: th.muted, align: 'right', fontFace: 'Arial' });
  }

  const data = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
  return {
    buffer,
    filename: `${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'presentation'}.pptx`,
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    meta: {
      slides: slides.length,
      source: usedSource,
      theme: themeId,
      previewSlides: slides.map((s, idx) => ({ ...s, imageUrl: slideImages[idx] })),
    },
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
