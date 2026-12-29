'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ToolResult } from '@/lib/tools/types';
import { copyToClipboard, downloadBlob } from '@/lib/client/download';

export function CopyButton({ text, label = 'Copy', className = 'btn btn-secondary btn-sm' }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        const ok = await copyToClipboard(text);
        setCopied(ok);
        setTimeout(() => setCopied(false), 1600);
      }}
      aria-live="polite"
    >
      <Icon name={copied ? 'Check' : 'Copy'} size={14} /> {copied ? 'Copied!' : label}
    </button>
  );
}

export function Alert({ type = 'error', children }: { type?: 'error' | 'info' | 'success' | 'warning'; children: React.ReactNode }) {
  const styles = {
    error: 'border-rose-200 bg-rose-50 text-rose-800',
    info: 'border-blue-200 bg-blue-50 text-blue-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
  }[type];
  const icon = { error: 'CircleX', info: 'Info', success: 'CircleCheck', warning: 'Info' }[type];
  return (
    <div className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm leading-relaxed ${styles}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon name={icon} size={17} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  );
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Icon name="Loader2" size={16} className={`animate-spin ${className}`} />;
}

export function downloadResult(download: NonNullable<ToolResult['download']>): void {
  if (download.blob) {
    downloadBlob(download.filename, download.blob);
    return;
  }
  downloadBlob(download.filename, new Blob([download.content ?? ''], { type: download.mime || 'text/plain;charset=utf-8' }));
}

