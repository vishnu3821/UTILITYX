import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { ApiError } from '../api';

export interface ProcessorFile {
  name: string;
  mime: string;
  buffer: Buffer;
}

export interface ProcessorResult {
  buffer: Buffer;
  filename: string;
  mime: string;
  meta?: Record<string, unknown>;
  table?: { columns: string[]; rows: (string | number)[][] };
  note?: string;
}

export type Processor = (files: ProcessorFile[], options: Record<string, string>) => Promise<ProcessorResult>;

export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 60) || 'file';
}

export function runCommand(cmd: string, args: string[], opts: { input?: Buffer; timeoutMs?: number; cwd?: string } = {}): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: opts.cwd });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(new ApiError('Processing took too long and was stopped. Try a smaller file or shorter settings.', 504, 'timeout'));
    }, opts.timeoutMs ?? 240000);
    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new ApiError(`Could not start ${cmd}: ${err.message}`, 500, 'spawn_error'));
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, code: code ?? -1 });
    });
    if (opts.input) {
      child.stdin.write(opts.input);
      child.stdin.end();
    }
  });
}

export function parseTimeToSeconds(value: string, label = 'time'): number | null {
  const v = (value || '').trim();
  if (!v) return null;
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v);
  const parts = v.split(':').map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) throw new ApiError(`Invalid ${label}: "${value}". Use seconds (90) or mm:ss (1:30).`, 400, 'invalid_time');
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  throw new ApiError(`Invalid ${label}: "${value}". Use seconds (90) or mm:ss (1:30).`, 400, 'invalid_time');
}

export function parsePageRanges(spec: string, pageCount: number): number[] {
  const out: number[] = [];
  const parts = spec.split(',').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) throw new ApiError('Enter at least one page or range, for example: 1-3,5', 400, 'invalid_pages');
  for (const part of parts) {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!m) throw new ApiError(`Invalid page range "${part}". Use numbers like 2 or 1-4.`, 400, 'invalid_pages');
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : start;
    if (start < 1 || end < start || end > pageCount) throw new ApiError(`Page range "${part}" is outside the document (1–${pageCount}).`, 400, 'invalid_pages');
    for (let p = start; p <= end; p++) if (!out.includes(p)) out.push(p);
  }
  return out;
}

/* ---------------- pikepdf (Python) helpers ---------------- */

let pikepdfAvailable: boolean | null = null;

export async function hasPikepdf(): Promise<boolean> {
  if (pikepdfAvailable !== null) return pikepdfAvailable;
  try {
    const res = await runCommand(process.env.PYTHON_PATH || 'python3', ['-c', 'import pikepdf'], { timeoutMs: 15000 });
    pikepdfAvailable = res.code === 0;
  } catch {
    pikepdfAvailable = false;
  }
  return pikepdfAvailable;
}

const PY_COMPRESS = `
import sys, json, pikepdf
src, dst, level = sys.argv[1], sys.argv[2], sys.argv[3]
pdf = pikepdf.open(src)
try:
    pdf.remove_unreferenced_resources()
except Exception:
    pass
if level == 'lossless':
    pdf.save(dst, compress_streams=True, object_stream_mode=pikepdf.ObjectStreamMode.preserve if hasattr(pikepdf, 'ObjectStreamMode') else False, recompress_flate=False)
else:
    try:
        pdf.save(dst, compress_streams=True, object_stream_mode=pikepdf.ObjectStreamMode.generate, recompress_flate=True, linearize=False)
    except Exception:
        pdf.save(dst, compress_streams=True, recompress_flate=True)
print(json.dumps({'ok': True}))
`;

const PY_PROTECT = `
import sys, json, pikepdf
src, dst, user, owner = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
pdf = pikepdf.open(src)
enc = pikepdf.Encryption(user=user, owner=owner, R=6, allow=pikepdf.Permissions(extract=True, modify_other=False, modify_assembly=True, modify_form=True, modify_annotation=True, print_highres=True, print_lowres=True))
try:
    pdf.save(dst, encryption=enc, object_stream_mode=pikepdf.ObjectStreamMode.generate)
except Exception:
    pdf.save(dst, encryption=enc)
print(json.dumps({'ok': True}))
`;

