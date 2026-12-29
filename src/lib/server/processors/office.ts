import { ApiError } from '../api';
import { type Processor, type ProcessorFile, baseName } from './pdf';
import { parseCsvWithDelimiter, toCsv } from '@/lib/tools/compute/csv';

function requireFile(files: ProcessorFile[], index = 0, label = 'a file'): ProcessorFile {
  const f = files[index];
  if (!f) throw new ApiError(`Please upload ${label}.`, 400, 'missing_file');
  return f;
}

const zipCreate: Processor = async (files, options) => {
  if (!files.length) throw new ApiError('Upload at least one file to zip.', 400, 'missing_file');
  if (files.length > 50) throw new ApiError('You can add up to 50 files to one archive.', 400, 'too_many_files');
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
    zip.file(name, f.buffer);
  }
  const rawName = (options.name || 'archive').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'archive';
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const total = files.reduce((s, f) => s + f.buffer.length, 0);
  return {
    buffer: buf,
    filename: `${rawName}.zip`,
    mime: 'application/zip',
    meta: { files: files.length, uncompressedBytes: total, zipBytes: buf.length },
    note: `${files.length} file${files.length === 1 ? '' : 's'} compressed from ${(total / 1024).toFixed(1)} KB to ${(buf.length / 1024).toFixed(1)} KB.`,
  };
};

const zipExtract: Processor = async (files) => {
  const file = requireFile(files, 0, 'a ZIP file');
  const { default: JSZip } = await import('jszip');
  let zip: import('jszip');
  try {
    zip = await JSZip.loadAsync(file.buffer);
  } catch (e) {
    throw new ApiError('Could not open this ZIP file. It may be damaged or password protected (encrypted archives are not supported).', 400, 'invalid_zip');
  }
  const entries: { path: string; data: Buffer }[] = [];
  let skipped = 0;
  let totalBytes = 0;
  const MAX_TOTAL = 300 * 1024 * 1024;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const originalPath = entry.name;
    if (originalPath.startsWith('/') || originalPath.includes('\\') || originalPath.split('/').includes('..')) {
      skipped++;
      continue;
    }
    if (originalPath.startsWith('__MACOSX/') || originalPath.split('/').pop()?.startsWith('._')) {
      skipped++;
      continue;
    }
    const data = Buffer.from(await entry.async('uint8array'));
    totalBytes += data.length;
    if (totalBytes > MAX_TOTAL) throw new ApiError('The archive expands to more than 300 MB, which is too large to extract here.', 413, 'too_large');
    entries.push({ path: originalPath, data });
  }
  if (!entries.length) throw new ApiError('This ZIP archive contains no extractable files.', 422, 'empty_zip');
  const table = {
    columns: ['File', 'Size (bytes)'],
    rows: entries.slice(0, 200).map((e) => [e.path, e.data.length]),
  };
  if (entries.length === 1) {
    const only = entries[0];
    const safeName = only.path.split('/').pop() || 'extracted-file';
    return {
      buffer: only.data,
      filename: safeName,
      mime: guessMime(safeName),
      table,
      meta: { files: 1, skipped },
      note: `Extracted 1 file from the archive${skipped ? ` (${skipped} unsafe or metadata entries skipped)` : ''}.`,
    };
  }
  const out = new JSZip();
  for (const e of entries) out.file(e.path, e.data);
  const buf = await out.generateAsync({ type: 'nodebuffer', compression: 'STORE' });
  return {
    buffer: buf,
    filename: `${baseName(file.name)}-extracted.zip`,
    mime: 'application/zip',
    table,
    meta: { files: entries.length, skipped, bytes: buf.length },
    note: `Extracted ${entries.length} files into a clean ZIP archive${skipped ? ` (${skipped} unsafe or metadata entries skipped)` : ''}. The table lists every file inside.`,
  };
};

function guessMime(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    txt: 'text/plain; charset=utf-8', csv: 'text/csv', json: 'application/json', xml: 'application/xml', html: 'text/html; charset=utf-8',
    mp3: 'audio/mpeg', mp4: 'video/mp4', wav: 'audio/wav', zip: 'application/zip', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', md: 'text/markdown; charset=utf-8', css: 'text/css', js: 'text/javascript',
  };
  return map[ext] || 'application/octet-stream';
}

