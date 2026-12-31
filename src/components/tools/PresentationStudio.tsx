'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, Spinner } from './ui';

export interface StudioSlide {
  title: string;
  bullets: string[];
  notes?: string;
  imageUrl?: string;
  align?: 'left' | 'center';
  fontSize?: 'sm' | 'md' | 'lg';
  bold?: boolean;
}

export interface StudioDeck {
  id: string;
  topic: string;
  audience: string;
  theme: string;
  includeImages: boolean;
  slides: StudioSlide[];
  downloadUrl: string;
  filename: string;
}

const STUDIO_THEMES = [
  { id: 'corporate-blue', label: 'Corporate Blue', swatch: '#2563EB', bg: 'bg-[#F7FAFF]', slideBg: 'bg-white', text: 'text-[#172554]', body: 'text-slate-700', bar: 'bg-[#2563EB]', border: 'border-blue-200' },
  { id: 'dark-tech', label: 'Dark Tech', swatch: '#38BDF8', bg: 'bg-slate-900', slideBg: 'bg-slate-900', text: 'text-slate-50', body: 'text-slate-300', bar: 'bg-sky-400', border: 'border-slate-700' },
  { id: 'minimal-light', label: 'Minimal Light', swatch: '#18181B', bg: 'bg-zinc-50', slideBg: 'bg-white', text: 'text-zinc-900', body: 'text-zinc-700', bar: 'bg-zinc-900', border: 'border-zinc-200' },
  { id: 'emerald', label: 'Emerald', swatch: '#059669', bg: 'bg-emerald-50/70', slideBg: 'bg-white', text: 'text-emerald-950', body: 'text-slate-700', bar: 'bg-emerald-600', border: 'border-emerald-200' },
] as const;

