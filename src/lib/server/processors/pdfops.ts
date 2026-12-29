import fs from 'node:fs';
import { ApiError } from '../api';
import {
  type Processor,
  type ProcessorFile,
  type ProcessorResult,
  baseName,
  runCommand,
  hasPikepdf,
  withTempDir,
  parsePageRanges,
  renderPdfPages,
  extractPdfPages,
  sanitizeWinAnsi,
} from './pdf';

async function loadPdfLib() {
  return import('pdf-lib');
}

async function loadPdf(buffer: Buffer): Promise<import('pdf-lib').PDFDocument> {
  const { PDFDocument } = await loadPdfLib();
  try {
    return await PDFDocument.load(buffer, { updateMetadata: false });
  } catch (e) {
    const msg = (e as Error).message || '';
    if (/encrypt/i.test(msg)) throw new ApiError('This PDF is password protected. Use "Unlock PDF" first, then try again.', 400, 'pdf_encrypted');
    throw new ApiError(`Could not read this PDF. It may be damaged. (${msg})`, 400, 'invalid_pdf');
  }
}

function requireFile(files: ProcessorFile[], index = 0, label = 'a file'): ProcessorFile {
  const f = files[index];
  if (!f) throw new ApiError(`Please upload ${label}.`, 400, 'missing_file');
  return f;
}

const merge: Processor = async (files) => {
  if (files.length < 2) throw new ApiError('Upload at least two PDF files to merge.', 400, 'missing_file');
  const { PDFDocument } = await loadPdfLib();
  const out = await PDFDocument.create();
  let totalPages = 0;
  for (const file of files) {
    const doc = await loadPdf(file.buffer);
    const copied = await out.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => out.addPage(p));
    totalPages += copied.length;
  }
  out.setProducer('UTILITYX');
  out.setCreator('UTILITYX PDF Merge');
  const bytes = await out.save({ useObjectStreams: true });
  return {
    buffer: Buffer.from(bytes),
    filename: 'merged.pdf',
    mime: 'application/pdf',
    meta: { files: files.length, pages: totalPages },
    note: `${files.length} files merged into ${totalPages} pages.`,
  };
};

const split: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a PDF file');
  const { PDFDocument } = await loadPdfLib();
  const { default: JSZip } = await import('jszip');
  const src = await loadPdf(file.buffer);
  const n = src.getPageCount();
  const mode = options.mode || 'extract';
  const base = baseName(file.name);

  if (mode === 'extract') {
    const pages = parsePageRanges(options.pages || '', n);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pages.map((p) => p - 1));
    copied.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    return {
      buffer: Buffer.from(bytes),
      filename: `${base}-pages.pdf`,
      mime: 'application/pdf',
      meta: { pages: pages.length },
      note: `Extracted ${pages.length} page${pages.length === 1 ? '' : 's'} (${pages.join(', ')}) from a ${n}-page PDF.`,
    };
  }

  const zip = new JSZip();
  if (mode === 'each') {
    for (let i = 0; i < n; i++) {
      const out = await PDFDocument.create();
      const [p] = await out.copyPages(src, [i]);
      out.addPage(p);
      zip.file(`${base}-page-${String(i + 1).padStart(3, '0')}.pdf`, await out.save());
    }
    if (n === 1) {
      const out = await PDFDocument.create();
      const [p] = await out.copyPages(src, [0]);
      out.addPage(p);
      return { buffer: Buffer.from(await out.save()), filename: `${base}-page-1.pdf`, mime: 'application/pdf', meta: { pages: 1, files: 1 } };
    }
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    return { buffer: buf, filename: `${base}-pages.zip`, mime: 'application/zip', meta: { pages: n, files: n }, note: `${n} single-page PDFs in a ZIP archive.` };
  }
  // every N pages
  const every = Math.max(1, Math.round(Number(options.every) || 1));
  if (every >= n) throw new ApiError(`"Pages per file" (${every}) must be smaller than the ${n} pages in the PDF for this mode.`, 400, 'invalid_pages');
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
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { buffer: buf, filename: `${base}-split.zip`, mime: 'application/zip', meta: { pages: n, files: count }, note: `${n} pages split into ${count} files of up to ${every} pages.` };
};