const csvToExcel: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a CSV file');
  const ExcelJS = (await import('exceljs')).default;
  const delimiter = options.delimiter === 'tab' ? '\t' : options.delimiter === ';' ? ';' : ',';
  const text = file.buffer.toString('utf8');
  const parsed = parseCsvWithDelimiter(text, delimiter, false);
  if (parsed.error) throw new ApiError(`CSV error: ${parsed.error}`, 400, 'invalid_csv');
  // Use first row as header if it has no numbers only.
  const allRows = [parsed.columns, ...parsed.data.map((r) => parsed.columns.map((c) => r[c]))];
  const wb = new ExcelJS.Workbook();
  wb.creator = 'UTILITYX';
  const ws = wb.addWorksheet((options.sheetName || 'Sheet1').replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'Sheet1');
  for (const row of allRows) {
    ws.addRow(row.map((v) => {
      if (typeof v === 'number') return v;
      const s = String(v ?? '');
      if (s !== '' && /^-?\d+(\.\d+)?$/.test(s.trim())) {
        const n = Number(s);
        if (Number.isFinite(n) && Math.abs(n) < 1e15) return n;
      }
      return s;
    }));
    if (allRows.indexOf(row) === 0) ws.getRow(ws.rowCount).font = { bold: true };
  }
  ws.columns?.forEach((col, i) => {
    let max = 10;
    ws.eachRow((row) => {
      const v = row.getCell(i + 1).value;
      max = Math.max(max, String(v ?? '').length + 2);
    });
    col.width = Math.min(60, max);
  });
  const arr = await wb.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(arr as ArrayBuffer),
    filename: `${baseName(file.name)}.xlsx`,
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    meta: { rows: allRows.length, columns: parsed.columns.length },
    note: `Converted ${allRows.length} rows and ${parsed.columns.length} columns to Excel. Numeric cells were typed as numbers.`,
  };
};

function cellToText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if ('richText' in v && Array.isArray(v.richText)) return (v.richText as { text?: string }[]).map((r) => r.text || '').join('');
    if ('result' in v) return cellToText(v.result);
    if ('text' in v) return cellToText(v.text);
    if ('error' in v) return String(v.error);
    return JSON.stringify(v);
  }
  return String(value);
}

const excelToCsv: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'an Excel file (.xlsx)');
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(file.buffer as unknown as ArrayBuffer);
  } catch (e) {
    throw new ApiError('Could not read this Excel file. Only .xlsx and .xlsm files are supported (not old .xls).', 400, 'invalid_xlsx');
  }
  const sheets = wb.worksheets;
  if (!sheets.length) throw new ApiError('The workbook has no sheets.', 422, 'empty_workbook');
  const delimiter = options.delimiter === 'tab' ? '\t' : options.delimiter === ';' ? ';' : ',';
  const wanted = (options.sheet || '').trim();
  let ws = sheets[0];
  if (wanted) {
    const found = sheets.find((s) => s.name.toLowerCase() === wanted.toLowerCase());
    if (!found) throw new ApiError(`Sheet "${wanted}" was not found. Available sheets: ${sheets.map((s) => s.name).join(', ')}.`, 400, 'sheet_not_found');
    ws = found;
  }
  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const values: string[] = [];
    const count = row.cellCount;
    for (let c = 1; c <= count; c++) values.push(cellToText(row.getCell(c).value));
    rows.push(values);
  });
  if (!rows.length) throw new ApiError(`Sheet "${ws.name}" is empty.`, 422, 'empty_sheet');
  const csv = toCsv(rows, delimiter);
  return {
    buffer: Buffer.from('\uFEFF' + csv, 'utf8'),
    filename: `${baseName(file.name)}-${ws.name.replace(/[^a-zA-Z0-9_-]+/g, '-')}.csv`,
    mime: 'text/csv; charset=utf-8',
    meta: { rows: rows.length, sheet: ws.name, sheets: sheets.map((s) => s.name) },
    note: `Converted sheet "${ws.name}" (${rows.length} rows) to CSV.${sheets.length > 1 ? ` The workbook has ${sheets.length} sheets; change the sheet name field to export another one.` : ''}`,
  };
};

export const OFFICE_OPS: Record<string, Processor> = {
  'archive:zip-create': zipCreate,
  'archive:zip-extract': zipExtract,
  'data:csv-to-excel': csvToExcel,
  'data:excel-to-csv': excelToCsv,
};
