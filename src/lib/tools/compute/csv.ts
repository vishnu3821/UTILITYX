/** RFC-4180 style CSV parser and serializer utilities shared by several tools. */

export function parseCsvInternal(
  text: string,
  header: boolean
): { data: Record<string, unknown>[]; columns: string[]; error?: string } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r') {
      // ignore; handled by \n
    } else if (c === '\n') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (inQuotes) return { data: [], columns: [], error: 'CSV has an unclosed quote.' };

  const cleaned = rows.filter((r) => r.length > 1 || (r[0] ?? '').trim() !== '');
  if (!cleaned.length) return { data: [], columns: [], error: 'No rows found.' };

  let columns: string[];
  let bodyRows: string[][];
  if (header) {
    columns = cleaned[0].map((h, i) => h.trim() || `column_${i + 1}`);
    bodyRows = cleaned.slice(1);
  } else {
    const width = Math.max(...cleaned.map((r) => r.length));
    columns = Array.from({ length: width }, (_, i) => `column_${i + 1}`);
    bodyRows = cleaned;
  }

  const data = bodyRows.map((r) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      const raw = (r[i] ?? '').trim();
      if (raw === '') obj[col] = '';
      else if (/^-?\d+(\.\d+)?$/.test(raw) && Number.isSafeInteger(Number(raw)) === (raw.indexOf('.') === -1)) obj[col] = Number(raw);
      else obj[col] = raw;
    });
    return obj;
  });

  return { data, columns };
}

export function parseCsvWithDelimiter(text: string, delimiter: string, header = true): { data: Record<string, unknown>[]; columns: string[]; error?: string } {
  if (delimiter === ',') return parseCsvInternal(text, header);
  // Normalise a different delimiter to comma while respecting quoted fields.
  let out = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') inQuotes = !inQuotes;
    if (!inQuotes && c === delimiter) out += ',';
    else if (!inQuotes && delimiter === '\t' && c === ',') out += ' ';
    else out += c;
  }
  return parseCsvInternal(out, header);
}

export function toCsv(rows: (string | number | null | undefined)[][], delimiter = ','): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    if (s.includes('"') || s.includes('\n') || s.includes('\r') || s.includes(delimiter)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return rows.map((r) => r.map(esc).join(delimiter)).join('\r\n');
}