async function pikepdfRun(script: string, args: string[]): Promise<string> {
  const python = process.env.PYTHON_PATH || 'python3';
  const res = await runCommand(python, ['-c', script, ...args], { timeoutMs: 180000 });
  if (res.code !== 0) {
    throw new ApiError(`PDF engine error: ${(res.stderr || res.stdout || 'unknown error').slice(0, 300)}`, 500, 'pdf_engine');
  }
  return res.stdout.trim();
}

const compress: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a PDF file');
  const level = options.level || 'balanced';
  const before = file.buffer.length;
  const base = baseName(file.name);

  if (level === 'max') {
    const dpi = Math.min(200, Math.max(50, Number(options.dpi) || 110));
    const pages = await renderPdfPages(file.buffer, dpi, 'jpeg', 0.72);
    const src = await loadPdf(file.buffer);
    const { PDFDocument } = await loadPdfLib();
    const out = await PDFDocument.create();
    for (let i = 0; i < pages.length; i++) {
      const srcPage = src.getPage(i);
      const { width, height } = srcPage.getSize();
      const img = await out.embedJpg(pages[i].buffer);
      const page = out.addPage([width, height]);
      page.drawImage(img, { x: 0, y: 0, width, height });
    }
    out.setProducer('UTILITYX');
    const bytes = Buffer.from(await out.save());
    if (bytes.length >= before) {
      return {
        buffer: file.buffer,
        filename: `${base}-compressed.pdf`,
        mime: 'application/pdf',
        meta: { beforeBytes: before, afterBytes: before, savedBytes: 0 },
        note: `Rasterizing at ${dpi} DPI produced a larger file (${bytes.length} bytes) than the original, so the original PDF is returned unchanged. Try a lower DPI, or use lossless mode.`,
      };
    }
    return {
      buffer: bytes,
      filename: `${base}-compressed.pdf`,
      mime: 'application/pdf',
      meta: { beforeBytes: before, afterBytes: bytes.length, savedBytes: before - bytes.length, pages: pages.length, dpi },
      note: `Rasterized ${pages.length} pages at ${dpi} DPI. Text will no longer be selectable.`,
    };
  }

  let best: Buffer | null = null;
  if (await hasPikepdf()) {
    try {
      best = await withTempDir(async (dir) => {
        const inp = `${dir}/in.pdf`;
        const out = `${dir}/out.pdf`;
        fs.writeFileSync(inp, file.buffer);
        const python = process.env.PYTHON_PATH || 'python3';
        const script = `
import sys, pikepdf
src, dst, level = sys.argv[1], sys.argv[2], sys.argv[3]
pdf = pikepdf.open(src)
try:
    pdf.remove_unreferenced_resources()
except Exception:
    pass
if level == 'lossless':
    try:
        pdf.save(dst, compress_streams=True, object_stream_mode=pikepdf.ObjectStreamMode.preserve, recompress_flate=False)
    except Exception:
        pdf.save(dst, compress_streams=True)
else:
    try:
        pdf.save(dst, compress_streams=True, object_stream_mode=pikepdf.ObjectStreamMode.generate, recompress_flate=True)
    except Exception:
        pdf.save(dst, compress_streams=True, recompress_flate=True)
`;
        const res = await runCommand(python, ['-c', script, inp, out, level], { timeoutMs: 180000 });
        if (res.code !== 0 || !fs.existsSync(out)) return null;
        return fs.readFileSync(out);
      });
    } catch {
      best = null;
    }
  }
  // Fallback (or pick the smaller of pikepdf result and pdf-lib re-save)
  const doc = await loadPdf(file.buffer);
  const fallback = Buffer.from(await doc.save({ useObjectStreams: true }));
  if (!best || fallback.length < best.length) best = fallback;
  const after = best.length;
  const engine = (await hasPikepdf()) ? 'qpdf (pikepdf) + pdf-lib' : 'pdf-lib (pikepdf not installed)';
  if (after >= before) {
    return {
      buffer: file.buffer,
      filename: `${base}-compressed.pdf`,
      mime: 'application/pdf',
      meta: { beforeBytes: before, afterBytes: before, savedBytes: 0, engine },
      note: `This PDF is already well optimized (${before} bytes). The original file is returned unchanged. Try "Maximum" mode to rasterize pages.`,
    };
  }
  return {
    buffer: best,
    filename: `${base}-compressed.pdf`,
    mime: 'application/pdf',
    meta: { beforeBytes: before, afterBytes: after, savedBytes: before - after, engine },
    note: `Saved ${before - after} bytes (${((before - after) / before * 100).toFixed(1)}%) using ${engine}.`,
  };
};