export function PresentationStudio() {
  const params = useSearchParams();
  const deckId = params.get('id') || 'latest';
  const [deck, setDeck] = useState<StudioDeck | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [idx, setIdx] = useState(0);
  const [presentMode, setPresentMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`utilityx_pptx_studio_${deckId}`) || localStorage.getItem('utilityx_pptx_studio_latest');
      if (raw) setDeck(JSON.parse(raw) as StudioDeck);
    } catch {
      /* ignore */
    } finally {
      setLoaded(true);
    }
  }, [deckId]);

  useEffect(() => {
    if (!presentMode || !deck) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresentMode(false);
      else if (e.key === 'ArrowRight') setIdx((i) => Math.min(deck.slides.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presentMode, deck]);

  if (!loaded) {
    return (
      <div className="container-page py-16">
        <div className="card flex items-center justify-center gap-2 p-12 text-sm text-muted"><Spinner /> Loading Presentation Studio…</div>
      </div>
    );
  }

  if (!deck || deck.slides.length === 0) {
    return (
      <div className="container-page py-16">
        <div className="mx-auto max-w-lg card p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand"><Icon name="Presentation" size={26} /></span>
          <h1 className="mt-4 text-xl font-extrabold text-ink">No presentation loaded</h1>
          <p className="mt-2 text-sm text-muted">Generate a presentation in AI Presentation Maker first, then click &ldquo;Open Full Preview &amp; Editor&rdquo;.</p>
          <Link href="/tools/ai-presentation-maker" className="btn btn-primary btn-sm mt-5"><Icon name="ArrowRight" size={14} /> Open Presentation Maker</Link>
        </div>
      </div>
    );
  }

  const safeIdx = Math.min(idx, deck.slides.length - 1);
  const current = deck.slides[safeIdx];
  const activeTheme = STUDIO_THEMES.find((t) => t.id === deck.theme) || STUDIO_THEMES[0];

  const persist = (next: StudioDeck, markDirty = true) => {
    setDeck(next);
    if (markDirty) setDirty(true);
    try {
      const json = JSON.stringify(next);
      localStorage.setItem(`utilityx_pptx_studio_${next.id}`, json);
      localStorage.setItem('utilityx_pptx_studio_latest', json);
    } catch {
      /* ignore */
    }
  };

  const updateSlide = (patch: Partial<StudioSlide>) => {
    persist({
      ...deck,
      slides: deck.slides.map((s, i) => (i === safeIdx ? { ...s, ...patch } : s)),
    });
  };

  const toggleBulletBold = (bIdx: number) => {
    const b = current.bullets[bIdx] ?? '';
    const isB = /^\*\*(.+)\*\*$/.test(b.trim());
    const next = isB ? b.trim().replace(/^\*\*(.+)\*\*$/, '$1') : `**${b.trim()}**`;
    updateSlide({ bullets: current.bullets.map((x, i) => (i === bIdx ? next : x)) });
  };

  const moveBullet = (bIdx: number, dir: -1 | 1) => {
    const target = bIdx + dir;
    if (target < 0 || target >= current.bullets.length) return;
    const copy = [...current.bullets];
    [copy[bIdx], copy[target]] = [copy[target], copy[bIdx]];
    updateSlide({ bullets: copy });
  };

  const addSlide = () => {
    const blank: StudioSlide = { title: 'New Slide', bullets: ['Add your main point', 'Add supporting detail'], align: 'left', fontSize: 'md' };
    persist({
      ...deck,
      slides: [...deck.slides.slice(0, safeIdx + 1), blank, ...deck.slides.slice(safeIdx + 1)],
    });
    setIdx(safeIdx + 1);
  };

  const duplicateSlide = () => {
    const copy: StudioSlide = { ...current, bullets: [...current.bullets] };
    persist({
      ...deck,
      slides: [...deck.slides.slice(0, safeIdx + 1), copy, ...deck.slides.slice(safeIdx + 1)],
    });
    setIdx(safeIdx + 1);
  };

  const deleteSlide = () => {
    if (deck.slides.length <= 1) return;
    persist({
      ...deck,
      slides: deck.slides.filter((_, i) => i !== safeIdx),
    });
    setIdx(Math.max(0, Math.min(safeIdx, deck.slides.length - 2)));
  };

  const rebuildAndDownload = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tool: 'ai-presentation-maker',
          options: {
            topic: deck.topic,
            audience: deck.audience,
            slideCount: String(deck.slides.length),
            theme: deck.theme,
            includeImages: deck.includeImages ? 'true' : 'false',
            customSlides: JSON.stringify({ title: deck.topic, slides: deck.slides }),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || `Could not rebuild presentation (HTTP ${res.status}).`);
        return;
      }
      const updated: StudioDeck = { ...deck, downloadUrl: json.data.downloadUrl, filename: json.data.filename };
      persist(updated, false);
      setDirty(false);
      const a = document.createElement('a');
      a.href = json.data.downloadUrl;
      a.download = json.data.filename;
      a.click();
    } catch {
      setError('Network error while rebuilding .pptx. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const renderCanvas = (fullscreen = false) => {
    const sizeCls = current.fontSize === 'sm' ? (fullscreen ? 'text-sm' : 'text-xs') : current.fontSize === 'lg' ? (fullscreen ? 'text-xl' : 'text-base') : (fullscreen ? 'text-base sm:text-lg' : 'text-sm');
    const centered = current.align === 'center';
    return (
      <div className={`relative overflow-hidden rounded-2xl border ${activeTheme.border} ${safeIdx === 0 ? activeTheme.bg : activeTheme.slideBg} ${fullscreen ? 'aspect-video w-full p-8 sm:p-12 shadow-2xl flex flex-col justify-between' : 'aspect-video w-full p-6 sm:p-10 shadow-md flex flex-col justify-between'}`}>
        <div className={`absolute top-0 left-0 ${safeIdx === 0 ? 'h-full w-2.5' : 'h-2 w-full'} ${activeTheme.bar}`} />
        <div className={`${safeIdx === 0 ? 'pl-4 my-auto' : 'pt-2'} ${centered ? 'text-center' : ''}`}>
          <p className={`font-extrabold tracking-tight ${fullscreen ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-2xl'} ${activeTheme.text}`}>{current.title}</p>
          <div className={`mt-4 ${current.imageUrl && safeIdx > 0 ? 'grid gap-5 sm:grid-cols-5 sm:items-start' : ''}`}>
            <ul className={`space-y-2.5 ${sizeCls} ${activeTheme.body} ${current.bold ? 'font-bold' : ''} ${current.imageUrl && safeIdx > 0 ? 'sm:col-span-3' : ''}`}>
              {current.bullets.filter((b) => b.trim()).map((b, bIdx) => {
                const isB = /^\*\*(.+)\*\*$/.test(b.trim());
                const clean = b.trim().replace(/^\*\*(.+)\*\*$/, '$1');
                return (
                  <li key={bIdx} className={`flex items-start gap-2.5 ${centered ? 'justify-center' : ''} ${isB ? 'font-bold' : ''}`}>
                    {!centered && <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${activeTheme.bar}`} />}
                    <span>{clean}</span>
                  </li>
                );
              })}
            </ul>
            {current.imageUrl && safeIdx > 0 && (
              <div className="overflow-hidden rounded-xl border border-black/10 sm:col-span-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={current.imageUrl} alt={current.title} className={`${fullscreen ? 'h-56 sm:h-72' : 'h-44 sm:h-52'} w-full object-cover`} />
              </div>
            )}
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs opacity-60">
          <span className={activeTheme.body}>UTILITYX</span>
          <span className={activeTheme.body}>{safeIdx + 1} / {deck.slides.length}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="container-page py-6 space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link href="/tools/ai-presentation-maker" className="text-xs font-semibold text-brand hover:underline">← Back to Presentation Maker</Link>
            {dirty && <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Unsaved edits</span>}
          </div>
          <h1 className="mt-1 truncate text-lg font-extrabold text-ink">{deck.topic}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPresentMode(true)}>
            <Icon name="Maximize2" size={14} /> Present
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void rebuildAndDownload()} disabled={busy}>
            {busy ? <Spinner /> : <Icon name="Download" size={14} />} {dirty ? 'Rebuild & Download .pptx' : 'Download .pptx'}
          </button>
        </div>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      {/* PowerPoint Formatting Ribbon */}
      <div className="card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="input w-auto! py-1.5! text-xs font-semibold"
            value={deck.theme}
            onChange={(e) => persist({ ...deck, theme: e.target.value })}
            aria-label="Presentation theme"
          >
            {STUDIO_THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <button
            type="button"
            onClick={() => updateSlide({ bold: !current.bold })}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition ${current.bold ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'}`}
            title="Bold all slide bullets"
          >
            B
          </button>
          <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white">
            {(['left', 'center'] as const).map((al) => (
              <button
                key={al}
                type="button"
                onClick={() => updateSlide({ align: al })}
                className={`px-2.5 py-1.5 text-xs font-semibold capitalize transition ${(current.align || 'left') === al ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-100'}`}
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
                onClick={() => updateSlide({ fontSize: val })}
                className={`px-2.5 py-1.5 text-xs font-semibold transition ${(current.fontSize || 'md') === val ? 'bg-brand text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                title={`Text size ${lbl}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className="btn btn-secondary btn-sm" onClick={addSlide}><Icon name="Plus" size={13} /> Add slide</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={duplicateSlide}><Icon name="Copy" size={13} /> Duplicate</button>
          {deck.slides.length > 1 && (
            <button type="button" className="btn btn-secondary btn-sm text-rose-600!" onClick={deleteSlide}><Icon name="Trash2" size={13} /> Delete</button>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Slide List Sidebar */}
        <aside className="space-y-2 lg:col-span-3">
          {deck.slides.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIdx(i)}
              className={`w-full rounded-xl border p-3 text-left transition ${safeIdx === i ? 'border-brand bg-brand-50/70 shadow-xs' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Slide {i + 1}</p>
              <p className="mt-0.5 truncate text-xs font-bold text-ink">{s.title}</p>
            </button>
          ))}
        </aside>

        {/* Live 16:9 Canvas + Clean Inline Editor */}
        <div className="space-y-5 lg:col-span-9">
          {renderCanvas(false)}

          <div className="card space-y-4 p-5">
            <div>
              <label className="label" htmlFor="studio-title">Slide {safeIdx + 1} title</label>
              <input id="studio-title" className="input font-semibold" value={current.title} onChange={(e) => updateSlide({ title: e.target.value })} maxLength={140} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="label mb-0!">Bullet points</span>
                <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => updateSlide({ bullets: [...current.bullets, 'New point'] })}>
                  + Add bullet
                </button>
              </div>
              {current.bullets.map((b, bIdx) => {
                const isB = /^\*\*(.+)\*\*$/.test(b.trim());
                return (
                  <div key={bIdx} className="flex items-center gap-1.5">
                    <input
                      className={`input text-sm ${isB ? 'font-bold' : ''}`}
                      value={b.replace(/^\*\*(.+)\*\*$/, '$1')}
                      onChange={(e) => {
                        const val = isB ? `**${e.target.value}**` : e.target.value;
                        updateSlide({ bullets: current.bullets.map((x, i) => (i === bIdx ? val : x)) });
                      }}
                      aria-label={`Bullet ${bIdx + 1}`}
                    />
                    <button
                      type="button"
                      onClick={() => toggleBulletBold(bIdx)}
                      className={`h-9 w-9 shrink-0 rounded-xl border text-xs font-extrabold transition ${isB ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'}`}
                      title="Toggle bold"
                    >
                      B
                    </button>
                    <button type="button" disabled={bIdx === 0} onClick={() => moveBullet(bIdx, -1)} className="h-9 w-8 shrink-0 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40" title="Move up"><Icon name="ChevronUp" size={14} className="mx-auto" /></button>
                    <button type="button" disabled={bIdx === current.bullets.length - 1} onClick={() => moveBullet(bIdx, 1)} className="h-9 w-8 shrink-0 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40" title="Move down"><Icon name="ChevronDown" size={14} className="mx-auto" /></button>
                    <button type="button" onClick={() => updateSlide({ bullets: current.bullets.filter((_, i) => i !== bIdx) })} className="h-9 w-8 shrink-0 rounded-xl border border-slate-200 bg-white text-rose-600 hover:bg-rose-50" title="Remove bullet"><Icon name="X" size={14} className="mx-auto" /></button>
                  </div>
                );
              })}
            </div>

            {safeIdx > 0 && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="label" htmlFor="studio-img">Slide image URL (optional)</label>
                  {current.imageUrl && (
                    <button type="button" className="text-xs font-semibold text-rose-600 hover:underline" onClick={() => updateSlide({ imageUrl: '' })}>Remove image</button>
                  )}
                </div>
                <input id="studio-img" className="input text-xs" placeholder="https://... (leave empty for text-only slide)" value={current.imageUrl || ''} onChange={(e) => updateSlide({ imageUrl: e.target.value })} />
              </div>
            )}
          </div>
        </div>
      </div>

      {presentMode && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/95 p-4 sm:p-8" role="dialog" aria-modal="true" aria-label="Presentation mode">
          <div className="mb-4 flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 text-white">
            <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold">Slide {safeIdx + 1} / {deck.slides.length} · ← / → keys · Esc to exit</span>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-secondary btn-sm" disabled={safeIdx <= 0} onClick={() => setIdx((i) => Math.max(0, i - 1))}><Icon name="ChevronLeft" size={14} /> Prev</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={safeIdx >= deck.slides.length - 1} onClick={() => setIdx((i) => Math.min(deck.slides.length - 1, i + 1))}>Next <Icon name="ChevronRight" size={14} /></button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPresentMode(false)}><Icon name="X" size={14} /> Exit</button>
            </div>
          </div>
          <div className="w-full max-w-5xl">{renderCanvas(true)}</div>
        </div>
      )}
    </div>
  );
}
