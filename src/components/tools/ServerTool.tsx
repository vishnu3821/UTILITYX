'use client';

import { useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ToolDef } from '@/lib/tools/types';
import { FieldsForm, initialValues, type FieldValues } from './Fields';
import { Alert, CopyButton, DropZone, ProcessingPanel, useElapsed } from './ui';
import { formatBytes, formatDuration } from '@/lib/client/download';
import { canRunInBrowser, runBrowserProcessor } from '@/lib/client/pdfClient';
import { canRunMediaInBrowser, runMediaBrowserProcessor } from '@/lib/client/mediaClient';
import { useToolRuntime } from './runtime';

interface ServerResult {
  jobId: string;
  filename: string;
  mime: string;
  size: number;
  inputBytes: number;
  durationMs: number;
  meta: Record<string, unknown>;
  note: string;
  table: { columns: string[]; rows: (string | number)[][] } | null;
  downloadUrl: string;
  expiresAt: string;
}

const META_LABELS: Record<string, string> = {
  pages: 'Pages',
  files: 'Files',
  rows: 'Rows',
  columns: 'Columns',
  beforeBytes: 'Size before',
  afterBytes: 'Size after',
  savedBytes: 'Bytes saved',
  duration: 'Duration',
  start: 'Start',
  end: 'End',
  dpi: 'DPI',
  engine: 'Engine',
  crf: 'CRF quality',
  scale: 'Resolution',
  bitrate: 'Bitrate (kbps)',
  format: 'Format',
  angle: 'Angle',
  rotatedPages: 'Rotated pages',
  images: 'Images',
  slides: 'Slides',
  skipped: 'Skipped entries',
  zipBytes: 'ZIP size',
  uncompressedBytes: 'Original size',
  sheet: 'Sheet',
  rowsExtracted: 'Rows extracted',
};

function variantFor(category: string): 'pdf' | 'image' | 'media' | 'default' {
  if (category === 'pdf') return 'pdf';
  if (category === 'image') return 'image';
  if (category === 'media') return 'media';
  return 'default';
}