const PY_PROTECT = `
import sys, pikepdf
src, dst, user, owner = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
pdf = pikepdf.open(src)
enc = pikepdf.Encryption(user=user, owner=owner, R=6, allow=pikepdf.Permissions(extract=True, modify_other=False, modify_assembly=True, modify_form=True, modify_annotation=True, print_highres=True, print_lowres=True))
try:
    pdf.save(dst, encryption=enc, object_stream_mode=pikepdf.ObjectStreamMode.generate)
except Exception:
    pdf.save(dst, encryption=enc)
`;

const PY_UNLOCK = `
import sys, pikepdf
src, dst, pw = sys.argv[1], sys.argv[2], sys.argv[3]
try:
    pdf = pikepdf.open(src, password=pw)
except pikepdf.PasswordError:
    print('PASSWORD_ERROR')
    sys.exit(0)
try:
    pdf.save(dst, compress_streams=True)
except Exception:
    pdf.save(dst)
`;

const protect: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a PDF file');
  const password = (options.password || '').trim();
  if (password.length < 1) throw new ApiError('Enter a password to protect the PDF.', 400, 'missing_password');
  if (password.length > 128) throw new ApiError('Password must be 128 characters or fewer.', 400, 'invalid_password');
  if (!(await hasPikepdf())) throw new ApiError('PDF encryption is not available on this server. Install pikepdf (pip install pikepdf) and restart.', 503, 'pdf_engine_unavailable');
  const base = baseName(file.name);
  const owner = (options.ownerPassword || '').trim() || password;
  const out = await withTempDir(async (dir) => {
    const inp = `${dir}/in.pdf`;
    const dst = `${dir}/out.pdf`;
    fs.writeFileSync(inp, file.buffer);
    await pikepdfRun(PY_PROTECT, [inp, dst, password, owner]);
    if (!fs.existsSync(dst)) throw new ApiError('Encryption failed. Is the PDF damaged or already encrypted?', 400, 'pdf_engine');
    return fs.readFileSync(dst);
  });
  return {
    buffer: out,
    filename: `${base}-protected.pdf`,
    mime: 'application/pdf',
    meta: { bytes: out.length, encryption: 'AES-256' },
    note: 'The PDF is encrypted with AES-256. Keep the password safe — it cannot be recovered.',
  };
};

const unlock: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a PDF file');
  if (!(await hasPikepdf())) throw new ApiError('PDF decryption is not available on this server. Install pikepdf (pip install pikepdf) and restart.', 503, 'pdf_engine_unavailable');
  const base = baseName(file.name);
  const password = options.password || '';
  const out = await withTempDir(async (dir) => {
    const inp = `${dir}/in.pdf`;
    const dst = `${dir}/out.pdf`;
    fs.writeFileSync(inp, file.buffer);
    const stdout = await pikepdfRun(PY_UNLOCK, [inp, dst, password]);
    if (stdout.includes('PASSWORD_ERROR')) throw new ApiError('Incorrect password. Enter the password that opens this PDF.', 400, 'wrong_password');
    if (!fs.existsSync(dst)) throw new ApiError('Could not unlock this PDF.', 400, 'pdf_engine');
    return fs.readFileSync(dst);
  });
  return {
    buffer: out,
    filename: `${base}-unlocked.pdf`,
    mime: 'application/pdf',
    meta: { bytes: out.length },
    note: 'Password protection removed. The file now opens without a password.',
  };
};