/** Shared result panel for client-side tools. */
export function ResultView({ result, outputLabel = 'Result' }: { result: ToolResult | null; outputLabel?: string }) {
  if (!result) return null;
  if (result.error) {
    return (
      <div className="mt-5 animate-fade-up">
        <Alert type="error">{result.error}</Alert>
      </div>
    );
  }
  const values = result.values?.filter((v) => v.value !== undefined && v.value !== '') || [];
  return (
    <div className="card mt-5 animate-fade-up overflow-hidden" role="status" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-brand-50/80 to-white px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Icon name="CircleCheck" size={17} /></span>
          <div>
            <p className="text-sm font-bold text-ink">{outputLabel}</p>
            <p className="text-[11px] text-muted">Processed in your browser · nothing was uploaded</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {result.text && <CopyButton text={result.text} label={result.textLabel ? 'Copy' : 'Copy'} />}
          {result.download && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadResult(result.download!)}>
              <Icon name="Download" size={14} /> Download {result.download.filename.split('.').pop()?.toUpperCase()}
            </button>
          )}
        </div>
      </div>

      <div className="space-y-5 p-5">
        {values.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {values.map((v, i) => (
              <div key={`${v.label}-${i}`} className={`rounded-2xl border p-4 ${v.primary ? 'border-blue-200 bg-gradient-to-br from-brand-50 to-white sm:col-span-2 lg:col-span-1' : 'border-slate-100 bg-slate-50/60'}`}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{v.label}</p>
                <p className={`mt-1 break-words font-extrabold tracking-tight text-ink ${v.primary ? 'text-2xl' : 'text-lg'}`}>{v.value}</p>
                {v.hint && <p className="mt-1 text-xs leading-relaxed text-muted">{v.hint}</p>}
              </div>
            ))}
          </div>
        )}

        {result.html && (
          <div className="rounded-2xl border border-slate-100 bg-white p-5">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{result.textLabel || 'Preview'}</p>
            <div className="prose-ux" dangerouslySetInnerHTML={{ __html: result.html }} />
          </div>
        )}

        {result.table && result.table.rows.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-slate-100">
            <div className="max-h-80 overflow-auto scrollbar-thin">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    {result.table.columns.map((c) => (
                      <th key={c} className="whitespace-nowrap px-4 py-2.5 font-semibold">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.table.rows.map((row, i) => (
                    <tr key={i} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">
                      {row.map((cell, j) => (
                        <td key={j} className="max-w-[320px] px-4 py-2 align-top text-slate-700 [overflow-wrap:anywhere]">{String(cell)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {result.text && !result.html && (
          <div>
            {result.textLabel && <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{result.textLabel}</p>}
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-[12.5px] leading-relaxed text-slate-800 scrollbar-thin">{result.text}</pre>
          </div>
        )}

        {result.note && (
          <p className="flex items-start gap-2 rounded-2xl bg-blue-50/70 px-4 py-3 text-xs leading-relaxed text-slate-600">
            <Icon name="Info" size={14} className="mt-0.5 shrink-0 text-brand" />
            <span>{result.note}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/** Drag-and-drop zone shared by upload tools. */
export function DropZone({
  onFiles,
  accept,
  multiple = false,
  title = 'Drag & drop files here',
  subtitle = 'or click to browse',
  icon = 'Upload',
  compact = false,
}: {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  title?: string;
  subtitle?: string;
  icon?: string;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const handle = (list: FileList | null) => {
    if (!list || !list.length) return;
    onFiles(Array.from(list));
  };
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        handle(e.dataTransfer.files);
      }}
      className={`group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed text-center transition-all ${drag ? 'border-brand bg-brand-50 scale-[1.01]' : 'border-blue-200 bg-gradient-to-b from-blue-50/50 to-white hover:border-brand/70 hover:bg-brand-50/40'} ${compact ? 'px-4 py-5' : 'px-6 py-10'}`}
      aria-label={title}
    >
      <div className="pointer-events-none absolute inset-0 bg-dots opacity-40" />
      <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark text-white shadow-[0_14px_28px_-12px_rgba(37,99,235,0.8)] transition-transform duration-300 group-hover:-translate-y-1 group-hover:scale-105">
        <Icon name={icon} size={22} />
      </span>
      <p className="relative mt-3 text-sm font-bold text-ink">{title}</p>
      <p className="relative mt-1 text-xs text-muted">{subtitle}</p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          handle(e.target.files);
          e.currentTarget.value = '';
        }}
      />
    </div>
  );
}

/** Animated processing state shown while a job runs. No fake percentage is displayed. */
export function ProcessingPanel({ stage, elapsedMs, variant = 'default' }: { stage: string; elapsedMs: number; variant?: 'pdf' | 'image' | 'media' | 'default' }) {
  return (
    <div className="card mt-5 overflow-hidden p-6" role="status" aria-live="polite">
      <div className="flex items-center gap-4">
        <div className="relative h-16 w-16 shrink-0">
          {variant === 'pdf' && (
            <>
              <span className="absolute inset-0 grid place-items-center rounded-2xl bg-rose-50 text-rose-500"><Icon name="FileText" size={26} /></span>
              <span className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 bg-gradient-to-r from-transparent via-rose-400 to-transparent animate-pulse" />
            </>
          )}
          {variant === 'image' && (
            <span className="absolute inset-0 grid place-items-center overflow-hidden rounded-2xl bg-violet-50 text-violet-500">
              <Icon name="Image" size={26} />
              <span className="scan-overlay top-0" />
            </span>
          )}
          {variant === 'media' && (
            <span className="absolute inset-0 grid place-items-center rounded-2xl bg-sky-50 text-sky-500"><Icon name="Film" size={26} /></span>
          )}
          {variant === 'default' && (
            <span className="absolute inset-0 grid place-items-center rounded-2xl bg-brand-50 text-brand"><Icon name="Loader2" size={26} className="animate-spin" /></span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">{stage}</p>
          <p className="mt-0.5 text-xs text-muted">Elapsed time: {(elapsedMs / 1000).toFixed(1)}s · large files can take a while</p>
          <div className="progress-track progress-indeterminate relative mt-3"><div className="h-full w-full" /></div>
        </div>
      </div>
      {variant === 'media' && (
        <div className="mt-4 flex h-9 items-end gap-1 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 44 }).map((_, i) => (
            <span key={i} className="w-full rounded-t bg-gradient-to-t from-brand/70 to-sky-300" style={{ height: `${30 + Math.abs(Math.sin(i * 0.7)) * 65}%`, animation: `float ${1.2 + (i % 5) * 0.25}s ease-in-out infinite`, animationDelay: `${i * 0.04}s` }} />
          ))}
        </div>
      )}
      {variant === 'pdf' && (
        <div className="relative mt-4 h-16 overflow-hidden rounded-xl border border-rose-100 bg-rose-50/50" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="absolute top-3 h-10 w-8 rounded-md border border-rose-200 bg-white shadow-sm" style={{ left: `calc(50% - 16px + ${(i - 1.5) * 26}px)`, animation: `float 1.8s ease-in-out ${i * 0.18}s infinite` }} />
          ))}
          <span className="scan-overlay top-0" />
        </div>
      )}
    </div>
  );
}

/** Debounced value helper. */
export function useDebounced<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export function useElapsed(active: boolean): number {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!active) {
      setMs(0);
      return;
    }
    const start = Date.now();
    setMs(0);
    const id = setInterval(() => setMs(Date.now() - start), 100);
    return () => clearInterval(id);
  }, [active]);
  return ms;
}
