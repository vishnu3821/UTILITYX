import type { FieldValues } from '@/components/tools/Fields';

export interface ClientProcessResult {
  blob: Blob;
  filename: string;
  mime: string;
  size: number;
  inputBytes: number;
  durationMs: number;
  meta: Record<string, unknown>;
  note: string;
}

function baseName(name: string): string {
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'file';
}

function parsePageRanges(spec: string, totalPages: number): number[] {
  const cleaned = (spec || '').trim();
  if (!cleaned) throw new Error('Enter page numbers such as 1-3, 5.');
  const pages = new Set<number>();
  for (const part of cleaned.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const range = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      if (a < 1 || b < 1 || a > totalPages || b > totalPages || a > b) {
        throw new Error(`Invalid page range "${token}". This PDF has ${totalPages} pages.`);
      }
      for (let p = a; p <= b; p++) pages.add(p);
    } else if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p < 1 || p > totalPages) {
        throw new Error(`Page ${p} does not exist. This PDF has ${totalPages} pages.`);
      }
      pages.add(p);
    } else {
      throw new Error(`Invalid page specification "${token}". Use numbers and ranges like 1-3, 5.`);
    }
  }
  if (!pages.size) throw new Error('No pages selected.');
  return Array.from(pages).sort((a, b) => a - b);
}

async function loadPdf(file: File) {
  const { PDFDocument } = await import('pdf-lib');
  const buf = await file.arrayBuffer();
  try {
    return await PDFDocument.load(buf, { updateMetadata: false });
  } catch (e) {
    const msg = (e as Error).message || '';
    if (/encrypt/i.test(msg)) throw new Error('This PDF is password protected. Use "Unlock PDF" first, then try again.');
    throw new Error(`Could not read "${file.name}". It may be damaged. (${msg})`);
  }
}

const CLIENT_OPS = new Set([
  'pdf:merge',
  'pdf:split',
  'pdf:compress',
  'pdf:rotate',
  'pdf:page-numbers',
  'pdf:from-images',
  'pdf:to-jpg',
  'pdf:to-text',
  'archive:zip-create',
  'archive:zip-extract',
]);

async function loadPdfJsBrowser() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs: any = await import('pdfjs-dist/build/pdf.mjs');
  if (pdfjs.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  }
  return pdfjs;
}

async function renderPdfPagesBrowser(file: File, dpi: number, quality = 0.88): Promise<{ index: number; blob: Blob; width: number; height: number }[]> {
  const pdfjs = await loadPdfJsBrowser();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, verbosity: 0 }).promise;
  const scale = dpi / 72;
  const pages: { index: number; blob: Blob; width: number; height: number }[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode JPEG image.'))), 'image/jpeg', quality)
    );
    pages.push({ index: p, blob, width: canvas.width, height: canvas.height });
  }
  return pages;
}

export function canRunInBrowser(op: string): boolean {
  return CLIENT_OPS.has(op);
}