const rotate: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a PDF file');
  const { degrees } = await loadPdfLib();
  const doc = await loadPdf(file.buffer);
  const n = doc.getPageCount();
  const angle = ((Number(options.angle) || 90) % 360 + 360) % 360;
  const pages = options.pages?.trim() ? parsePageRanges(options.pages, n) : Array.from({ length: n }, (_, i) => i + 1);
  for (const p of pages) {
    const page = doc.getPage(p - 1);
    page.setRotation(degrees((page.getRotation().angle + angle) % 360));
  }
  const bytes = await doc.save();
  return {
    buffer: Buffer.from(bytes),
    filename: `${baseName(file.name)}-rotated.pdf`,
    mime: 'application/pdf',
    meta: { rotatedPages: pages.length, angle },
    note: `Rotated ${pages.length} of ${n} pages by ${angle}°.`,
  };
};

const pageNumbers: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a PDF file');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const doc = await loadPdf(file.buffer);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const n = pages.length;
  const start = Math.round(Number(options.start) || 1);
  const skipFirst = options.skipFirst === 'true' || options.skipFirst === 'on' || options.skipFirst === '1';
  const position = options.position || 'bottom-center';
  const format = options.format || 'n';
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
  const bytes = await doc.save();
  return {
    buffer: Buffer.from(bytes),
    filename: `${baseName(file.name)}-numbered.pdf`,
    mime: 'application/pdf',
    meta: { pages: n, start },
    note: `Added page numbers to ${skipFirst ? n - 1 : n} pages, starting at ${start}.`,
  };
};

const toText: Processor = async (files) => {
  const file = requireFile(files, 0, 'a PDF file');
  const { pages, numPages } = await extractPdfPages(file.buffer);
  const hasText = pages.some((p) => p.text.trim().length > 0);
  if (!hasText) throw new ApiError('No text layer was found. This PDF looks like a scan or images only, and OCR is not supported.', 422, 'no_text_layer');
  const text = pages.map((p, i) => (numPages > 1 ? `--- Page ${i + 1} ---\n${p.text}` : p.text)).join('\n\n');
  return {
    buffer: Buffer.from(text, 'utf8'),
    filename: `${baseName(file.name)}.txt`,
    mime: 'text/plain; charset=utf-8',
    meta: { pages: numPages, characters: text.length },
    note: `Extracted text from ${numPages} page${numPages === 1 ? '' : 's'}.`,
  };
};

const toWord: Processor = async (files) => {
  const file = requireFile(files, 0, 'a PDF file');
  const { Document, Packer, Paragraph, HeadingLevel, TextRun } = await import('docx');
  const { pages, numPages } = await extractPdfPages(file.buffer);
  const hasText = pages.some((p) => p.text.trim().length > 0);
  if (!hasText) throw new ApiError('No text layer was found. This PDF looks like a scan or images only, and OCR is not supported.', 422, 'no_text_layer');
  const children: import('docx').Paragraph[] = [];
  children.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(baseName(file.name))] }));
  pages.forEach((p, i) => {
    if (numPages > 1) children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(`Page ${i + 1}`)] }));
    for (const line of p.lines) {
      const content = line.join('   ').trim();
      if (content) children.push(new Paragraph({ children: [new TextRun(sanitizeWinAnsi(content))], spacing: { after: 120 } }));
    }
  });
  const doc = new Document({ sections: [{ properties: {}, children }] });
  const buffer = await Packer.toBuffer(doc);
  return {
    buffer: Buffer.from(buffer),
    filename: `${baseName(file.name)}.docx`,
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    meta: { pages: numPages },
    note: `Converted ${numPages} page${numPages === 1 ? '' : 's'} to an editable Word document. Images and complex layout are not included.`,
  };
};

