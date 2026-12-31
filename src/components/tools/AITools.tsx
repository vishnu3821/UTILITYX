'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, CopyButton, ProcessingPanel, Spinner, useElapsed } from './ui';
import { downloadBlob, formatBytes, formatDuration } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

/* ============================ Chatbot ============================ */

interface ChatMsg { role: 'user' | 'assistant'; content: string }

export function Chatbot({ requiresKey }: { requiresKey?: string }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { record } = useToolRuntime();
  const elapsed = useElapsed(busy);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  const send = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy) return;
    setNotice(null);
    const next: ChatMsg[] = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setInput('');
    setBusy(true);
    const started = Date.now();
    try {
      const res = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.slice(-20) }),
      });
      let json: { success?: boolean; data?: { reply?: string; model?: string }; error?: string } | null = null;
      try { json = await res.json(); } catch { json = null; }
      if (!res.ok || !json?.success || !json.data?.reply) {
        const message = json?.error || `The AI service returned HTTP ${res.status}.`;
        setNotice({ type: res.status === 503 ? 'info' : 'error', text: message });
        setMessages(messages); // keep the user's question, drop nothing from history
        setInput(text);
        record('Chatbot request failed', 'failed', Date.now() - started);
        return;
      }
      setMessages([...next, { role: 'assistant', content: json.data.reply }]);
      record(`Chatbot reply via ${json.data.model || 'AI model'}`, 'success', Date.now() - started);
    } catch {
      setNotice({ type: 'error', text: 'Network error while contacting the AI service. Check your connection and try again.' });
      setMessages(messages);
      setInput(text);
    } finally {
      setBusy(false);
    }
  };

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('**')) {
      parts.push(<strong key={idx++} className="font-semibold text-ink">{token.slice(2, -2)}</strong>);
    } else {
      parts.push(<code key={idx++} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[12px] text-slate-800">{token.slice(1, -1)}</code>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function FormattedAnswer({ content }: { content: string }) {
  const blocks = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 break-words">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const code = block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
          return (
            <pre key={bIdx} className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
              <code>{code}</code>
            </pre>
          );
        }
        const lines = block.split('\n');
        return (
          <div key={bIdx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1" />;
              const hMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
              if (hMatch) {
                return <p key={lIdx} className="pt-1 font-bold text-ink">{renderInline(hMatch[1])}</p>;
              }
              const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
              if (ulMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                    <span>{renderInline(ulMatch[1])}</span>
                  </div>
                );
              }
              const olMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
              if (olMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="shrink-0 font-semibold text-brand">{olMatch[1]}</span>
                    <span>{renderInline(olMatch[2])}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

  const suggestions = ['Explain quantum computing in simple words', 'Write a Python function to reverse a string', 'Give me 5 ideas for a weekend project', 'Draft a polite follow-up email to a client'];

  return (
    <div className="card overflow-hidden p-0">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-brand-50/80 to-white px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-dark text-white shadow-sm"><Icon name="Bot" size={18} /></span>
          <div>
            <p className="text-sm font-bold text-ink">UTILITYX Assistant</p>
            <p className="text-[11px] text-muted">Powered by an OpenAI-compatible API · requires a server key</p>
          </div>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setMessages([]); setNotice(null); }} disabled={busy || messages.length === 0}><Icon name="RotateCcw" size={14} /> New chat</button>
      </div>

      <div ref={listRef} className="h-[380px] space-y-4 overflow-y-auto bg-slate-50/40 p-5 scrollbar-thin" aria-live="polite">
        {messages.length === 0 && !busy && (
          <div className="grid h-full place-items-center text-center">
            <div className="max-w-md">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand shadow-sm"><Icon name="MessageSquareText" size={26} /></span>
              <p className="mt-3 text-base font-bold text-ink">Ask me anything</p>
              <p className="mt-1 text-sm text-muted">Your messages are sent to the AI provider configured on this server. Do not share passwords, API keys or private documents.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {suggestions.map((s) => <button key={s} type="button" className="chip !normal-case hover:border-brand hover:text-brand" onClick={() => void send(s)}>{s}</button>)}
              </div>
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'rounded-br-md bg-gradient-to-br from-brand to-brand-dark text-white shadow-sm' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm'}`}>
              {m.role === 'assistant' && (
                <button type="button" className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline" onClick={() => navigator.clipboard?.writeText(m.content).catch(() => {})}><Icon name="Copy" size={11} /> Copy</button>
              )}
              {m.role === 'assistant' ? <FormattedAnswer content={m.content} /> : <p className="whitespace-pre-wrap break-words">{m.content}</p>}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-500 shadow-sm">
              <Spinner className="text-brand" /> Thinking… {(elapsed / 1000).toFixed(1)}s
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 bg-white p-4">
        {notice && <div className="mb-3"><Alert type={notice.type}>{notice.text}</Alert></div>}
        <div className="flex items-end gap-2">
          <textarea
            className="input min-h-[48px] flex-1 resize-none"
            rows={1}
            placeholder="Type your message… (Enter to send, Shift+Enter for a new line)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
            disabled={busy}
            maxLength={8000}
            aria-label="Chat message"
          />
          <button type="button" className="btn btn-primary !px-4" onClick={() => void send()} disabled={busy || !input.trim()} aria-label="Send message">
            {busy ? <Spinner /> : <Icon name="Send" size={17} />}
          </button>
        </div>
        <p className="mt-2 text-[11px] text-muted">AI can make mistakes. Check important facts. {requiresKey && <>Server requirement: <code className="rounded bg-slate-100 px-1">{requiresKey}</code> must be set in the server environment.</>}</p>
      </div>
    </div>
  );
}

/* ============================ Translator ============================ */

const LANGS: [string, string][] = [['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['pt', 'Portuguese'], ['nl', 'Dutch'], ['ru', 'Russian'], ['uk', 'Ukrainian'], ['pl', 'Polish'], ['tr', 'Turkish'], ['ar', 'Arabic'], ['hi', 'Hindi'], ['ur', 'Urdu'], ['bn', 'Bengali'], ['ta', 'Tamil'], ['zh-CN', 'Chinese (Simplified)'], ['zh-TW', 'Chinese (Traditional)'], ['ja', 'Japanese'], ['ko', 'Korean'], ['id', 'Indonesian'], ['ms', 'Malay'], ['vi', 'Vietnamese'], ['th', 'Thai'], ['fil', 'Filipino'], ['sw', 'Swahili'], ['fa', 'Persian'], ['he', 'Hebrew'], ['el', 'Greek'], ['sv', 'Swedish'], ['no', 'Norwegian'], ['da', 'Danish'], ['fi', 'Finnish'], ['cs', 'Czech'], ['ro', 'Romanian'], ['hu', 'Hungarian']];

export function Translator() {
  const [text, setText] = useState('');
  const [source, setSource] = useState('en');
  const [target, setTarget] = useState('es');
  const [translated, setTranslated] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { record } = useToolRuntime();

  const translate = async () => {
    setError(null);
    setTranslated('');
    setNote(null);
    if (!text.trim()) {
      setError('Enter some text to translate.');
      return;
    }
    if (source === target) {
      setError('Choose two different languages.');
      return;
    }
    setBusy(true);
    const started = Date.now();
    try {
      const res = await fetch('/api/v1/ai/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.trim(), source, target }) });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || `Translation failed (HTTP ${res.status}).`);
        record('Translation failed', 'failed', Date.now() - started);
      } else {
        setTranslated(json.data.translatedText);
        setNote(json.data.note || null);
        record(`Translated ${source} → ${target} (${text.trim().length} characters)`, 'success', Date.now() - started);
      }
    } catch {
      setError('Network error while translating. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const swap = () => {
    setSource(target);
    setTarget(source);
    if (translated) {
      setText(translated);
      setTranslated(text);
    }
  };

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <div>
          <label className="label" htmlFor="tr-src">From</label>
          <select id="tr-src" className="input" value={source} onChange={(e) => setSource(e.target.value)}>{LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
        </div>
        <button type="button" className="btn btn-secondary h-11 !px-3" onClick={swap} aria-label="Swap languages"><Icon name="ArrowLeftRight" size={17} /></button>
        <div>
          <label className="label" htmlFor="tr-tgt">To</label>
          <select id="tr-tgt" className="input" value={target} onChange={(e) => setTarget(e.target.value)}>{LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <div className="flex items-center justify-between">
            <label className="label" htmlFor="tr-text">Text</label>
            <span className={`text-[11px] font-semibold ${text.length > 500 ? 'text-rose-600' : 'text-muted'}`}>{text.length} / 500 characters</span>
          </div>
          <textarea id="tr-text" className="input min-h-[190px]" rows={8} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste up to 500 characters…" />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <span className="label">Translation</span>
            {translated && <CopyButton text={translated} />}
          </div>
          <div className={`min-h-[190px] whitespace-pre-wrap break-words rounded-2xl border p-4 text-[15px] leading-relaxed ${translated ? 'border-blue-200 bg-gradient-to-br from-brand-50/60 to-white text-ink' : 'border-slate-200 bg-slate-50/60 text-muted'}`} aria-live="polite">
            {busy ? <span className="flex items-center gap-2 text-sm"><Spinner className="text-brand" /> Translating…</span> : translated || 'Translation appears here.'}
          </div>
        </div>
      </div>
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      {note && <div className="mt-3"><Alert type="info">{note}</Alert></div>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={translate} disabled={busy || !text.trim()}>{busy ? <Spinner /> : <Icon name="Languages" size={16} />} {busy ? 'Translating…' : 'Translate'}</button>
        <button type="button" className="btn btn-secondary" onClick={() => { setText(''); setTranslated(''); setError(null); setNote(null); }} disabled={busy}><Icon name="RotateCcw" size={15} /> Clear</button>
        {translated && <button type="button" className="btn btn-secondary" onClick={() => downloadBlob('translation.txt', new Blob([translated + '\n'], { type: 'text/plain;charset=utf-8' }))}><Icon name="Download" size={15} /> Download .txt</button>}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted">Uses the free MyMemory translation API from the UTILITYX server (no key needed). MyMemory limits each request to 500 characters and has a daily free quota shared by all users; if the quota is reached the tool tells you instead of showing a broken result. For longer text, translate in parts.</p>
    </div>
  );
}

/* ============================ Procedural Image Generator ============================ */

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ART_STYLES: Record<string, { label: string; hues: number[]; bg: [number, number, number] }> = {
  aurora: { label: 'Aurora waves', hues: [205, 250, 170, 300], bg: [8, 15, 45] },
  sunset: { label: 'Warm sunset', hues: [10, 30, 340, 45], bg: [30, 10, 35] },
  neon: { label: 'Neon city', hues: [300, 190, 265, 330], bg: [6, 6, 20] },
  ocean: { label: 'Deep ocean', hues: [195, 215, 235, 180], bg: [4, 20, 40] },
  forest: { label: 'Forest light', hues: [120, 160, 85, 190], bg: [6, 26, 20] },
  mono: { label: 'Monochrome', hues: [220], bg: [12, 16, 28] },
};

export function ImageGenerator() {
  const [prompt, setPrompt] = useState('futuristic city floating above the clouds at night');
  const [style, setStyle] = useState('aurora');
  const [seed, setSeed] = useState(1);
  const [size, setSize] = useState(768);
  const [busy, setBusy] = useState(false);
  const [rendered, setRendered] = useState<{ prompt: string; seed: number; style: string; size: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { record } = useToolRuntime();

  const art = useMemo(() => {
    const p = prompt.trim();
    if (!p) return null;
    const hash = hashString(`${p.toLowerCase()}|${style}|${seed}`);
    const rng = mulberry32(hash);
    const def = ART_STYLES[style] || ART_STYLES.aurora;
    const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${((h % 360) + 360) % 360}, ${s}%, ${l}%, ${a})`;
    return { hash, rng, def, hsl };
  }, [prompt, style, seed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !art) return;
    const { rng, def, hsl } = art;
    const S = size;
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d')!;
    // Background
    ctx.fillStyle = `rgb(${def.bg[0]}, ${def.bg[1]}, ${def.bg[2]})`;
    ctx.fillRect(0, 0, S, S);
    const bgGrad = ctx.createRadialGradient(S * (0.3 + rng() * 0.4), S * (0.3 + rng() * 0.4), 0, S / 2, S / 2, S * 0.8);
    bgGrad.addColorStop(0, hsl(def.hues[0], 70, 28, 0.75));
    bgGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, S, S);

    // Big flowing ribbons (aurora-like)
    ctx.globalCompositeOperation = 'lighter';
    const ribbons = 5 + Math.floor(rng() * 4);
    for (let i = 0; i < ribbons; i++) {
      const hue = def.hues[Math.floor(rng() * def.hues.length)];
      const y0 = S * (0.15 + rng() * 0.7);
      const amp = S * (0.08 + rng() * 0.22);
      const freq = 1 + rng() * 2.5;
      const phase = rng() * Math.PI * 2;
      const width = S * (0.05 + rng() * 0.14);
      const grad = ctx.createLinearGradient(0, y0 - width, 0, y0 + width);
      grad.addColorStop(0, hsl(hue, 95, 60, 0));
      grad.addColorStop(0.5, hsl(hue, 95, 62, 0.34 + rng() * 0.2));
      grad.addColorStop(1, hsl(hue, 95, 60, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, y0 + amp * Math.sin(phase));
      for (let x = 0; x <= S; x += S / 24) {
        const t = x / S;
        const y = y0 + amp * Math.sin(phase + t * Math.PI * 2 * freq) + amp * 0.4 * Math.sin(phase * 2 + t * Math.PI * 5);
        ctx.lineTo(x, y - width);
      }
      for (let x = S; x >= 0; x -= S / 24) {
        const t = x / S;
        const y = y0 + amp * Math.sin(phase + t * Math.PI * 2 * freq) + amp * 0.4 * Math.sin(phase * 2 + t * Math.PI * 5);
        ctx.lineTo(x, y + width);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';

    // Orbiting rings
    const cx = S * (0.3 + rng() * 0.4);
    const cy = S * (0.3 + rng() * 0.4);
    const rings = 3 + Math.floor(rng() * 4);
    for (let i = 0; i < rings; i++) {
      const r = S * (0.1 + rng() * 0.36);
      ctx.beginPath();
      ctx.arc(cx, cy, r, rng() * Math.PI * 2, Math.PI * (1 + rng() * 1.4));
      ctx.strokeStyle = hsl(def.hues[Math.floor(rng() * def.hues.length)], 90, 72, 0.22 + rng() * 0.3);
      ctx.lineWidth = S * (0.002 + rng() * 0.008);
      ctx.stroke();
    }

    // Glowing orb
    const orbR = S * (0.05 + rng() * 0.08);
    const orbHue = def.hues[Math.floor(rng() * def.hues.length)];
    const orb = ctx.createRadialGradient(cx, cy, 0, cx, cy, orbR * 3.2);
    orb.addColorStop(0, hsl(orbHue, 100, 88, 0.95));
    orb.addColorStop(0.22, hsl(orbHue, 100, 68, 0.7));
    orb.addColorStop(1, hsl(orbHue, 100, 55, 0));
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR * 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Particles
    const particles = 160 + Math.floor(rng() * 160);
    for (let i = 0; i < particles; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const r = rng() * (S * 0.0035) + 0.4;
      const hue = def.hues[Math.floor(rng() * def.hues.length)];
      ctx.beginPath();
      ctx.fillStyle = hsl(hue, 90, 78 + rng() * 18, 0.25 + rng() * 0.65);
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle vignette
    const vig = ctx.createRadialGradient(S / 2, S / 2, S * 0.35, S / 2, S / 2, S * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, S, S);
  }, [art, size]);

  const generate = () => {
    if (!prompt.trim()) return;
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setRendered({ prompt: prompt.trim(), seed, style, size });
      record(`Artwork “${prompt.trim().slice(0, 48)}” (seed ${seed}, 768×768)`, 'success');
    }, 450);
  };

  const current = useMemo(() => ({ hash: art?.hash ?? 0, swatch: art ? [art.hsl(art.def.hues[0], 80, 55), art.hsl(art.def.hues[1] ?? art.def.hues[0], 80, 60), art.hsl(art.def.hues[2] ?? art.def.hues[0], 80, 50)] : [] }), [art]);

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="ig-prompt">Describe your artwork</label>
            <textarea id="ig-prompt" className="input" rows={3} maxLength={300} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g. calm ocean at sunrise with glowing waves" />
            <p className="mt-1 text-right text-xs text-muted">{prompt.length} / 300</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="ig-style">Style</label>
              <select id="ig-style" className="input" value={style} onChange={(e) => setStyle(e.target.value)}>
                {Object.entries(ART_STYLES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="ig-seed">Variation seed <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">#{seed}</span></label>
              <div className="flex gap-2">
                <input id="ig-seed" type="number" className="input" min={1} max={9999} value={seed} onChange={(e) => setSeed(Math.max(1, Math.min(9999, Number(e.target.value) || 1)))} />
                <button type="button" className="btn btn-secondary !px-3" onClick={() => setSeed(Math.floor(Math.random() * 9999) + 1)} aria-label="Random seed"><Icon name="Shuffle" size={16} /></button>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" onClick={generate} disabled={busy || !prompt.trim()}>{busy ? <Spinner /> : <Icon name="Sparkles" size={16} />} {busy ? 'Rendering…' : 'Generate artwork'}</button>
            {current.swatch.length > 0 && (
              <span className="flex items-center gap-1.5 text-xs text-muted">
                Palette:
                {current.swatch.map((c, i) => <span key={i} className="h-5 w-5 rounded-full border border-white shadow" style={{ background: c }} />)}
              </span>
            )}
          </div>
          <Alert type="info">
            <strong>Honest note:</strong> this tool creates deterministic generative art on a canvas from your prompt (the words pick colors, waves and particles through a hash). It is <strong>not</strong> a diffusion model like DALL·E or Stable Diffusion — no AI image service is connected. The same prompt + style + seed always gives the same picture. For real AI images, set <code className="rounded bg-white/60 px-1">OPENAI_API_KEY</code> and use it from the AI Chatbot or connect an image API.
          </Alert>
        </div>

        <div className="flex flex-col items-center gap-3">
          <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-[0_24px_60px_-30px_rgba(23,37,84,0.5)]">
            <canvas ref={canvasRef} width={size} height={size} className={`block h-auto w-[300px] max-w-full sm:w-[340px] ${busy ? 'animate-pulse opacity-60' : ''}`} aria-label="Generated artwork" />
            {busy && (
              <div className="absolute inset-0 grid place-items-center bg-slate-900/30 backdrop-blur-[2px]">
                <span className="flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-brand shadow"><Spinner /> Composing shapes…</span>
              </div>
            )}
          </div>
          {rendered ? (
            <>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => canvasRef.current?.toBlob((b) => { if (b) downloadBlob(`utilityx-art-${rendered.seed}.png`, b); }, 'image/png')}><Icon name="Download" size={14} /> Download PNG (768×768)</button>
              </div>
              <p className="max-w-[320px] text-center text-[11px] text-muted">“{rendered.prompt}” · {ART_STYLES[rendered.style]?.label} · seed {rendered.seed} · hash {current.hash.toString(16).slice(0, 8)}</p>
            </>
          ) : (
            <p className="max-w-[300px] text-center text-xs text-muted">Your artwork preview appears here. Press “Generate artwork” to render and save it.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================ Presentation Maker ============================ */

interface PptxResult { filename: string; size: number; durationMs: number; meta: Record<string, unknown>; note: string; downloadUrl: string }

export function PresentationMaker() {
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('');
  const [slideCount, setSlideCount] = useState(8);
  const [keyPoints, setKeyPoints] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PptxResult | null>(null);
  const elapsed = useElapsed(busy);
  const { record } = useToolRuntime();

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setResult(null);
    if (!topic.trim()) {
      setError('Enter a presentation topic first.');
      return;
    }
    setBusy(true);
    const started = Date.now();
    try {
      const res = await fetch('/api/v1/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'ai-presentation-maker', options: { topic: topic.trim(), audience: audience.trim(), slideCount: String(slideCount), keyPoints } }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || `Could not create the presentation (HTTP ${res.status}).`);
        record('Presentation generation failed', 'failed', Date.now() - started);
      } else {
        setResult(json.data);
        record(`${json.data.filename} (${json.data.meta?.slides || slideCount} slides)`, 'success', Date.now() - started);
      }
    } catch {
      setError('Network error while creating the presentation. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <form onSubmit={run} className="card p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="pm-topic">Presentation topic</label>
            <input id="pm-topic" className="input" placeholder="Introduction to Renewable Energy" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={140} />
          </div>
          <div>
            <label className="label" htmlFor="pm-aud">Audience</label>
            <input id="pm-aud" className="input" placeholder="High-school students / investors / team" value={audience} onChange={(e) => setAudience(e.target.value)} maxLength={100} />
          </div>
          <div>
            <label className="label" htmlFor="pm-count">Number of slides <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{slideCount}</span></label>
            <input id="pm-count" type="range" min={3} max={20} value={slideCount} onChange={(e) => setSlideCount(Number(e.target.value))} className="mt-2 w-full" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="pm-points">Key points (optional, one per line)</label>
            <textarea id="pm-points" className="input" rows={4} placeholder={'Why it matters\nMain technologies\nCosts and benefits\nFuture outlook'} value={keyPoints} onChange={(e) => setKeyPoints(e.target.value)} />
            <p className="mt-1.5 text-xs text-muted">Each key point becomes its own slide. Without key points, a standard structure is generated (overview, background, key ideas, benefits, challenges, conclusion).</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <Icon name="Presentation" size={16} />} {busy ? 'Building slides…' : 'Create PowerPoint (.pptx)'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setTopic(''); setAudience(''); setSlideCount(8); setKeyPoints(''); setResult(null); setError(null); }} disabled={busy}><Icon name="RotateCcw" size={15} /> Reset</button>
          <span className="text-xs text-muted">Real .pptx file built on the server with PptxGenJS.</span>
        </div>
      </form>
      {busy && <ProcessingPanel stage="Writing slide outline and building the PowerPoint file…" elapsedMs={elapsed} />}
      {!busy && error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      {!busy && result && (
        <div className="card mt-5 animate-fade-up overflow-hidden" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 to-white px-5 py-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Icon name="CircleCheck" size={18} /></span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{result.filename}</p>
                <p className="text-[11px] text-muted">{String(result.meta?.slides ?? '')} slides · {formatBytes(result.size)} · built in {formatDuration(result.durationMs)} · link valid 60 minutes</p>
              </div>
            </div>
            <a href={result.downloadUrl} download={result.filename} className="btn btn-primary btn-sm"><Icon name="Download" size={15} /> Download .pptx</a>
          </div>
          <div className="p-5">
            {result.note && <Alert type="info">{result.note}</Alert>}
            <div className="mt-3"><CopyButton text={typeof window !== 'undefined' ? `${window.location.origin}${result.downloadUrl}` : result.downloadUrl} label="Copy download link" /></div>
          </div>
        </div>
      )}
    </div>
  );
}