export async function runBrowserProcessor(
  op: string,
  files: File[],
  values: FieldValues
): Promise<ClientProcessResult> {
  const started = Date.now();
  const inputBytes = files.reduce((s, f) => s + f.size, 0);
  const opt = (k: string, fallback = '') => (values[k] === undefined || values[k] === null ? fallback : String(values[k]));

  if (op === 'pdf:merge') {
    if (files.length < 2) throw new Error('Upload at least two PDF files to merge.');
    const { PDFDocument } = await import('pdf-lib');
    const out = await PDFDocument.create();
    let totalPages = 0;
    for (const f of files) {
      const doc = await loadPdf(f);
      const copied = await out.copyPages(doc, doc.getPageIndices());
      copied.forEach((p) => out.addPage(p));
      totalPages += copied.length;
    }
    out.setProducer('UTILITYX');
    out.setCreator('UTILITYX PDF Merge');
    const bytes = await out.save({ useObjectStreams: true });
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    return {
      blob,
      filename: 'merged.pdf',
      mime: 'application/pdf',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { files: files.length, pages: totalPages },
      note: `${files.length} files merged into ${totalPages} pages in your browser.`,
    };
  }

  if (op === 'pdf:split') {
    const file = files[0];
    if (!file) throw new Error('Please upload a PDF file.');
    const { PDFDocument } = await import('pdf-lib');
    const { default: JSZip } = await import('jszip');
    const src = await loadPdf(file);
    const n = src.getPageCount();
    const mode = opt('mode', 'extract');
    const base = baseName(file.name);

    if (mode === 'extract') {
      const pages = parsePageRanges(opt('pages', ''), n);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, pages.map((p) => p - 1));
      copied.forEach((p) => out.addPage(p));
      const bytes = await out.save();
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      return {
        blob,
        filename: `${base}-pages.pdf`,
        mime: 'application/pdf',
        size: blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { pages: pages.length },
        note: `Extracted ${pages.length} page${pages.length === 1 ? '' : 's'} (${pages.join(', ')}) from a ${n}-page PDF.`,
      };
    }

    const zip = new JSZip();
    if (mode === 'each') {
      if (n === 1) {
        const out = await PDFDocument.create();
        const [p] = await out.copyPages(src, [0]);
        out.addPage(p);
        const blob = new Blob([new Uint8Array(await out.save())], { type: 'application/pdf' });
        return { blob, filename: `${base}-page-1.pdf`, mime: 'application/pdf', size: blob.size, inputBytes, durationMs: Date.now() - started, meta: { pages: 1, files: 1 }, note: '1 page extracted.' };
      }
      for (let i = 0; i < n; i++) {
        const out = await PDFDocument.create();
        const [p] = await out.copyPages(src, [i]);
        out.addPage(p);
        zip.file(`${base}-page-${String(i + 1).padStart(3, '0')}.pdf`, await out.save());
      }
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      return { blob, filename: `${base}-pages.zip`, mime: 'application/zip', size: blob.size, inputBytes, durationMs: Date.now() - started, meta: { pages: n, files: n }, note: `${n} single-page PDFs in a ZIP archive.` };
    }

    const every = Math.max(1, Math.round(Number(opt('every', '1')) || 1));
    if (every >= n) throw new Error(`"Pages per file" (${every}) must be smaller than the ${n} pages in the PDF for this mode.`);
    let count = 0;
    for (let start = 0; start < n; start += every) {
      const out = await PDFDocument.create();
      const indices: number[] = [];
      for (let i = start; i < Math.min(n, start + every); i++) indices.push(i);
      const copied = await out.copyPages(src, indices);
      copied.forEach((p) => out.addPage(p));
      count++;
      zip.file(`${base}-part-${String(count).padStart(2, '0')}.pdf`, await out.save());
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    return { blob, filename: `${base}-split.zip`, mime: 'application/zip', size: blob.size, inputBytes, durationMs: Date.now() - started, meta: { pages: n, files: count }, note: `${n} pages split into ${count} files of up to ${every} pages.` };
  }

  if (op === 'pdf:rotate') {
    const file = files[0];
    if (!file) throw new Error('Please upload a PDF file.');
    const { degrees } = await import('pdf-lib');
    const doc = await loadPdf(file);
    const n = doc.getPageCount();
    const angle = ((Number(opt('angle', '90')) || 90) % 360 + 360) % 360;
    const pagesSpec = opt('pages', '').trim();
    const pages = pagesSpec ? parsePageRanges(pagesSpec, n) : Array.from({ length: n }, (_, i) => i + 1);
    for (const p of pages) {
      const page = doc.getPage(p - 1);
      page.setRotation(degrees((page.getRotation().angle + angle) % 360));
    }
    const blob = new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' });
    return {
      blob,
      filename: `${baseName(file.name)}-rotated.pdf`,
      mime: 'application/pdf',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { rotatedPages: pages.length, angle },
      note: `Rotated ${pages.length} of ${n} pages by ${angle}°.`,
    };
  }

  if (op === 'pdf:page-numbers') {
    const file = files[0];
    if (!file) throw new Error('Please upload a PDF file.');
    const { StandardFonts, rgb } = await import('pdf-lib');
    const doc = await loadPdf(file);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const n = pages.length;
    const start = Math.round(Number(opt('start', '1')) || 1);
    const skipFirst = values.skipFirst === true || opt('skipFirst') === 'true' || opt('skipFirst') === 'on';
    const position = opt('position', 'bottom-center');
    const format = opt('format', 'n');
    const size = 11;
    const margin = 28;
    pages.forEach((page, i) => {
      if (skipFirst && i === 0) return;
      const number = start + i;
      let label = String(number);
      if (format === 'page-n') label = `Page ${number}`;
      else if (format === 'n-of-total') label = `${number} of ${start + n - 1}`;
      else if (format === 'page-n-of-total') label = `Page ${number} of ${start + n - 1}`;
      const { width, height } = page.getSize();
      const textWidth = font.widthOfTextAtSize(label, size);
      let x = (width - textWidth) / 2;
      if (position.endsWith('left')) x = 40;
      if (position.endsWith('right')) x = width - textWidth - 40;
      const y = position.startsWith('top') ? height - margin - size : margin;
      page.drawText(label, { x, y, size, font, color: rgb(0.28, 0.33, 0.41) });
    });
    const blob = new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' });
    return {
      blob,
      filename: `${baseName(file.name)}-numbered.pdf`,
      mime: 'application/pdf',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { pages: n, start },
      note: `Added page numbers to ${skipFirst ? n - 1 : n} pages, starting at ${start}.`,
    };
  }

  if (op === 'pdf:from-images') {
    if (!files.length) throw new Error('Upload at least one image.');
    const { PDFDocument, PageSizes } = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    const pageSize = opt('pageSize', 'A4');
    const margin = Math.max(0, Number(opt('margin', '24')) || 24);
    const sizes: Record<string, [number, number]> = { A4: PageSizes.A4, Letter: PageSizes.Letter };

    for (const f of files) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const isPng = f.type === 'image/png' || f.name.toLowerCase().endsWith('.png');
      const isJpg = f.type === 'image/jpeg' || /\.(jpe?g)$/i.test(f.name);
      let img;
      if (isPng) img = await pdf.embedPng(bytes);
      else if (isJpg) img = await pdf.embedJpg(bytes);
      else {
        // Convert WebP/GIF/BMP etc. to PNG via canvas in the browser.
        const bmp = await createImageBitmap(f);
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas is unavailable in this browser.');
        ctx.drawImage(bmp, 0, 0);
        const pngBlob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not convert image.'))), 'image/png')
        );
        img = await pdf.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
      }
      const [pw, ph] = pageSize === 'fit' ? [img.width + margin * 2, img.height + margin * 2] : sizes[pageSize] || PageSizes.A4;
      const page = pdf.addPage([pw, ph]);
      const availW = Math.max(10, pw - margin * 2);
      const availH = Math.max(10, ph - margin * 2);
      const scale = Math.min(availW / img.width, availH / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
    const blob = new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' });
    return {
      blob,
      filename: `${baseName(files[0].name)}.pdf`,
      mime: 'application/pdf',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { images: files.length, pages: files.length },
      note: `${files.length} image${files.length === 1 ? '' : 's'} combined into a ${files.length}-page PDF.`,
    };
  }

  if (op === 'pdf:compress') {
    const file = files[0];
    if (!file) throw new Error('Please upload a PDF file.');
    const level = opt('level', 'balanced');
    const before = file.size;
    const base = baseName(file.name);

    if (level === 'max') {
      const dpi = Math.min(200, Math.max(50, Number(opt('dpi', '110')) || 110));
      const pages = await renderPdfPagesBrowser(file, dpi, 0.72);
      const src = await loadPdf(file);
      const { PDFDocument } = await import('pdf-lib');
      const out = await PDFDocument.create();
      for (let i = 0; i < pages.length; i++) {
        const { width, height } = src.getPage(i).getSize();
        const img = await out.embedJpg(new Uint8Array(await pages[i].blob.arrayBuffer()));
        const page = out.addPage([width, height]);
        page.drawImage(img, { x: 0, y: 0, width, height });
      }
      out.setProducer('UTILITYX');
      const bytes = await out.save({ useObjectStreams: true });
      const blob = bytes.length >= before ? file : new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      return {
        blob,
        filename: `${base}-compressed.pdf`,
        mime: 'application/pdf',
        size: blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { beforeBytes: before, afterBytes: blob.size, savedBytes: Math.max(0, before - blob.size), pages: pages.length, dpi },
        note:
          bytes.length >= before
            ? `Rasterizing at ${dpi} DPI did not shrink this PDF, so the original is returned unchanged.`
            : `Rasterized ${pages.length} pages at ${dpi} DPI.`,
      };
    }

    const doc = await loadPdf(file);
    doc.setProducer('UTILITYX');
    const bytes = await doc.save({ useObjectStreams: level !== 'lossless' });
    const blob = bytes.length >= before ? file : new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    return {
      blob,
      filename: `${base}-compressed.pdf`,
      mime: 'application/pdf',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { beforeBytes: before, afterBytes: blob.size, savedBytes: Math.max(0, before - blob.size), engine: 'pdf-lib' },
      note:
        bytes.length >= before
          ? 'This PDF is already tightly compressed; original returned unchanged.'
          : `Compressed from ${(before / 1024).toFixed(1)} KB to ${(blob.size / 1024).toFixed(1)} KB.`,
    };
  }

  if (op === 'pdf:to-jpg') {
    const file = files[0];
    if (!file) throw new Error('Please upload a PDF file.');
    const dpi = Math.min(300, Math.max(72, Number(opt('dpi', '150')) || 150));
    const quality = Math.min(100, Math.max(30, Number(opt('quality', '88')) || 88)) / 100;
    const pages = await renderPdfPagesBrowser(file, dpi, quality);
    const base = baseName(file.name);
    if (pages.length === 1) {
      return {
        blob: pages[0].blob,
        filename: `${base}-page-1.jpg`,
        mime: 'image/jpeg',
        size: pages[0].blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { pages: 1, dpi },
        note: `Rendered 1 page at ${dpi} DPI.`,
      };
    }
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    for (const p of pages) {
      zip.file(`${base}-page-${String(p.index).padStart(3, '0')}.jpg`, p.blob);
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    return {
      blob,
      filename: `${base}-images.zip`,
      mime: 'application/zip',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { pages: pages.length, dpi },
      note: `Rendered ${pages.length} pages as JPG images at ${dpi} DPI.`,
    };
  }

  if (op === 'pdf:to-text') {
    const file = files[0];
    if (!file) throw new Error('Please upload a PDF file.');
    const pdfjs = await loadPdfJsBrowser();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, verbosity: 0 }).promise;
    const pageTexts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const text = (content.items as { str?: string }[]).map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
      pageTexts.push(doc.numPages > 1 ? `--- Page ${p} ---\n${text}` : text);
    }
    const full = pageTexts.join('\n\n').trim();
    if (!full) throw new Error('No text layer was found. This PDF looks like a scan or images only.');
    const blob = new Blob([full], { type: 'text/plain; charset=utf-8' });
    return {
      blob,
      filename: `${baseName(file.name)}.txt`,
      mime: 'text/plain; charset=utf-8',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { pages: doc.numPages, characters: full.length },
      note: `Extracted text from ${doc.numPages} page${doc.numPages === 1 ? '' : 's'}.`,
    };
  }

  if (op === 'archive:zip-create') {
    if (!files.length) throw new Error('Upload at least one file to zip.');
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const used = new Set<string>();
    for (const f of files) {
      let name = f.name.replace(/[\\/]/g, '_').slice(0, 180) || 'file';
      let i = 1;
      while (used.has(name.toLowerCase())) {
        const dot = name.lastIndexOf('.');
        name = dot > 0 ? `${name.slice(0, dot)}-${i}${name.slice(dot)}` : `${name}-${i}`;
        i++;
      }
      used.add(name.toLowerCase());
      zip.file(name, f);
    }
    const rawName = opt('name', 'archive').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'archive';
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    return {
      blob,
      filename: `${rawName}.zip`,
      mime: 'application/zip',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { files: files.length, uncompressedBytes: inputBytes, zipBytes: blob.size },
      note: `${files.length} file${files.length === 1 ? '' : 's'} compressed from ${(inputBytes / 1024).toFixed(1)} KB to ${(blob.size / 1024).toFixed(1)} KB.`,
    };
  }

  // zip:extract
  const zipFile = files[0];
  if (!zipFile) throw new Error('Please upload a ZIP file.');
  const { default: JSZip } = await import('jszip');
  let zip: import('jszip');
  try {
    zip = await JSZip.loadAsync(await zipFile.arrayBuffer());
  } catch {
    throw new Error('Could not open this ZIP file. It may be damaged or password protected.');
  }
  const clean = new JSZip();
  let count = 0;
  let skipped = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const p = entry.name;
    if (p.startsWith('/') || p.includes('\\') || p.split('/').includes('..') || p.startsWith('__MACOSX/')) {
      skipped++;
      continue;
    }
    clean.file(p, await entry.async('uint8array'));
    count++;
  }
  const blob = await clean.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return {
    blob,
    filename: `${baseName(zipFile.name)}-extracted.zip`,
    mime: 'application/zip',
    size: blob.size,
    inputBytes,
    durationMs: Date.now() - started,
    meta: { files: count, skipped },
    note: `Verified and repacked ${count} file${count === 1 ? '' : 's'}${skipped ? ` (${skipped} unsafe/system entries skipped)` : ''}.`,
  };
}