const toExcel: Processor = async (files) => {
  const file = requireFile(files, 0, 'a PDF file');
  const ExcelJS = (await import('exceljs')).default;
  const { pages, numPages } = await extractPdfPages(file.buffer);
  const hasText = pages.some((p) => p.text.trim().length > 0);
  if (!hasText) throw new ApiError('No text layer was found. This PDF looks like a scan or images only, and OCR is not supported.', 422, 'no_text_layer');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'UTILITYX';
  pages.forEach((p, i) => {
    const ws = wb.addWorksheet(`Page ${i + 1}`.slice(0, 31));
    for (const line of p.lines) {
      const row = ws.addRow(line.map((cell) => {
        const t = cell.trim();
        if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
        return t;
      }));
      row.alignment = { vertical: 'top', wrapText: true };
    }
    const widths = new Map<number, number>();
    ws.eachRow((row) => {
      row.eachCell((cell, col) => {
        const len = String(cell.value ?? '').length + 2;
        widths.set(col, Math.min(60, Math.max(widths.get(col) || 10, len)));
      });
    });
    widths.forEach((w, col) => (ws.getColumn(col).width = w));
  });
  const arr = await wb.xlsx.writeBuffer();
  const rows = pages.reduce((s, p) => s + p.lines.length, 0);
  return {
    buffer: Buffer.from(arr as ArrayBuffer),
    filename: `${baseName(file.name)}.xlsx`,
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    meta: { pages: numPages, rows },
    note: `Wrote ${rows} rows from ${numPages} page${numPages === 1 ? '' : 's'} into an Excel workbook. Check the columns — layout is detected from text positions.`,
  };
};

const toJpg: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a PDF file');
  const { default: JSZip } = await import('jszip');
  const dpi = Math.min(300, Math.max(50, Number(options.dpi) || 150));
  const quality = Math.min(1, Math.max(0.3, (Number(options.quality) || 88) / 100));
  const pages = await renderPdfPages(file.buffer, dpi, 'jpeg', quality);
  const base = baseName(file.name);
  if (pages.length === 1) {
    return { buffer: pages[0].buffer, filename: `${base}-page-1.jpg`, mime: 'image/jpeg', meta: { pages: 1, dpi }, note: `Rendered 1 page at ${dpi} DPI.` };
  }
  const zip = new JSZip();
  for (const p of pages) zip.file(`${base}-page-${String(p.index).padStart(3, '0')}.jpg`, p.buffer);
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' });
  return { buffer: buf, filename: `${base}-images.zip`, mime: 'application/zip', meta: { pages: pages.length, dpi }, note: `Rendered ${pages.length} pages at ${dpi} DPI into a ZIP archive.` };
};