export default function ServerTool({ tool }: { tool: ToolDef }) {
  const fields = tool.fields || [];
  const needsFile = (tool.op || tool.id) !== 'ai:pptx';
  const [files, setFiles] = useState<File[]>([]);
  const [values, setValues] = useState<FieldValues>(() => initialValues(fields));
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('Uploading and processing…');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ServerResult | null>(null);
  const elapsed = useElapsed(busy);
  const abortRef = useRef<AbortController | null>(null);
  const { record } = useToolRuntime();

  const maxFiles = tool.maxFiles ?? 1;
  const multiple = maxFiles > 1;

  const addFiles = (incoming: File[]) => {
    setError(null);
    setResult(null);
    setFiles((prev) => {
      const next = multiple ? [...prev, ...incoming] : incoming.slice(0, 1);
      if (next.length > maxFiles) setError(`This tool accepts up to ${maxFiles} files. Extra files were ignored.`);
      return next.slice(0, maxFiles);
    });
  };

  const move = (index: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setResult(null);
    if (needsFile && files.length === 0) {
      setError('Add at least one file first.');
      return;
    }
    const op = tool.op || tool.id;
    setBusy(true);
    setStage(
      canRunInBrowser(op)
        ? 'Processing directly in your browser…'
        : canRunMediaInBrowser(op)
          ? 'Loading FFmpeg in your browser…'
          : tool.category === 'media'
            ? 'Uploading media and running FFmpeg…'
            : tool.category === 'pdf'
              ? 'Reading the PDF and processing…'
              : 'Uploading and processing…'
    );
    const controller = new AbortController();
    abortRef.current = controller;
    const started = Date.now();
    try {
      if (canRunInBrowser(op) || canRunMediaInBrowser(op)) {
        const res = canRunInBrowser(op)
          ? await runBrowserProcessor(op, files, values)
          : await runMediaBrowserProcessor(op, files, values, setStage);
        const url = URL.createObjectURL(res.blob);
        setResult({
          jobId: 'browser',
          filename: res.filename,
          mime: res.mime,
          size: res.size,
          inputBytes: res.inputBytes,
          durationMs: res.durationMs,
          meta: res.meta,
          note: res.note,
          table: null,
          downloadUrl: url,
          expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        });
        record(`${res.filename} · ${formatBytes(res.size)}`, 'success', Date.now() - started);
        return;
      }

      const form = new FormData();
      form.append('tool', tool.id);
      form.append('options', JSON.stringify(values));
      files.forEach((f) => form.append('files', f, f.name));
      const res = await fetch('/api/v1/process', { method: 'POST', body: form, signal: controller.signal });
      let json: { success?: boolean; data?: ServerResult; error?: string } | null = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }
      if (!res.ok || !json?.success || !json.data) {
        const message =
          res.status === 413
            ? json?.error || 'File is too large for serverless upload (4.5 MB limit on Vercel). Try a smaller file.'
            : json?.error || `Processing failed (HTTP ${res.status}).`;
        setError(message);
        record(message.slice(0, 120), 'failed', Date.now() - started);
        return;
      }
      setResult(json.data);
      record(`${json.data.filename} · ${formatBytes(json.data.size)}`, 'success', Date.now() - started);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setError('You stopped waiting. The result was not kept.');
      } else {
        const msg = (err as Error).message || 'Processing failed. Check your file and try again.';
        setError(msg);
        record(msg.slice(0, 120), 'failed', Date.now() - started);
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const reset = () => {
    setFiles([]);
    setValues(initialValues(fields));
    setResult(null);
    setError(null);
    setBusy(false);
    abortRef.current?.abort();
  };

  const meta = result?.meta || {};
  const before = typeof meta.beforeBytes === 'number' ? (meta.beforeBytes as number) : null;
  const after = typeof meta.afterBytes === 'number' ? (meta.afterBytes as number) : result?.size ?? null;
  const metaRows = Object.entries(meta)
    .filter(([k, v]) => !['beforeBytes', 'afterBytes', 'savedBytes', 'note'].includes(k) && (typeof v === 'string' || typeof v === 'number'))
    .map(([k, v]) => [META_LABELS[k] || k, k === 'bitrate' ? `${v} kbps` : String(v)]);

  return (
    <div>
      <form onSubmit={submit} className="card p-5 sm:p-6">
        {needsFile ? (
          <div>
            <p className="label">{multiple ? `Files (up to ${maxFiles})` : 'Choose a file'}</p>
            {files.length === 0 ? (
              <DropZone
                onFiles={addFiles}
                accept={tool.accept}
                multiple={multiple}
                title={multiple ? 'Drag & drop your files here' : 'Drag & drop your file here'}
                subtitle={`${tool.accept ? tool.accept.replaceAll(',', ' ').replaceAll('*', '').trim().toUpperCase() : 'Any file type'} · up to ${tool.maxSizeMb ?? 50} MB per file`}
                icon={tool.category === 'pdf' ? 'FileText' : tool.category === 'media' ? 'Clapperboard' : tool.category === 'developer' ? 'Code2' : 'Upload'}
              />
            ) : (
              <>
                <ul className="space-y-2">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-brand-50/40 px-3.5 py-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand shadow-sm">
                        <Icon name={tool.category === 'pdf' ? 'FileText' : tool.category === 'media' ? (f.type.startsWith('audio') ? 'AudioLines' : 'Film') : 'FileCode2'} size={17} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{f.name}</span>
                        <span className="block text-xs text-muted">{formatBytes(f.size)}</span>
                      </span>
                      {multiple && files.length > 1 && (
                        <>
                          <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-white disabled:opacity-30" aria-label="Move up">
                            <Icon name="ChevronLeft" size={15} className="rotate-90" />
                          </button>
                          <button type="button" onClick={() => move(i, 1)} disabled={i === files.length - 1} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-white disabled:opacity-30" aria-label="Move down">
                            <Icon name="ChevronRight" size={15} className="rotate-90" />
                          </button>
                        </>
                      )}
                      <button type="button" onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))} className="grid h-8 w-8 place-items-center rounded-lg text-rose-500 hover:bg-rose-50" aria-label={`Remove ${f.name}`}>
                        <Icon name="X" size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
                {multiple && files.length < maxFiles && (
                  <div className="mt-3">
                    <DropZone onFiles={addFiles} accept={tool.accept} multiple compact icon="Plus" title="Add more files" subtitle={`${files.length} of ${maxFiles} added`} />
                  </div>
                )}
              </>
            )}
            {tool.inputHint && <p className="mt-2 text-xs text-muted">{tool.inputHint}</p>}
          </div>
        ) : null}

        {fields.length > 0 && (
          <div className={needsFile ? 'mt-5 border-t border-slate-100 pt-5' : ''}>
            <FieldsForm fields={fields} values={values} onChange={(k, v) => setValues((prev) => ({ ...prev, [k]: v }))} disabled={busy} idPrefix="srv" />
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy || (needsFile && files.length === 0)}>
            <Icon name={busy ? 'Loader2' : needsFile ? 'Play' : 'Sparkles'} size={16} className={busy ? 'animate-spin' : ''} />
            {busy ? 'Processing…' : tool.op?.startsWith('media:') ? 'Process media' : tool.category === 'pdf' ? 'Process PDF' : 'Run tool'}
          </button>
          {busy && (
            <button type="button" className="btn btn-secondary" onClick={() => abortRef.current?.abort()}>
              <Icon name="X" size={15} /> Stop waiting
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            <Icon name="RotateCcw" size={15} /> Reset
          </button>
          <span className="text-xs text-muted">Files are private, processed on the server and deleted automatically.</span>
        </div>
      </form>

      {busy && <ProcessingPanel stage={stage} elapsedMs={elapsed} variant={variantFor(tool.category)} />}
      {!busy && error && (
        <div className="mt-5 animate-fade-up">
          <Alert type="error">{error}</Alert>
        </div>
      )}

      {!busy && result && (
        <div className="card mt-5 animate-fade-up overflow-hidden" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 to-white px-5 py-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Icon name="CircleCheck" size={18} /></span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{result.filename}</p>
                <p className="text-[11px] text-muted">Finished in {formatDuration(result.durationMs)} · link valid for 60 minutes · file kept for 24 hours</p>
              </div>
            </div>
            <a href={result.downloadUrl} download={result.filename} className="btn btn-primary btn-sm">
              <Icon name="Download" size={15} /> Download
            </a>
          </div>
          <div className="space-y-5 p-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-brand-50 to-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Output size</p>
                <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{formatBytes(result.size)}</p>
                {before !== null && (
                  <p className="mt-1 text-xs text-muted">
                    Input {formatBytes(before)}
                    {after !== null && after < before ? ` · saved ${formatBytes(before - after)} (${(((before - after) / before) * 100).toFixed(1)}%)` : ''}
                  </p>
                )}
              </div>
              {metaRows.slice(0, 5).map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                  <p className="mt-1 break-words text-lg font-bold text-ink">{value}</p>
                </div>
              ))}
            </div>

            {before !== null && (
              <div>
                <div className="mb-1.5 flex justify-between text-[11px] font-semibold text-slate-500">
                  <span>Before: {formatBytes(before)}</span>
                  <span>After: {formatBytes(after ?? result.size)}</span>
                </div>
                <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-l-full bg-slate-300" style={{ width: `${Math.max(4, Math.min(100, ((after ?? result.size) / Math.max(before, after ?? result.size, 1)) * 100))}%`, background: 'linear-gradient(90deg,#94a3b8,#cbd5e1)' }} />
                  <div className="h-full flex-1 rounded-r-full bg-gradient-to-r from-brand to-sky-400" />
                </div>
              </div>
            )}

            {result.table && result.table.rows.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-slate-100">
                <div className="max-h-72 overflow-auto scrollbar-thin">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>{result.table.columns.map((c) => <th key={c} className="whitespace-nowrap px-4 py-2.5 font-semibold">{c}</th>)}</tr>
                    </thead>
                    <tbody>
                      {result.table.rows.map((row, i) => (
                        <tr key={i} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">
                          {row.map((cell, j) => <td key={j} className="px-4 py-2 text-slate-700 [overflow-wrap:anywhere]">{String(cell)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {result.note && (
              <p className="flex items-start gap-2 rounded-2xl bg-blue-50/70 px-4 py-3 text-xs leading-relaxed text-slate-600">
                <Icon name="Info" size={14} className="mt-0.5 shrink-0 text-brand" />
                <span>{result.note}</span>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <CopyButton text={result.downloadUrl.startsWith('http') ? result.downloadUrl : `${typeof window !== 'undefined' ? window.location.origin : ''}${result.downloadUrl}`} label="Copy download link" />
              <button type="button" className="btn btn-secondary btn-sm" onClick={reset}>
                <Icon name="Plus" size={14} /> Process another
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