const PY_UNLOCK = `
import sys, json, pikepdf
src, dst, pw = sys.argv[1], sys.argv[2], sys.argv[3]
try:
    pdf = pikepdf.open(src, password=pw)
except pikepdf.PasswordError:
    print(json.dumps({'ok': False, 'error': 'password'}))
    sys.exit(0)
try:
    pdf.save(dst, compress_streams=True, object_stream_mode=pikepdf.ObjectStreamMode.generate)
except Exception:
    pdf.save(dst)
print(json.dumps({'ok': True}))
`;

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync('/tmp'), 'ux-'));
  try {
    return await fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/* ---------------- PDF.js helpers ---------------- */

export async function loadPdfJs() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjs;
}

export async function extractPdfPages(buffer: Buffer): Promise<{ numPages: number; pages: { lines: string[][]; text: string }[] }> {
  const pdfjs = await loadPdfJs();
  const sfDir = path.join(process.cwd(), 'node_modules', 'pdfjs-dist', 'standard_fonts');
  const standardFontDataUrl = fs.existsSync(sfDir) ? sfDir + path.sep : undefined;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, ...(standardFontDataUrl ? { standardFontDataUrl } : {}), disableWorker: true, isEvalSupported: false, verbosity: 0 }).promise;
  } catch (e) {
    throw new ApiError(`Could not read this PDF (it may be damaged or password protected). ${(e as Error).message || ''}`.trim(), 400, 'invalid_pdf');
  }
  const pages: { lines: string[][]; text: string }[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    interface Item { str: string; x: number; y: number; w: number }
    const items: Item[] = [];
    for (const it of content.items as { str?: string; transform?: number[]; width?: number }[]) {
      if (!it.str || !it.transform) continue;
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0 });
    }
    // Group items into lines by y position.
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines: string[][] = [];
    let currentRow: Item[] = [];
    let currentY = NaN;
    const flush = () => {
      if (!currentRow.length) return;
      currentRow.sort((a, b) => a.x - b.x);
      const cells: string[] = [];
      let cellText = '';
      let cellEnd = -Infinity;
      for (const item of currentRow) {
        const gap = item.x - cellEnd;
        if (cellText && gap > Math.max(10, item.w * 0.6) && gap > 14) {
          cells.push(cellText.trim());
          cellText = item.str;
        } else {
          cellText += (cellText && !cellText.endsWith(' ') && !item.str.startsWith(' ') ? ' ' : '') + item.str;
        }
        cellEnd = item.x + item.w;
      }
      if (cellText.trim()) cells.push(cellText.trim());
      if (cells.length) lines.push(cells);
      currentRow = [];
    };
    for (const item of items) {
      if (Number.isNaN(currentY)) currentY = item.y;
      if (Math.abs(item.y - currentY) > 3.5) {
        flush();
        currentY = item.y;
      }
      currentRow.push(item);
    }
    flush();
    pages.push({ lines: lines.filter((l) => l.some((c) => c.trim().length)), text: lines.map((l) => l.join('  ')).join('\n') });
  }
  return { numPages: doc.numPages, pages };
}

export async function renderPdfPages(buffer: Buffer, dpi: number, format: 'jpeg' | 'png' = 'jpeg', quality = 0.85): Promise<{ index: number; buffer: Buffer }[]> {
  const pdfjs = await loadPdfJs();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createCanvas } = require('@napi-rs/canvas');
  const standardFontDataUrl = path.join(process.cwd(), 'node_modules', 'pdfjs-dist', 'standard_fonts') + path.sep;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, standardFontDataUrl, isEvalSupported: false, verbosity: 0 }).promise;
  const scale = dpi / 72;
  const out: { index: number; buffer: Buffer }[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const buf: Buffer = format === 'png' ? canvas.toBuffer('image/png') : canvas.toBuffer('image/jpeg', Math.round(quality * 100) / 100);
    out.push({ index: p, buffer: buf });
  }
  return out;
}

export function sanitizeWinAnsi(input: string): string {
  return input
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u20AC/g, 'EUR')
    .replace(/[\u2022\u25CF\u25AA]/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/\t/g, '    ')
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, '?');
}

export { withTempDir };