const fromImages: Processor = async (files, options) => {
  if (!files.length) throw new ApiError('Upload at least one image.', 400, 'missing_file');
  const { PDFDocument } = await loadPdfLib();
  const sharp = (await import('sharp')).default;
  const out = await PDFDocument.create();
  const pageSize = options.pageSize || 'fit';
  const margin = Math.max(0, Math.min(100, Number(options.margin) || 24));
  for (const file of files) {
    let buf = file.buffer;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    let isJpg = ext === 'jpg' || ext === 'jpeg';
    let isPng = ext === 'png';
    if (!isJpg && !isPng) {
      buf = await sharp(file.buffer).rotate().png().toBuffer();
      isPng = true;
    }
    const img = isPng ? await out.embedPng(buf) : await out.embedJpg(buf);
    if (pageSize === 'fit') {
      const page = out.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    } else {
      const [pw, ph] = pageSize === 'Letter' ? [612, 792] : [595.28, 841.89];
      const page = out.addPage([pw, ph]);
      const maxW = pw - margin * 2;
      const maxH = ph - margin * 2;
      const scale = Math.min(maxW / img.width, maxH / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
  }
  out.setProducer('UTILITYX');
  const bytes = await out.save();
  return {
    buffer: Buffer.from(bytes),
    filename: 'images.pdf',
    mime: 'application/pdf',
    meta: { images: files.length },
    note: `${files.length} image${files.length === 1 ? '' : 's'} converted into a ${files.length}-page PDF.`,
  };
};

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

function htmlToBlocks(html: string): { text: string; level: 0 | 1 | 2 | 3 }[] {
  let marked = html
    .replace(/<h1[^>]*>/gi, '\n[[H1]]')
    .replace(/<h2[^>]*>/gi, '\n[[H2]]')
    .replace(/<h3[^>]*>/gi, '\n[[H3]]')
    .replace(/<\/h[1-3]>/gi, '[[/H]]\n')
    .replace(/<li[^>]*>/gi, '\n[[LI]]')
    .replace(/<\/li>/gi, '[[/LI]]\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '  ')
    .replace(/<[^>]+>/g, '');
  marked = decodeEntities(marked);
  const blocks: { text: string; level: 0 | 1 | 2 | 3 }[] = [];
  for (let raw of marked.split('\n')) {
    raw = raw.replace(/\[\[\/?LI\]\]/g, '');
    let level: 0 | 1 | 2 | 3 = 0;
    const h1 = raw.match(/\[\[H(\d)\]\]/);
    if (h1) level = Number(h1[1]) as 1 | 2 | 3;
    const text = raw.replace(/\[\[\/?H[13]?\]\]/g, '').trim();
    if (text) blocks.push({ text, level });
  }
  return blocks;
}

const wordToPdf: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a .docx file');
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const mammoth = await import('mammoth');
  let html = '';
  try {
    const res = await mammoth.convertToHtml({ buffer: file.buffer });
    html = res.value || '';
  } catch (e) {
    throw new ApiError(`Could not read this Word file. Only .docx files are supported. (${(e as Error).message})`, 400, 'invalid_docx');
  }
  const blocks = htmlToBlocks(html);
  if (!blocks.length) throw new ApiError('The Word document appears to be empty.', 422, 'empty_document');
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [pw, ph] = (options.pageSize || 'A4') === 'Letter' ? [612, 792] : [595.28, 841.89];
  const margin = 56;
  const maxWidth = pw - margin * 2;
  let page = pdf.addPage([pw, ph]);
  let y = ph - margin;
  const newPage = () => {
    page = pdf.addPage([pw, ph]);
    y = ph - margin;
  };
  const wrap = (text: string, font: typeof regular, size: number): string[] => {
    const wordsArr = sanitizeWinAnsi(text).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = '';
    for (const w of wordsArr) {
      const test = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > maxWidth && line) {
        lines.push(line);
        line = w;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  };
  for (const block of blocks) {
    const size = block.level === 1 ? 20 : block.level === 2 ? 16 : block.level === 3 ? 13 : 11;
    const font = block.level ? bold : regular;
    const lineHeight = size * 1.45;
    if (block.level) y -= 6;
    for (const line of wrap(block.text, font, size)) {
      if (y - lineHeight < margin) newPage();
      y -= lineHeight;
      page.drawText(line, { x: margin, y, size, font, color: rgb(0.09, 0.14, 0.33) });
    }
    if (block.level) y -= 4;
  }
  pdf.setTitle(baseName(file.name));
  pdf.setProducer('UTILITYX Word to PDF');
  const bytes = await pdf.save();
  return {
    buffer: Buffer.from(bytes),
    filename: `${baseName(file.name)}.pdf`,
    mime: 'application/pdf',
    meta: { blocks: blocks.length, pages: pdf.getPageCount() },
    note: 'Typeset from your Word text. Images, tables styling, colours and fonts from the original document are not reproduced.',
  };
};

export const PDF_OPS: Record<string, Processor> = {
  'pdf:merge': merge,
  'pdf:split': split,
  'pdf:compress': compress,
  'pdf:protect': protect,
  'pdf:unlock': unlock,
  'pdf:rotate': rotate,
  'pdf:page-numbers': pageNumbers,
  'pdf:to-text': toText,
  'pdf:to-word': toWord,
  'pdf:to-excel': toExcel,
  'pdf:to-jpg': toJpg,
  'pdf:from-images': fromImages,
  'office:word-to-pdf': wordToPdf,
};

void (null as unknown as ProcessorResult);
