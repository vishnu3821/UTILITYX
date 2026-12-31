'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, CopyButton, ProcessingPanel, Spinner, useElapsed } from './ui';
import { downloadBlob, formatBytes, formatDuration } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

/* ============================ Chatbot ============================ */

interface ChatMsg { role: 'user' | 'assistant'; content: string }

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
    <div className="space-y-2 wrap-break-word">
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

const STUDY_PRESETS = [
  { label: 'Summarize Notes', prefix: 'Summarize these notes into clear bullet points with key definitions:\n\n' },
  { label: 'Explain Simply', prefix: 'Explain this topic in simple words with a real-life example: ' },
  { label: 'Debug My Code', prefix: 'Find the bug in this code, explain why it happens, and show the fixed code:\n\n' },
  { label: 'Quiz Me', prefix: 'Create 5 multiple-choice practice questions with answers on: ' },
] as const;

export function Chatbot({ requiresKey }: { requiresKey?: string }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { record } = useToolRuntime();
  const elapsed = useElapsed(busy);

  const exportNotes = () => {
    if (messages.length === 0) return;
    const md = [
      `# UTILITYX Study Notes`,
      `Exported on ${new Date().toLocaleString()}`,
      '',
      ...messages.map((m) => (m.role === 'user' ? `## Question\n${m.content}` : `### Answer\n${m.content}`)),
    ].join('\n\n');
    downloadBlob(`utilityx-study-notes-${Date.now()}.md`, new Blob([md], { type: 'text/markdown;charset=utf-8' }));
  };

  const applyPreset = (prefix: string) => {
    setInput(prefix);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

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

  const suggestions = ['Explain quantum computing in simple words', 'Write a Python function to reverse a string', 'Give me 5 ideas for a weekend project', 'Draft a polite follow-up email to a client'];

  return (
    <div className="card overflow-hidden p-0">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-linear-to-r from-brand-50/80 to-white px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-linear-to-br from-brand to-brand-dark text-white shadow-sm"><Icon name="Bot" size={18} /></span>
          <div>
            <p className="text-sm font-bold text-ink">UTILITYX Assistant</p>
            <p className="text-[11px] text-muted">Powered by an OpenAI-compatible API · requires a server key</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportNotes} disabled={busy || messages.length === 0}><Icon name="Download" size={14} /> Export .md</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setMessages([]); setNotice(null); }} disabled={busy || messages.length === 0}><Icon name="RotateCcw" size={14} /> New chat</button>
        </div>
      </div>

      <div ref={listRef} className="h-95 space-y-4 overflow-y-auto bg-slate-50/40 p-5 scrollbar-thin" aria-live="polite">
        {messages.length === 0 && !busy && (
          <div className="grid h-full place-items-center text-center">
            <div className="max-w-md">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand shadow-sm"><Icon name="MessageSquareText" size={26} /></span>
              <p className="mt-3 text-base font-bold text-ink">Ask me anything</p>
              <p className="mt-1 text-sm text-muted">Your messages are sent to the AI provider configured on this server. Do not share passwords, API keys or private documents.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {suggestions.map((s) => <button key={s} type="button" className="chip normal-case! hover:border-brand hover:text-brand" onClick={() => void send(s)}>{s}</button>)}
              </div>
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'rounded-br-md bg-linear-to-br from-brand to-brand-dark text-white shadow-sm' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm'}`}>
              {m.role === 'assistant' && (
                <button type="button" className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline" onClick={() => navigator.clipboard?.writeText(m.content).catch(() => {})}><Icon name="Copy" size={11} /> Copy</button>
              )}
              {m.role === 'assistant' ? <FormattedAnswer content={m.content} /> : <p className="whitespace-pre-wrap wrap-break-word">{m.content}</p>}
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
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-400">Study presets:</span>
          {STUDY_PRESETS.map((p) => (
            <button key={p.label} type="button" onClick={() => applyPreset(p.prefix)} disabled={busy} className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-brand hover:bg-brand-50/50 hover:text-brand disabled:opacity-50">
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            className="input min-h-12 flex-1 resize-none"
            rows={1}
            placeholder="Type your message… (Enter to send, Shift+Enter for a new line)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
            disabled={busy}
            maxLength={8000}
            aria-label="Chat message"
          />
          <button type="button" className="btn btn-primary px-4!" onClick={() => void send()} disabled={busy || !input.trim()} aria-label="Send message">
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
        <button type="button" className="btn btn-secondary h-11 px-3!" onClick={swap} aria-label="Swap languages"><Icon name="ArrowLeftRight" size={17} /></button>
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
          <textarea id="tr-text" className="input min-h-47.5" rows={8} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste up to 500 characters…" />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <span className="label">Translation</span>
            {translated && <CopyButton text={translated} />}
          </div>
          <div className={`min-h-47.5 whitespace-pre-wrap wrap-break-word rounded-2xl border p-4 text-[15px] leading-relaxed ${translated ? 'border-blue-200 bg-linear-to-br from-brand-50/60 to-white text-ink' : 'border-slate-200 bg-slate-50/60 text-muted'}`} aria-live="polite">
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
                <button type="button" className="btn btn-secondary px-3!" onClick={() => setSeed(Math.floor(Math.random() * 9999) + 1)} aria-label="Random seed"><Icon name="Shuffle" size={16} /></button>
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
            <canvas ref={canvasRef} width={size} height={size} className={`block h-auto w-75 max-w-full sm:w-85 ${busy ? 'animate-pulse opacity-60' : ''}`} aria-label="Generated artwork" />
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
            <p className="max-w-75 text-center text-xs text-muted">Your artwork preview appears here. Press “Generate artwork” to render and save it.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================ Presentation Maker ============================ */

interface PptxResult { filename: string; size: number; durationMs: number; meta: Record<string, unknown>; note: string; downloadUrl: string }

interface PreviewSlide {
  title: string;
  bullets: string[];
  notes?: string;
  imageUrl?: string;
  align?: 'left' | 'center';
  fontSize?: 'sm' | 'md' | 'lg';
  bold?: boolean;
}

const SLIDE_THEMES = [
  { id: 'corporate-blue', label: 'Corporate Blue', swatch: '#2563EB', bg: 'bg-[#F7FAFF]', slideBg: 'bg-white', text: 'text-[#172554]', body: 'text-slate-700', bar: 'bg-[#2563EB]', border: 'border-blue-200' },
  { id: 'dark-tech', label: 'Dark Tech', swatch: '#38BDF8', bg: 'bg-slate-900', slideBg: 'bg-slate-900', text: 'text-slate-50', body: 'text-slate-300', bar: 'bg-sky-400', border: 'border-slate-700' },
  { id: 'minimal-light', label: 'Minimal Light', swatch: '#18181B', bg: 'bg-zinc-50', slideBg: 'bg-white', text: 'text-zinc-900', body: 'text-zinc-700', bar: 'bg-zinc-900', border: 'border-zinc-200' },
  { id: 'emerald', label: 'Emerald', swatch: '#059669', bg: 'bg-emerald-50/70', slideBg: 'bg-white', text: 'text-emerald-950', body: 'text-slate-700', bar: 'bg-emerald-600', border: 'border-emerald-200' },
] as const;

export function PresentationMaker() {
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('');
  const [slideCount, setSlideCount] = useState(8);
  const [theme, setTheme] = useState<string>('corporate-blue');
  const [includeImages, setIncludeImages] = useState(true);
  const [keyPoints, setKeyPoints] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PptxResult | null>(null);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [editedSlides, setEditedSlides] = useState<PreviewSlide[]>([]);
  const [editingSlide, setEditingSlide] = useState(false);
  const [hasEdits, setHasEdits] = useState(false);
  const [fullPreview, setFullPreview] = useState(false);
  const [clarifyQuestion, setClarifyQuestion] = useState<string | null>(null);
  const [clarification, setClarification] = useState('');
  const [studioId, setStudioId] = useState<string>('latest');
  const elapsed = useElapsed(busy);

  const syncStudio = (slides: PreviewSlide[], resData: PptxResult | null, deckTheme = theme) => {
    if (!resData || slides.length === 0 || typeof window === 'undefined') return;
    const id = studioId === 'latest' ? `deck_${Date.now()}` : studioId;
    if (studioId === 'latest') setStudioId(id);
    try {
      const payload = JSON.stringify({
        id,
        topic: topic.trim(),
        audience: audience.trim(),
        theme: deckTheme,
        includeImages,
        slides,
        downloadUrl: resData.downloadUrl,
        filename: resData.filename,
      });
      localStorage.setItem(`utilityx_pptx_studio_${id}`, payload);
      localStorage.setItem('utilityx_pptx_studio_latest', payload);
    } catch {
      /* ignore */
    }
  };
  const { record } = useToolRuntime();

  useEffect(() => {
    if (!fullPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullPreview(false);
      else if (e.key === 'ArrowRight') setPreviewIdx((i) => Math.min(editedSlides.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setPreviewIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullPreview, editedSlides.length]);

  const run = async (e?: React.FormEvent, customSlides?: PreviewSlide[], clarifyText?: string) => {
    e?.preventDefault();
    setError(null);
    setClarifyQuestion(null);
    if (!customSlides) {
      setResult(null);
      setPreviewIdx(0);
      setEditedSlides([]);
      setEditingSlide(false);
      setHasEdits(false);
    }
    if (!topic.trim()) {
      setError('Enter a presentation topic first.');
      return;
    }
    setBusy(true);
    const started = Date.now();
    try {
      const options: Record<string, string> = {
        topic: topic.trim(),
        audience: audience.trim(),
        slideCount: String(slideCount),
        keyPoints,
        theme,
        includeImages: includeImages ? 'true' : 'false',
      };
      if (clarifyText?.trim()) {
        options.clarification = clarifyText.trim();
      }
      if (customSlides && customSlides.length > 0) {
        options.customSlides = JSON.stringify({ title: topic.trim(), slides: customSlides });
      }
      const res = await fetch('/api/v1/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'ai-presentation-maker', options }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (json.code === 'needs_clarification') {
          setClarifyQuestion(json.error || 'Please clarify what specific subtopics or angle you want covered.');
        } else {
          setError(json.error || `Could not create the presentation (HTTP ${res.status}).`);
          record('Presentation generation failed', 'failed', Date.now() - started);
        }
      } else {
        setResult(json.data);
        const slides = Array.isArray(json.data?.meta?.previewSlides) ? (json.data.meta.previewSlides as PreviewSlide[]) : [];
        setEditedSlides(slides);
        setEditingSlide(false);
        setHasEdits(false);
        syncStudio(slides, json.data, String(json.data?.meta?.theme || theme));
        record(`${json.data.filename} (${json.data.meta?.slides || slideCount} slides)`, 'success', Date.now() - started);
      }
    } catch {
      setError('Network error while creating the presentation. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const updateSlide = (idx: number, patch: Partial<PreviewSlide>) => {
    const next = editedSlides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    setEditedSlides(next);
    setHasEdits(true);
    syncStudio(next, result);
  };

  const toggleBulletBold = (slideIdx: number, bulletIdx: number) => {
    const s = editedSlides[slideIdx];
    if (!s) return;
    const b = s.bullets[bulletIdx] ?? '';
    const isBold = /^\*\*(.+)\*\*$/.test(b.trim());
    const next = isBold ? b.trim().replace(/^\*\*(.+)\*\*$/, '$1') : `**${b.trim()}**`;
    updateSlide(slideIdx, { bullets: s.bullets.map((x, i) => (i === bulletIdx ? next : x)) });
  };

  const moveBullet = (slideIdx: number, bulletIdx: number, dir: -1 | 1) => {
    const s = editedSlides[slideIdx];
    if (!s) return;
    const target = bulletIdx + dir;
    if (target < 0 || target >= s.bullets.length) return;
    const copy = [...s.bullets];
    [copy[bulletIdx], copy[target]] = [copy[target], copy[bulletIdx]];
    updateSlide(slideIdx, { bullets: copy });
  };

  const addSlideAfter = (idx: number) => {
    const blank: PreviewSlide = { title: 'New Slide', bullets: ['Add your first point here', 'Add supporting detail'], align: 'left', fontSize: 'md' };
    setEditedSlides((prev) => [...prev.slice(0, idx + 1), blank, ...prev.slice(idx + 1)]);
    setPreviewIdx(idx + 1);
    setEditingSlide(true);
    setHasEdits(true);
  };

  const deleteSlideAt = (idx: number) => {
    if (editedSlides.length <= 1) return;
    setEditedSlides((prev) => prev.filter((_, i) => i !== idx));
    setPreviewIdx((i) => Math.max(0, Math.min(i, editedSlides.length - 2)));
    setHasEdits(true);
  };

  const renderSlideCard = (s: PreviewSlide, idx: number, total: number, activeTheme: (typeof SLIDE_THEMES)[number], isFullscreen = false) => {
    const sizeCls = s.fontSize === 'sm' ? (isFullscreen ? 'text-sm' : 'text-xs') : s.fontSize === 'lg' ? (isFullscreen ? 'text-xl' : 'text-base') : (isFullscreen ? 'text-base sm:text-lg' : 'text-sm');
    const centered = s.align === 'center';
    return (
      <div className={`relative overflow-hidden rounded-2xl border ${activeTheme.border} ${idx === 0 ? activeTheme.bg : activeTheme.slideBg} ${isFullscreen ? 'aspect-video w-full p-8 sm:p-12 shadow-2xl flex flex-col justify-between' : 'p-6 shadow-sm'}`}>
        <div className={`absolute top-0 left-0 ${idx === 0 ? 'h-full w-2' : 'h-1.5 w-full'} ${activeTheme.bar}`} />
        <div className={`${idx === 0 ? 'pl-3 py-4 my-auto' : 'pt-2'} ${centered ? 'text-center' : ''}`}>
          <p className={`font-extrabold tracking-tight ${isFullscreen ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-xl'} ${activeTheme.text}`}>{s.title}</p>
          <div className={`mt-4 ${s.imageUrl && idx > 0 ? 'grid gap-5 sm:grid-cols-5 sm:items-start' : ''}`}>
            <ul className={`space-y-2.5 ${sizeCls} ${activeTheme.body} ${s.bold ? 'font-bold' : ''} ${s.imageUrl && idx > 0 ? 'sm:col-span-3' : ''}`}>
              {s.bullets.filter((b) => b.trim()).map((b, bIdx) => {
                const isBulletBold = /^\*\*(.+)\*\*$/.test(b.trim());
                const clean = b.trim().replace(/^\*\*(.+)\*\*$/, '$1');
                return (
                  <li key={bIdx} className={`flex items-start gap-2.5 ${centered ? 'justify-center' : ''} ${isBulletBold ? 'font-bold' : ''}`}>
                    {!centered && <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${activeTheme.bar}`} />}
                    <span>{clean}</span>
                  </li>
                );
              })}
            </ul>
            {s.imageUrl && idx > 0 && (
              <div className="overflow-hidden rounded-xl border border-black/10 sm:col-span-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.imageUrl} alt={s.title} className={`${isFullscreen ? 'h-56 sm:h-72' : 'h-40'} w-full object-cover`} />
              </div>
            )}
          </div>
        </div>
        {isFullscreen && (
          <div className="mt-4 flex items-center justify-between text-xs opacity-60">
            <span className={activeTheme.body}>UTILITYX</span>
            <span className={activeTheme.body}>{idx + 1} / {total}</span>
          </div>
        )}
      </div>
    );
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
            <span className="label">Slide theme</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SLIDE_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${theme === t.id ? 'border-brand bg-brand-50/70 text-ink shadow-xs' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
                >
                  <span className="h-4 w-4 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: t.swatch }} />
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="pm-points">Key points (optional, one per line)</label>
            <textarea id="pm-points" className="input" rows={4} placeholder={'Why it matters\nMain technologies\nCosts and benefits\nFuture outlook'} value={keyPoints} onChange={(e) => setKeyPoints(e.target.value)} />
            <p className="mt-1.5 text-xs text-muted">Each key point becomes its own slide. Without key points, a standard structure is generated (overview, background, key ideas, benefits, challenges, conclusion).</p>
          </div>
          <div className="sm:col-span-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
              <input type="checkbox" checked={includeImages} onChange={(e) => setIncludeImages(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand" />
              Include relevant topic images on slides (embedded automatically into .pptx)
            </label>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <Icon name="Presentation" size={16} />} {busy ? 'Building slides…' : 'Create PowerPoint (.pptx)'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setTopic(''); setAudience(''); setSlideCount(8); setTheme('corporate-blue'); setKeyPoints(''); setResult(null); setError(null); setClarifyQuestion(null); setClarification(''); setPreviewIdx(0); setEditedSlides([]); setEditingSlide(false); setHasEdits(false); }} disabled={busy}><Icon name="RotateCcw" size={15} /> Reset</button>
          <span className="text-xs text-muted">Real .pptx file built on the server with PptxGenJS.</span>
        </div>
      </form>
      {busy && <ProcessingPanel stage="Writing slide outline and building the PowerPoint file…" elapsedMs={elapsed} />}
      {!busy && clarifyQuestion && (
        <div className="card mt-4 border-blue-200 bg-blue-50/60 p-5" role="status">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Icon name="HelpCircle" size={18} /></span>
            <div className="flex-1 space-y-3">
              <div>
                <p className="text-sm font-bold text-ink">Quick clarification needed for accurate slides</p>
                <p className="mt-1 text-sm text-slate-700">{clarifyQuestion}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  className="input bg-white flex-1 min-w-56"
                  placeholder="Type your focus, subject, or details…"
                  value={clarification}
                  onChange={(e) => setClarification(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && clarification.trim()) { e.preventDefault(); void run(undefined, undefined, clarification); } }}
                />
                <button type="button" className="btn btn-primary btn-sm" disabled={!clarification.trim()} onClick={() => void run(undefined, undefined, clarification)}>
                  <Icon name="Sparkles" size={14} /> Generate slides
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {!busy && error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      {!busy && result && (
        <div className="card mt-5 animate-fade-up overflow-hidden" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-linear-to-r from-emerald-50/70 to-white px-5 py-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Icon name="CircleCheck" size={18} /></span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{result.filename}</p>
                <p className="text-[11px] text-muted">{String(result.meta?.slides ?? '')} slides · {formatBytes(result.size)} · built in {formatDuration(result.durationMs)} · link valid 60 minutes</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {hasEdits && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void run(undefined, editedSlides)} disabled={busy}>
                  <Icon name="RefreshCw" size={14} /> Rebuild .pptx
                </button>
              )}
              <a href={result.downloadUrl} download={result.filename} className="btn btn-primary btn-sm"><Icon name="Download" size={15} /> Download .pptx</a>
            </div>
          </div>
          <div className="p-5 space-y-4">
            {result.note && <Alert type="info">{result.note}</Alert>}
            {editedSlides.length > 0 && (() => {
              const safeIdx = Math.min(previewIdx, editedSlides.length - 1);
              const currentSlide = editedSlides[safeIdx];
              const activeTheme = SLIDE_THEMES.find((t) => t.id === (result.meta?.theme || theme)) || SLIDE_THEMES[0];
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Slide Preview ({safeIdx + 1} / {editedSlides.length})</p>
                      {hasEdits && <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Edited — click Rebuild .pptx</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={`/presentation-preview?id=${encodeURIComponent(studioId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        <Icon name="ExternalLink" size={13} /> Open Full Preview ↗
                      </a>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFullPreview(true)}>
                        <Icon name="Maximize2" size={13} /> Fullscreen
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingSlide((v) => !v)}>
                        <Icon name={editingSlide ? 'Check' : 'Pencil'} size={13} /> {editingSlide ? 'Done' : 'Edit slide'}
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm px-2.5!" disabled={safeIdx <= 0} onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))} aria-label="Previous slide"><Icon name="ChevronLeft" size={14} /></button>
                      <button type="button" className="btn btn-secondary btn-sm px-2.5!" disabled={safeIdx >= editedSlides.length - 1} onClick={() => setPreviewIdx((i) => Math.min(editedSlides.length - 1, i + 1))} aria-label="Next slide"><Icon name="ChevronRight" size={14} /></button>
                    </div>
                  </div>
                  {editingSlide ? (
                    <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateSlide(safeIdx, { bold: !currentSlide.bold })}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-extrabold transition ${currentSlide.bold ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'}`}
                            title="Bold all slide text"
                          >
                            B
                          </button>
                          <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                            {(['left', 'center'] as const).map((al) => (
                              <button
                                key={al}
                                type="button"
                                onClick={() => updateSlide(safeIdx, { align: al })}
                                className={`px-2.5 py-1 text-xs font-semibold capitalize transition ${(currentSlide.align || 'left') === al ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                              >
                                {al}
                              </button>
                            ))}
                          </div>
                          <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                            {([['sm', 'S'], ['md', 'M'], ['lg', 'L']] as const).map(([val, lbl]) => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => updateSlide(safeIdx, { fontSize: val })}
                                className={`px-2.5 py-1 text-xs font-semibold transition ${(currentSlide.fontSize || 'md') === val ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                                title={`Font size ${lbl}`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => addSlideAfter(safeIdx)}>
                            <Icon name="Plus" size={13} /> Add slide
                          </button>
                          {editedSlides.length > 1 && (
                            <button type="button" className="btn btn-secondary btn-sm text-rose-600!" onClick={() => deleteSlideAt(safeIdx)}>
                              <Icon name="Trash2" size={13} /> Delete
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="label" htmlFor="pm-edit-title">Slide {safeIdx + 1} title</label>
                        <input
                          id="pm-edit-title"
                          className="input bg-white font-semibold"
                          value={currentSlide.title}
                          onChange={(e) => updateSlide(safeIdx, { title: e.target.value })}
                          maxLength={140}
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="label mb-0!">Bullet points</span>
                          <button
                            type="button"
                            className="text-xs font-semibold text-brand hover:underline"
                            onClick={() => updateSlide(safeIdx, { bullets: [...currentSlide.bullets, 'New point'] })}
                          >
                            + Add bullet
                          </button>
                        </div>
                        {currentSlide.bullets.map((b, bIdx) => {
                          const isB = /^\*\*(.+)\*\*$/.test(b.trim());
                          return (
                            <div key={bIdx} className="flex items-center gap-1.5">
                              <input
                                className={`input bg-white text-sm ${isB ? 'font-bold' : ''}`}
                                value={b.replace(/^\*\*(.+)\*\*$/, '$1')}
                                onChange={(e) => {
                                  const val = isB ? `**${e.target.value}**` : e.target.value;
                                  updateSlide(safeIdx, { bullets: currentSlide.bullets.map((x, i) => (i === bIdx ? val : x)) });
                                }}
                                aria-label={`Bullet ${bIdx + 1}`}
                              />
                              <button
                                type="button"
                                onClick={() => toggleBulletBold(safeIdx, bIdx)}
                                className={`h-9 w-9 shrink-0 rounded-xl border text-xs font-extrabold transition ${isB ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'}`}
                                title="Toggle bold"
                              >
                                B
                              </button>
                              <button type="button" disabled={bIdx === 0} onClick={() => moveBullet(safeIdx, bIdx, -1)} className="h-9 w-8 shrink-0 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40" title="Move up"><Icon name="ChevronUp" size={14} className="mx-auto" /></button>
                              <button type="button" disabled={bIdx === currentSlide.bullets.length - 1} onClick={() => moveBullet(safeIdx, bIdx, 1)} className="h-9 w-8 shrink-0 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40" title="Move down"><Icon name="ChevronDown" size={14} className="mx-auto" /></button>
                              <button
                                type="button"
                                onClick={() => updateSlide(safeIdx, { bullets: currentSlide.bullets.filter((_, i) => i !== bIdx) })}
                                className="h-9 w-8 shrink-0 rounded-xl border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                                title="Remove bullet"
                              >
                                <Icon name="X" size={14} className="mx-auto" />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {safeIdx > 0 && (
                        <div>
                          <div className="flex items-center justify-between">
                            <label className="label" htmlFor="pm-edit-img">Slide image URL (optional)</label>
                            {currentSlide.imageUrl && (
                              <button type="button" className="text-xs font-semibold text-rose-600 hover:underline" onClick={() => updateSlide(safeIdx, { imageUrl: '' })}>Remove image</button>
                            )}
                          </div>
                          <input
                            id="pm-edit-img"
                            className="input bg-white text-xs"
                            placeholder="https://... (leave empty for text-only slide)"
                            value={currentSlide.imageUrl || ''}
                            onChange={(e) => updateSlide(safeIdx, { imageUrl: e.target.value })}
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingSlide(false)}>Preview slide</button>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void run(undefined, editedSlides)} disabled={busy}>
                          <Icon name="RefreshCw" size={14} /> Rebuild .pptx with edits
                        </button>
                      </div>
                    </div>
                  ) : (
                    renderSlideCard(currentSlide, safeIdx, editedSlides.length, activeTheme, false)
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {editedSlides.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPreviewIdx(idx)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${safeIdx === idx ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
                      >
                        {idx + 1}. {s.title.slice(0, 22)}{s.title.length > 22 ? '…' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
            <div><CopyButton text={typeof window !== 'undefined' ? `${window.location.origin}${result.downloadUrl}` : result.downloadUrl} label="Copy download link" /></div>
          </div>
        </div>
      )}
      {!busy && result && fullPreview && editedSlides.length > 0 && (() => {
        const safeIdx = Math.min(previewIdx, editedSlides.length - 1);
        const currentSlide = editedSlides[safeIdx];
        const activeTheme = SLIDE_THEMES.find((t) => t.id === (result.meta?.theme || theme)) || SLIDE_THEMES[0];
        return (
          <div className="fixed inset-0 z-100 flex flex-col items-center justify-center overflow-y-auto bg-slate-950/95 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Full presentation preview">
            <div className="mb-4 flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 text-white">
              <div className="flex items-center gap-3">
                <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold">Slide {safeIdx + 1} / {editedSlides.length}</span>
                <span className="hidden text-xs text-slate-300 sm:inline">Use ← / → arrow keys to navigate · Esc to close</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className="btn btn-secondary btn-sm" disabled={safeIdx <= 0} onClick={() => setPreviewIdx((i) => Math.max(0, i - 1))}><Icon name="ChevronLeft" size={14} /> Prev</button>
                <button type="button" className="btn btn-secondary btn-sm" disabled={safeIdx >= editedSlides.length - 1} onClick={() => setPreviewIdx((i) => Math.min(editedSlides.length - 1, i + 1))}>Next <Icon name="ChevronRight" size={14} /></button>
                <a href={result.downloadUrl} download={result.filename} className="btn btn-primary btn-sm"><Icon name="Download" size={14} /> Download .pptx</a>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFullPreview(false)}><Icon name="X" size={14} /> Close</button>
              </div>
            </div>
            <div className="w-full max-w-5xl">
              {renderSlideCard(currentSlide, safeIdx, editedSlides.length, activeTheme, true)}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
