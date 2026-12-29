'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, CopyButton, Spinner, useDebounced } from './ui';
import { downloadBlob } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

/* ============================ Test Data Generator ============================ */

const FIRST = ['Aisha', 'Liam', 'Sofia', 'Noah', 'Priya', 'Mateo', 'Chloe', 'Omar', 'Hana', 'Ethan', 'Zara', 'Lucas', 'Maya', 'Arjun', 'Ella', 'Kenji', 'Nora', 'Diego', 'Amara', 'Felix'];
const LAST = ['Khan', 'Smith', 'Garcia', 'Chen', 'Patel', 'Muller', 'Silva', 'Okafor', 'Tanaka', 'Ali', 'Johnson', 'Rossi', 'Kim', 'Hassan', 'Brown', 'Lopez', 'Singh', 'Wilson', 'Costa', 'Ivanov'];
const CITIES: [string, string][] = [['New York', 'USA'], ['London', 'UK'], ['Berlin', 'Germany'], ['Toronto', 'Canada'], ['Sydney', 'Australia'], ['Mumbai', 'India'], ['Karachi', 'Pakistan'], ['Lagos', 'Nigeria'], ['Tokyo', 'Japan'], ['Dubai', 'UAE'], ['Paris', 'France'], ['São Paulo', 'Brazil'], ['Singapore', 'Singapore'], ['Cape Town', 'South Africa'], ['Madrid', 'Spain']];
const COMPANIES = ['Northwind Labs', 'BluePeak Systems', 'Lumen Works', 'Vertex Retail', 'Pioneer Digital', 'Cobalt Studio', 'Nimbus Cloud', 'Orbit Foods', 'Summit Logistics', 'BrightWave Media'];
const PRODUCTS = ['Wireless Headphones', 'Mechanical Keyboard', 'Smart Watch', 'Coffee Grinder', 'Yoga Mat', 'Desk Lamp', 'Running Shoes', 'Water Bottle', 'Bluetooth Speaker', 'Notebook Set', 'USB-C Hub', 'Backpack'];
const PCT = ['Electronics', 'Home', 'Sports', 'Office', 'Audio', 'Fashion'];
const JOBS: [string, string][] = [['Software Engineer', 'Engineering'], ['Product Designer', 'Design'], ['Data Analyst', 'Data'], ['Marketing Manager', 'Marketing'], ['Support Specialist', 'Operations'], ['Accountant', 'Finance'], ['Sales Lead', 'Sales'], ['HR Partner', 'People']];
const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const int = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const isoDate = (fromYear = 2022) => {
  const start = new Date(fromYear, 0, 1).getTime();
  const end = Date.now();
  return new Date(start + Math.random() * (end - start)).toISOString().slice(0, 10);
};
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '.');

type Row = Record<string, string | number | boolean>;

function makeRows(type: string, count: number): Row[] {
  const rows: Row[] = [];
  for (let i = 0; i < count; i++) {
    const first = pick(FIRST);
    const last = pick(LAST);
    const [city, country] = pick(CITIES);
    const company = pick(COMPANIES);
    const year = int(2019, 2026);
    if (type === 'user') {
      rows.push({ id: i + 1, firstName: first, lastName: last, email: `${slug(first)}.${slug(last)}${int(1, 99)}@example.com`, phone: `+1-555-${int(100, 999)}-${int(1000, 9999)}`, username: `${slug(first)}_${slug(last)}${int(10, 999)}`, address: `${int(10, 999)} ${pick(['Maple', 'Oak', 'Cedar', 'Park', 'Lake', 'Hill'])} Street`, city, country, company, dateJoined: isoDate(), isActive: Math.random() > 0.2 });
    } else if (type === 'product') {
      const name = pick(PRODUCTS);
      rows.push({ sku: `SKU-${year}-${int(1000, 9999)}`, name, category: pick(PCT), price: Number((int(500, 29900) / 100).toFixed(2)), stock: int(0, 500), rating: Number((3 + Math.random() * 2).toFixed(1)), createdAt: isoDate() });
    } else if (type === 'order') {
      const qty = int(1, 5);
      const price = int(800, 19900) / 100;
      rows.push({ orderId: `ORD-${int(100000, 999999)}`, customer: `${first} ${last}`, email: `${slug(first)}.${slug(last)}@example.com`, product: pick(PRODUCTS), quantity: qty, total: Number((qty * price).toFixed(2)), status: pick(STATUSES), orderDate: isoDate(2024) });
    } else if (type === 'employee') {
      const [jobTitle, department] = pick(JOBS);
      rows.push({ employeeId: `EMP-${int(1000, 9999)}`, fullName: `${first} ${last}`, jobTitle, department, email: `${slug(first)}.${slug(last)}@${slug(company)}.example`, salary: int(38000, 145000), hireDate: isoDate(2015) });
    } else {
      rows.push({ contactId: int(100, 9999), name: `${first} ${last}`, email: `${slug(first)}.${slug(last)}@mail.example`, phone: `+44-20-${int(1000, 9999)}-${int(1000, 9999)}`, company, city, country, notes: pick(['Met at conference', 'Referred by a friend', 'Requested a demo', 'Newsletter subscriber', 'Existing customer']) });
    }
  }
  return rows;
}

function toCsv(rows: Row[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v: string | number | boolean) => `"${String(v).replace(/"/g, '""')}"`;
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}
function toSql(rows: Row[], table: string): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const val = (v: string | number | boolean) => (typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : `'${String(v).replace(/'/g, "''")}'`);
  return [`CREATE TABLE ${table} (${cols.map((c) => `${c} ${typeof rows[0][c] === 'number' ? (Number.isInteger(rows[0][c]) ? 'INTEGER' : 'DECIMAL(10,2)') : typeof rows[0][c] === 'boolean' ? 'BOOLEAN' : 'VARCHAR(255)'}`).join(', ')});`, ...rows.map((r) => `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => val(r[c])).join(', ')});`)].join('\n');
}

export function TestDataGenerator() {
  const [type, setType] = useState('user');
  const [count, setCount] = useState(10);
  const [format, setFormat] = useState<'json' | 'csv' | 'sql'>('json');
  const [auto, setAuto] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const { record } = useToolRuntime();

  const generate = useCallback((t = type, n = count) => {
    const r = makeRows(t, Math.min(200, Math.max(1, n)));
    setRows(r);
    record(`${r.length} ${t} test records as ${format.toUpperCase()}`, 'success');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, count, format, record]);

  useEffect(() => {
    if (auto) generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  const output = useMemo(() => {
    if (!rows.length) return '';
    if (format === 'json') return JSON.stringify(rows, null, 2);
    if (format === 'csv') return toCsv(rows);
    return toSql(rows, type === 'user' ? 'users' : type === 'order' ? 'orders' : `${type}s`);
  }, [rows, format, type]);

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-4 sm:items-end">
        <div>
          <label className="label" htmlFor="td-type">Record type</label>
          <select id="td-type" className="input" value={type} onChange={(e) => { setType(e.target.value); if (auto) { /* regenerated by effect below */ } }}>
            <option value="user">Users</option>
            <option value="product">Products</option>
            <option value="order">Orders</option>
            <option value="employee">Employees</option>
            <option value="contact">Contacts</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="td-count">Number of records</label>
          <input id="td-count" type="number" className="input" min={1} max={200} value={count} onChange={(e) => setCount(Math.min(200, Math.max(1, Number(e.target.value) || 1)))} />
        </div>
        <div>
          <label className="label" htmlFor="td-format">Format</label>
          <select id="td-format" className="input" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
            <option value="json">JSON</option>
            <option value="csv">CSV</option>
            <option value="sql">SQL INSERT</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-primary flex-1" onClick={() => generate()}><Icon name="RefreshCw" size={15} /> Generate</button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Regenerate automatically when options change</label>
        <span className="text-xs text-muted">{rows.length} records · {new Blob([output]).size} bytes</span>
      </div>
      {rows.length > 0 ? (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyButton text={output} label={format === 'json' ? 'Copy JSON' : format === 'csv' ? 'Copy CSV' : 'Copy SQL'} />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadBlob(`test-${type}s.${format === 'sql' ? 'sql' : format}`, new Blob([output], { type: format === 'json' ? 'application/json' : format === 'csv' ? 'text/csv' : 'text/plain' }))}><Icon name="Download" size={14} /> Download .{format === 'sql' ? 'sql' : format}</button>
          </div>
          <div className="mt-3">
            {format === 'json' && rows.length <= 5 ? (
              <pre className="max-h-96 overflow-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-[12px] leading-relaxed text-slate-800 scrollbar-thin">{output}</pre>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="max-h-96 overflow-auto scrollbar-thin">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr>{Object.keys(rows[0]).map((k) => <th key={k} className="whitespace-nowrap px-3 py-2 font-semibold">{k}</th>)}</tr></thead>
                    <tbody>{rows.slice(0, 50).map((r, i) => <tr key={i} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">{Object.values(r).map((v, j) => <td key={j} className="max-w-[220px] truncate px-3 py-1.5 text-slate-700">{String(v)}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              </div>
            )}
            {rows.length > 50 && <p className="mt-1.5 text-xs text-muted">Preview shows the first 50 rows. Copy or download for all {rows.length} records.</p>}
          </div>
        </>
      ) : (
        <div className="mt-4"><Alert type="info">Click Generate to create records.</Alert></div>
      )}
    </div>
  );
}

/* ============================ Barcode Generator ============================ */

const BARCODE_TYPES: Record<string, { bcid: string; label: string; hint: string; valid: (v: string) => string | null }> = {
  code128: { bcid: 'code128', label: 'CODE 128 (any text)', hint: 'Letters, numbers and symbols', valid: (v) => (v.length ? null : 'Enter a value.') },
  code39: { bcid: 'code39', label: 'Code 39', hint: 'Uppercase A–Z, 0–9, - . space $ / + %', valid: (v) => (/^[A-Z0-9\-. $/+%]+$/.test(v) ? null : 'Code 39 allows uppercase letters, digits and - . space $ / + % only.') },
  ean13: { bcid: 'ean13', label: 'EAN-13 (retail)', hint: '12 or 13 digits — check digit added automatically', valid: (v) => (/^\d{12,13}$/.test(v) ? null : 'EAN-13 needs 12 digits (we add the check digit) or 13 digits with a valid check digit.') },
  ean8: { bcid: 'ean8', label: 'EAN-8 (small retail)', hint: '7 or 8 digits', valid: (v) => (/^\d{7,8}$/.test(v) ? null : 'EAN-8 needs 7 digits (we add the check digit) or 8 digits.') },
  upca: { bcid: 'upca', label: 'UPC-A (North America)', hint: '11 or 12 digits', valid: (v) => (/^\d{11,12}$/.test(v) ? null : 'UPC-A needs 11 digits (we add the check digit) or 12 digits.') },
};

function withCheckDigit(digits: string, type: string): string {
  if (type === 'ean13' && digits.length === 12) {
    const sum = digits.split('').reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
    return digits + ((10 - (sum % 10)) % 10);
  }
  if (type === 'ean8' && digits.length === 7) {
    const sum = digits.split('').reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
    return digits + ((10 - (sum % 10)) % 10);
  }
  if (type === 'upca' && digits.length === 11) {
    const sum = digits.split('').reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
    return digits + ((10 - (sum % 10)) % 10);
  }
  return digits;
}

export function BarcodeGenerator() {
  const [type, setType] = useState('code128');
  const [value, setValue] = useState('UTILITYX-2026');
  const [scale, setScale] = useState(3);
  const [height, setHeight] = useState(14);
  const [showText, setShowText] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const debounced = useDebounced(value, 250);
  const { record } = useToolRuntime();
  const last = useRef('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const v = type === 'code39' ? debounced.trim().toUpperCase() : debounced.trim();
      const def = BARCODE_TYPES[type];
      setReady(false);
      if (!v) { setError(null); return; }
      const problem = def.valid(v);
      if (problem) { setError(problem); return; }
      setBusy(true);
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mod: any = await import('bwip-js/browser');
        const bwipjs = mod.default || mod;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const text = withCheckDigit(v, type);
        bwipjs.toCanvas(canvas, { bcid: def.bcid, text, scale, height, includetext: showText, textxalign: 'center', textsize: 11, backgroundcolor: 'FFFFFF', paddingwidth: 8, paddingheight: 8 });
        if (cancelled) return;
        setError(null);
        setReady(true);
        const sig = `${type}|${text}|${scale}|${height}|${showText}`;
        if (sig !== last.current) {
          last.current = sig;
          record(`Barcode ${def.label} (${text})`, 'success');
        }
      } catch (e) {
        if (!cancelled) {
          const msg = (e as Error).message || '';
          setError(/bad number|invalid|unable|bad character/i.test(msg) ? `This value is not valid for ${def.label}. ${def.hint}.` : `Could not create the barcode: ${msg}`);
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [debounced, type, scale, height, showText, record]);

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="bc-type">Barcode type</label>
              <select id="bc-type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(BARCODE_TYPES).map(([k, d]) => <option key={k} value={k}>{d.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="bc-val">Value to encode</label>
              <input id="bc-val" className="input font-mono" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 590123412345" />
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted">{BARCODE_TYPES[type].hint}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="bc-scale">Bar width / size <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{scale}×</span></label>
              <input id="bc-scale" type="range" min={1} max={6} step={1} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full" />
            </div>
            <div>
              <label className="label" htmlFor="bc-height">Bar height <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{height} mm</span></label>
              <input id="bc-height" type="range" min={6} max={30} step={1} value={height} onChange={(e) => setHeight(Number(e.target.value))} className="w-full" />
            </div>
          </div>
          <label className="flex w-fit cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-700"><input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} /> Show the value under the bars</label>
          <p className="text-xs text-muted">Barcodes are drawn locally with bwip-js. Retail codes (EAN/UPC) get a valid check digit. Always test printed barcodes with a real scanner before publishing.</p>
        </div>
        <div className="flex flex-col items-center gap-3">
          <div className={`grid min-h-[170px] min-w-[260px] place-items-center overflow-auto rounded-3xl border border-slate-200 bg-white p-4 ${error ? 'opacity-40' : ''}`}>
            {busy && !ready ? <Spinner /> : null}
            <canvas ref={canvasRef} className={`${ready ? 'block' : 'hidden'} h-auto max-w-full`} aria-label="Generated barcode" />
            {!busy && !ready && !error && <p className="text-sm text-muted">Enter a value to draw the barcode</p>}
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!ready}
            onClick={() => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              canvas.toBlob((b) => { if (b) downloadBlob(`barcode-${type}-${Date.now()}.png`, b); }, 'image/png');
            }}
          >
            <Icon name="Download" size={15} /> Download PNG
          </button>
        </div>
      </div>
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
    </div>
  );
}

/* ============================ Color helpers ============================ */

type HSL = [number, number, number];
function hexToHsl(hex: string): HSL {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return [217, 91, 60];
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hh = ((h % 360) + 360) % 360 / 360;
  const ss = Math.min(100, Math.max(0, s)) / 100;
  const ll = Math.min(100, Math.max(0, l)) / 100;
  if (ss === 0) {
    const v = Math.round(ll * 255);
    return [v, v, v];
  }
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const hue = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [Math.round(hue(hh + 1 / 3) * 255), Math.round(hue(hh) * 255), Math.round(hue(hh - 1 / 3) * 255)];
}
const rgbHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

/* ============================ Color Palette Generator ============================ */

const HARMONIES: Record<string, { label: string; offsets: number[]; satMul?: number[]; lightMul?: number[] }> = {
  analogous: { label: 'Analogous (neighbours)', offsets: [-40, -20, 0, 20, 40] },
  complementary: { label: 'Complementary', offsets: [0, 15, 0, 180, 195], lightMul: [0.78, 1.05, 1.15, 1.05, 0.78] },
  triadic: { label: 'Triadic', offsets: [0, 120, 240, 120, 240], lightMul: [0.85, 0.95, 1.0, 1.15, 1.28] },
  split: { label: 'Split complementary', offsets: [0, 150, 210, 150, 210], lightMul: [0.85, 1.0, 0.95, 1.15, 1.28] },
  monochromatic: { label: 'Monochromatic', offsets: [0, 0, 0, 0, 0], lightMul: [0.38, 0.56, 0.74, 0.9, 1.12] },
  tetradic: { label: 'Tetradic (square)', offsets: [0, 90, 180, 270, 180], lightMul: [0.85, 1.0, 1.05, 0.95, 1.2] },
  shades: { label: 'Shades & tints', offsets: [0, 0, 0, 0, 0], satMul: [1, 1, 1, 0.8, 0.6], lightMul: [0.22, 0.38, 0.55, 0.78, 1.25] },
};

export function ColorPaletteGenerator() {
  const [base, setBase] = useState('#2563EB');
  const [harmony, setHarmony] = useState('analogous');
  const [seed, setSeed] = useState(0);
  const { record } = useToolRuntime();
  const last = useRef('');

  const colors = useMemo(() => {
    const h = (seed * 137.508) % 360;
    const [bh, bs, bl] = hexToHsl(base);
    const def = HARMONIES[harmony] || HARMONIES.analogous;
    return def.offsets.map((off, i) => {
      const hue = bh + off + (harmony === 'monochromatic' || harmony === 'shades' ? 0 : (seed % 4) * 6);
      const sat = Math.min(96, Math.max(18, bs * (def.satMul ? def.satMul[i] : 1)));
      const light = Math.min(92, Math.max(8, bl * (def.lightMul ? def.lightMul[i] : 1)));
      const rgb = hslToRgb(hue + h * 0.001, sat, light);
      return { hsl: `hsl(${Math.round(hue)}, ${Math.round(sat)}%, ${Math.round(light)}%)`, rgb: `rgb(${rgb.join(', ')})`, hex: rgbHex(rgb[0], rgb[1], rgb[2]) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, harmony, seed]);

  useEffect(() => {
    const sig = colors.map((c) => c.hex).join(',');
    if (sig !== last.current) {
      last.current = sig;
      record(`Palette ${colors[0].hex} → ${colors[4].hex}`, 'success');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colors]);

  const css = `:root {\n${colors.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join('\n')}\n}`;
  const allText = colors.map((c, i) => `Color ${i + 1}: ${c.hex} | ${c.rgb} | ${c.hsl}`).join('\n');

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-[auto_1fr_auto_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="cp-base">Base color</label>
          <input id="cp-base" type="color" value={base} onChange={(e) => setBase(e.target.value)} className="h-11 w-20 cursor-pointer rounded-xl border border-slate-200 bg-white p-1" />
        </div>
        <div>
          <label className="label" htmlFor="cp-harm">Harmony</label>
          <select id="cp-harm" className="input" value={harmony} onChange={(e) => { setHarmony(e.target.value); setSeed(0); }}>
            {Object.entries(HARMONIES).map(([k, h]) => <option key={k} value={k}>{h.label}</option>)}
          </select>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => setSeed((s) => s + 1)}><Icon name="Shuffle" size={15} /> Vary</button>
        <button type="button" className="btn btn-primary" onClick={() => { const hex = '#' + Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join(''); setBase(hex); setSeed(0); }}><Icon name="Dices" size={15} /> Random base</button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {colors.map((c, i) => {
          const [r, g, b] = c.rgb.match(/\d+/g)!.map(Number);
          const light = (r * 299 + g * 587 + b * 114) / 1000 > 150;
          return (
            <div key={i} className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
              <div className="relative grid h-32 place-items-center" style={{ background: c.hex }}>
                <span className={`text-[11px] font-bold uppercase tracking-widest ${light ? 'text-slate-900/50' : 'text-white/70'}`}>{i === 0 ? 'Base' : `0${i + 1}`}</span>
                <CopyButton text={c.hex} label="" className={`absolute right-2 top-2 btn btn-sm !rounded-lg !px-2 !py-1.5 backdrop-blur ${light ? '!border-slate-900/10 !bg-white/60 !text-slate-900' : '!border-white/20 !bg-white/15 !text-white hover:!bg-white/25'}`} />
              </div>
              <div className="space-y-1 bg-white p-3">
                {[['HEX', c.hex], ['RGB', c.rgb], ['HSL', c.hsl]].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</span>
                    <button type="button" className="truncate font-mono text-[11px] font-semibold text-slate-700 hover:text-brand" title={`Copy ${v}`} onClick={() => { navigator.clipboard?.writeText(v).catch(() => {}); record(`Copied ${v}`, 'success'); }}>{v}</button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <CopyButton text={allText} label="Copy all values" />
        <CopyButton text={css} label="Copy CSS variables" />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadBlob(`palette-${colors[0].hex.slice(1)}.txt`, new Blob([`${css}\n\n${allText}\n`], { type: 'text/plain' }))}><Icon name="Download" size={14} /> Download palette</button>
      </div>
    </div>
  );
}

/* ============================ Gradient Generator ============================ */

export function GradientGenerator() {
  const [type, setType] = useState<'linear' | 'radial'>('linear');
  const [angle, setAngle] = useState(135);
  const [c1, setC1] = useState('#2563EB');
  const [c2, setC2] = useState('#38BDF8');
  const [c3, setC3] = useState('#A78BFA');
  const [useThird, setUseThird] = useState(false);
  const [mid, setMid] = useState(50);
  const previewRef = useRef<HTMLDivElement>(null);

  const css = useMemo(() => {
    const stops = useThird ? `${c1}, ${c2} ${mid}%, ${c3}` : `${c1}, ${c2}`;
    return type === 'linear' ? `background: linear-gradient(${angle}deg, ${stops});` : `background: radial-gradient(circle at center, ${stops});`;
  }, [type, angle, c1, c2, c3, useThird, mid]);

  const randomize = () => {
    const rand = () => '#' + Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
    setC1(rand()); setC2(rand()); setC3(rand()); setAngle(Math.floor(Math.random() * 361));
  };

  const downloadPng = () => {
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = 900;
    const ctx = c.getContext('2d')!;
    let grad: CanvasGradient;
    if (type === 'linear') {
      const rad = ((angle - 90) * Math.PI) / 180;
      const cx = 800;
      const cy = 450;
      const len = Math.abs(800 * Math.cos(rad)) + Math.abs(450 * Math.sin(rad));
      grad = ctx.createLinearGradient(cx - Math.cos(rad) * len, cy - Math.sin(rad) * len, cx + Math.cos(rad) * len, cy + Math.sin(rad) * len);
    } else {
      grad = ctx.createRadialGradient(800, 450, 0, 800, 450, Math.hypot(800, 450));
    }
    grad.addColorStop(0, c1);
    if (useThird) { grad.addColorStop(mid / 100, c2); grad.addColorStop(1, c3); } else { grad.addColorStop(1, c2); }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);
    c.toBlob((b) => { if (b) downloadBlob('gradient.png', b); }, 'image/png');
  };

  return (
    <div className="card overflow-hidden p-0">
      <div ref={previewRef} className="relative grid h-64 place-items-center sm:h-80" style={{ background: css.replace('background: ', '').replace(';', '') }}>
        <span className="rounded-full border border-white/25 bg-white/15 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-white backdrop-blur-md">Live preview</span>
      </div>
      <div className="space-y-4 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="gg-type">Gradient type</label>
            <select id="gg-type" className="input" value={type} onChange={(e) => setType(e.target.value as 'linear' | 'radial')}>
              <option value="linear">Linear</option>
              <option value="radial">Radial</option>
            </select>
          </div>
          {type === 'linear' && (
            <div>
              <label className="label" htmlFor="gg-angle">Angle <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{angle}°</span></label>
              <input id="gg-angle" type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="mt-2 w-full" />
            </div>
          )}
          <div className="flex items-end gap-3">
            <div><label className="label" htmlFor="gg-c1">Color 1</label><input id="gg-c1" type="color" value={c1} onChange={(e) => setC1(e.target.value)} className="h-11 w-16 cursor-pointer rounded-xl border border-slate-200 p-1" /></div>
            <div><label className="label" htmlFor="gg-c2">Color 2</label><input id="gg-c2" type="color" value={c2} onChange={(e) => setC2(e.target.value)} className="h-11 w-16 cursor-pointer rounded-xl border border-slate-200 p-1" /></div>
            {useThird && <div><label className="label" htmlFor="gg-c3">Color 3</label><input id="gg-c3" type="color" value={c3} onChange={(e) => setC3(e.target.value)} className="h-11 w-16 cursor-pointer rounded-xl border border-slate-200 p-1" /></div>}
          </div>
          <div className="flex items-end gap-2">
            <label className="flex h-11 flex-1 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm text-slate-700"><input type="checkbox" checked={useThird} onChange={(e) => setUseThird(e.target.checked)} /> 3 colors</label>
            <button type="button" className="btn btn-secondary h-11 !px-3" onClick={randomize} aria-label="Random gradient"><Icon name="Shuffle" size={16} /></button>
          </div>
        </div>
        {useThird && (
          <div>
            <label className="label" htmlFor="gg-mid">Middle color position <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{mid}%</span></label>
            <input id="gg-mid" type="range" min={10} max={90} value={mid} onChange={(e) => setMid(Number(e.target.value))} className="w-full" />
          </div>
        )}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">CSS code</p>
            <CopyButton text={css} label="Copy CSS" />
          </div>
          <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-[12.5px] text-slate-800">{css}</pre>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary btn-sm" onClick={downloadPng}><Icon name="Download" size={14} /> Download PNG (1600×900)</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setType('linear'); setAngle(135); setC1('#2563EB'); setC2('#38BDF8'); setC3('#A78BFA'); setUseThird(false); setMid(50); }}><Icon name="RotateCcw" size={14} /> Reset</button>
        </div>
      </div>
    </div>
  );
}

/* ============================ Decision Wheel ============================ */

const WHEEL_COLORS = ['#2563EB', '#0EA5E9', '#6366F1', '#14B8A6', '#F59E0B', '#EC4899', '#8B5CF6', '#10B981', '#F97316', '#3B82F6', '#EF4444', '#22C55E'];

export function DecisionWheel() {
  const [text, setText] = useState('Pizza\nBurger\nSushi\nSalad\nPasta\nTacos');
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotRef = useRef(0);
  const rafRef = useRef(0);
  const { record } = useToolRuntime();

  const options = useMemo(() => text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 24), [text]);

  const draw = useCallback((rot: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const size = 420;
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = size / 2;
    const cy = size / 2;
    const R = size / 2 - 14;
    ctx.clearRect(0, 0, size, size);
    // outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, R + 8, 0, Math.PI * 2);
    ctx.fillStyle = '#172554';
    ctx.fill();
    if (options.length === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Add options to spin', cx, cy + 5);
      return;
    }
    const seg = (Math.PI * 2) / options.length;
    options.forEach((opt, i) => {
      const a0 = rot + i * seg;
      const a1 = a0 + seg;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, a0, a1);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // label
      const mid = a0 + seg / 2;
      ctx.save();
      ctx.translate(cx + Math.cos(mid) * R * 0.62, cy + Math.sin(mid) * R * 0.62);
      ctx.rotate(mid);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${options.length > 14 ? 11 : options.length > 8 ? 13 : 15}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 3;
      const label = opt.length > 18 ? `${opt.slice(0, 17)}…` : opt;
      ctx.fillText(label, R - 18, 0);
      ctx.restore();
    });
    // hub
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#172554';
    ctx.lineWidth = 4;
    ctx.stroke();
    // pointer at top
    ctx.beginPath();
    ctx.moveTo(cx, cy - R + 22);
    ctx.lineTo(cx - 14, cy - R - 12);
    ctx.lineTo(cx + 14, cy - R - 12);
    ctx.closePath();
    ctx.fillStyle = '#172554';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, cy - R + 14);
    ctx.lineTo(cx - 8, cy - R - 8);
    ctx.lineTo(cx + 8, cy - R - 8);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }, [options]);

  useEffect(() => {
    draw(rotRef.current);
  }, [draw]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const spin = () => {
    if (spinning) return;
    if (options.length < 2) {
      setError('Add at least two options (one per line) to spin the wheel.');
      return;
    }
    setError(null);
    setWinner(null);
    setSpinning(true);
    const seg = (Math.PI * 2) / options.length;
    const winIdx = Math.floor(Math.random() * options.length);
    const top = -Math.PI / 2;
    const base = top - (winIdx * seg + seg / 2);
    const startRot = rotRef.current;
    const delta = ((base - startRot) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const total = delta + Math.PI * 2 * (5 + Math.random() * 2);
    const duration = 3800;
    const t0 = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 4);
    const frame = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const rot = startRot + total * ease(t);
      rotRef.current = rot;
      draw(rot);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        // Snap exactly so the pointer sits in the middle of the winning slice.
        const finalRot = startRot + total - (((startRot + total - base) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        rotRef.current = finalRot;
        draw(finalRot);
        setSpinning(false);
        setWinner(options[winIdx]);
        record(`Decision wheel picked “${options[winIdx]}”`, 'success');
      }
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
        <div className="space-y-3">
          <label className="label" htmlFor="dw-opts">Options (one per line, up to 24)</label>
          <textarea id="dw-opts" className="input min-h-[200px]" rows={9} value={text} onChange={(e) => { setText(e.target.value); setWinner(null); }} disabled={spinning} />
          <p className="text-xs text-muted">{options.length} option{options.length === 1 ? '' : 's'} on the wheel. The wheel uses a uniform random pick, then animates to that result — no bias.</p>
          {error && <Alert type="error">{error}</Alert>}
        </div>
        <div className="flex flex-col items-center gap-4">
          <canvas ref={canvasRef} className="h-auto w-full max-w-[340px] drop-shadow-[0_20px_40px_rgba(23,37,84,0.25)] sm:max-w-[380px]" aria-label="Decision wheel" />
          <button type="button" className="btn btn-primary !px-8 !py-3 text-base" onClick={spin} disabled={spinning}>
            {spinning ? <Spinner /> : <Icon name="Dices" size={18} />} {spinning ? 'Spinning…' : 'Spin the wheel'}
          </button>
          {winner && !spinning && (
            <div className="animate-fade-up rounded-2xl border-2 border-brand bg-gradient-to-br from-brand-50 to-white px-6 py-4 text-center" role="status" aria-live="polite">
              <p className="text-[11px] font-bold uppercase tracking-widest text-brand">The wheel picked</p>
              <p className="mt-1 text-2xl font-extrabold text-ink">{winner}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================ Unit Converter ============================ */

interface UnitDef { id: string; name: string; symbol: string; factor: number }
const UNIT_CATEGORIES: Record<string, { label: string; icon: string; units: UnitDef[]; special?: 'temp' }> = {
  length: { label: 'Length', icon: 'Ruler', units: [
    { id: 'mm', name: 'Millimeters', symbol: 'mm', factor: 0.001 }, { id: 'cm', name: 'Centimeters', symbol: 'cm', factor: 0.01 }, { id: 'm', name: 'Meters', symbol: 'm', factor: 1 }, { id: 'km', name: 'Kilometers', symbol: 'km', factor: 1000 },
    { id: 'in', name: 'Inches', symbol: 'in', factor: 0.0254 }, { id: 'ft', name: 'Feet', symbol: 'ft', factor: 0.3048 }, { id: 'yd', name: 'Yards', symbol: 'yd', factor: 0.9144 }, { id: 'mi', name: 'Miles', symbol: 'mi', factor: 1609.344 }, { id: 'nmi', name: 'Nautical miles', symbol: 'nmi', factor: 1852 },
  ] },
  mass: { label: 'Mass / Weight', icon: 'Scale', units: [
    { id: 'mg', name: 'Milligrams', symbol: 'mg', factor: 0.000001 }, { id: 'g', name: 'Grams', symbol: 'g', factor: 0.001 }, { id: 'kg', name: 'Kilograms', symbol: 'kg', factor: 1 }, { id: 't', name: 'Metric tons', symbol: 't', factor: 1000 },
    { id: 'oz', name: 'Ounces', symbol: 'oz', factor: 0.028349523125 }, { id: 'lb', name: 'Pounds', symbol: 'lb', factor: 0.45359237 }, { id: 'st', name: 'Stone', symbol: 'st', factor: 6.35029318 },
  ] },
  temperature: { label: 'Temperature', icon: 'Droplets', special: 'temp', units: [{ id: 'c', name: 'Celsius', symbol: '°C', factor: 1 }, { id: 'f', name: 'Fahrenheit', symbol: '°F', factor: 1 }, { id: 'k', name: 'Kelvin', symbol: 'K', factor: 1 }] },
  volume: { label: 'Volume', icon: 'Blend', units: [
    { id: 'ml', name: 'Milliliters', symbol: 'ml', factor: 0.001 }, { id: 'l', name: 'Liters', symbol: 'L', factor: 1 }, { id: 'm3', name: 'Cubic meters', symbol: 'm³', factor: 1000 }, { id: 'tsp', name: 'Teaspoons (US)', symbol: 'tsp', factor: 0.00492892159375 },
    { id: 'tbsp', name: 'Tablespoons (US)', symbol: 'tbsp', factor: 0.01478676478125 }, { id: 'cup', name: 'Cups (US)', symbol: 'cup', factor: 0.2365882365 }, { id: 'pt', name: 'Pints (US)', symbol: 'pt', factor: 0.473176473 },
    { id: 'qt', name: 'Quarts (US)', symbol: 'qt', factor: 0.946352946 }, { id: 'gal', name: 'Gallons (US)', symbol: 'gal', factor: 3.785411784 }, { id: 'galuk', name: 'Gallons (UK)', symbol: 'gal UK', factor: 4.54609 }, { id: 'floz', name: 'Fluid ounces (US)', symbol: 'fl oz', factor: 0.0295735295625 },
  ] },
  area: { label: 'Area', icon: 'Scaling', units: [
    { id: 'mm2', name: 'Square millimeters', symbol: 'mm²', factor: 0.000001 }, { id: 'cm2', name: 'Square centimeters', symbol: 'cm²', factor: 0.0001 }, { id: 'm2', name: 'Square meters', symbol: 'm²', factor: 1 }, { id: 'km2', name: 'Square kilometers', symbol: 'km²', factor: 1000000 },
    { id: 'ha', name: 'Hectares', symbol: 'ha', factor: 10000 }, { id: 'acre', name: 'Acres', symbol: 'ac', factor: 4046.8564224 }, { id: 'ft2', name: 'Square feet', symbol: 'ft²', factor: 0.09290304 }, { id: 'yd2', name: 'Square yards', symbol: 'yd²', factor: 0.83612736 }, { id: 'mi2', name: 'Square miles', symbol: 'mi²', factor: 2589988.110336 },
  ] },
  speed: { label: 'Speed', icon: 'Gauge', units: [
    { id: 'ms', name: 'Meters per second', symbol: 'm/s', factor: 1 }, { id: 'kmh', name: 'Kilometers per hour', symbol: 'km/h', factor: 0.2777777777777778 }, { id: 'mph', name: 'Miles per hour', symbol: 'mph', factor: 0.44704 }, { id: 'kn', name: 'Knots', symbol: 'kn', factor: 0.5144444444444445 }, { id: 'fts', name: 'Feet per second', symbol: 'ft/s', factor: 0.3048 },
  ] },
  time: { label: 'Time', icon: 'Clock', units: [
    { id: 'ms', name: 'Milliseconds', symbol: 'ms', factor: 0.001 }, { id: 's', name: 'Seconds', symbol: 's', factor: 1 }, { id: 'min', name: 'Minutes', symbol: 'min', factor: 60 }, { id: 'h', name: 'Hours', symbol: 'h', factor: 3600 }, { id: 'd', name: 'Days', symbol: 'd', factor: 86400 }, { id: 'wk', name: 'Weeks', symbol: 'wk', factor: 604800 }, { id: 'mo', name: 'Months (30 days)', symbol: 'mo', factor: 2592000 }, { id: 'yr', name: 'Years (365 days)', symbol: 'yr', factor: 31536000 },
  ] },
  data: { label: 'Digital storage', icon: 'HardDrive', units: [
    { id: 'b', name: 'Bits', symbol: 'bit', factor: 0.125 }, { id: 'byte', name: 'Bytes', symbol: 'B', factor: 1 }, { id: 'kb', name: 'Kilobytes (1000)', symbol: 'kB', factor: 1000 }, { id: 'mb', name: 'Megabytes (1000²)', symbol: 'MB', factor: 1e6 }, { id: 'gb', name: 'Gigabytes (1000³)', symbol: 'GB', factor: 1e9 }, { id: 'tb', name: 'Terabytes (1000⁴)', symbol: 'TB', factor: 1e12 },
    { id: 'kib', name: 'Kibibytes (1024)', symbol: 'KiB', factor: 1024 }, { id: 'mib', name: 'Mebibytes (1024²)', symbol: 'MiB', factor: 1048576 }, { id: 'gib', name: 'Gibibytes (1024³)', symbol: 'GiB', factor: 1073741824 }, { id: 'tib', name: 'Tebibytes (1024⁴)', symbol: 'TiB', factor: 1099511627776 },
  ] },
  energy: { label: 'Energy', icon: 'Zap', units: [
    { id: 'j', name: 'Joules', symbol: 'J', factor: 1 }, { id: 'kj', name: 'Kilojoules', symbol: 'kJ', factor: 1000 }, { id: 'cal', name: 'Calories', symbol: 'cal', factor: 4.184 }, { id: 'kcal', name: 'Kilocalories', symbol: 'kcal', factor: 4184 }, { id: 'wh', name: 'Watt-hours', symbol: 'Wh', factor: 3600 }, { id: 'kwh', name: 'Kilowatt-hours', symbol: 'kWh', factor: 3600000 }, { id: 'btu', name: 'BTU', symbol: 'BTU', factor: 1055.05585262 },
  ] },
  pressure: { label: 'Pressure', icon: 'Gauge', units: [
    { id: 'pa', name: 'Pascals', symbol: 'Pa', factor: 1 }, { id: 'kpa', name: 'Kilopascals', symbol: 'kPa', factor: 1000 }, { id: 'bar', name: 'Bar', symbol: 'bar', factor: 100000 }, { id: 'psi', name: 'Pounds per square inch', symbol: 'psi', factor: 6894.757293168 }, { id: 'atm', name: 'Atmospheres', symbol: 'atm', factor: 101325 }, { id: 'mmhg', name: 'Millimeters of mercury', symbol: 'mmHg', factor: 133.322387415 },
  ] },
};

function convertTemp(v: number, from: string, to: string): number {
  let c: number;
  if (from === 'c') c = v;
  else if (from === 'f') c = (v - 32) * (5 / 9);
  else c = v - 273.15;
  if (to === 'c') return c;
  if (to === 'f') return c * (9 / 5) + 32;
  return c + 273.15;
}

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs !== 0 && (abs < 0.0001 || abs >= 1e12)) return n.toExponential(6).replace(/\.?0+e/, 'e');
  return n.toLocaleString('en-US', { maximumFractionDigits: 8 });
}

export function UnitConverter() {
  const [cat, setCat] = useState('length');
  const [amount, setAmount] = useState('1');
  const [from, setFrom] = useState('m');
  const [to, setTo] = useState('ft');
  const { record } = useToolRuntime();

  const def = UNIT_CATEGORIES[cat];
  const num = Number(amount);
  const valid = amount.trim() !== '' && Number.isFinite(num);

  const convert = useCallback((v: number, fromId: string, toId: string): number => {
    if (def.special === 'temp') return convertTemp(v, fromId, toId);
    const f = def.units.find((u) => u.id === fromId)?.factor ?? 1;
    const t = def.units.find((u) => u.id === toId)?.factor ?? 1;
    return (v * f) / t;
  }, [def]);

  const result = valid ? convert(num, from, to) : null;
  const fromUnit = def.units.find((u) => u.id === from)!;
  const toUnit = def.units.find((u) => u.id === to)!;

  const changeCat = (id: string) => {
    setCat(id);
    const units = UNIT_CATEGORIES[id].units;
    setFrom(units[0].id);
    setTo(units[Math.min(1, units.length - 1)].id);
    record(`Unit converter: ${UNIT_CATEGORIES[id].label}`, 'success');
  };

  return (
    <div className="card p-5 sm:p-6">
      <div className="flex flex-wrap gap-2">
        {Object.entries(UNIT_CATEGORIES).map(([k, c]) => (
          <button key={k} type="button" onClick={() => changeCat(k)} aria-pressed={cat === k} className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${cat === k ? 'border-brand bg-brand text-white shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-200 hover:text-brand'}`}>
            <Icon name={c.icon} size={14} /> {c.label}
          </button>
        ))}
      </div>

      <div className="mt-5 grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto_1fr]">
        <div>
          <label className="label" htmlFor="uc-amount">Value</label>
          <input id="uc-amount" type="number" step="any" className="input font-mono text-base" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Enter a number" />
        </div>
        <div>
          <label className="label" htmlFor="uc-from">From</label>
          <select id="uc-from" className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{def.units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}</select>
        </div>
        <button type="button" className="btn btn-secondary h-11 !px-3" onClick={() => { setFrom(to); setTo(from); }} aria-label="Swap units"><Icon name="ArrowRightLeft" size={17} /></button>
        <div>
          <label className="label" htmlFor="uc-to">To</label>
          <select id="uc-to" className="input" value={to} onChange={(e) => setTo(e.target.value)}>{def.units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}</select>
        </div>
      </div>

      <div className="mt-5 rounded-3xl border border-blue-200 bg-gradient-to-br from-brand-50 via-white to-white p-5 sm:p-6" role="status" aria-live="polite">
        {result === null ? (
          <p className="text-sm text-muted">Enter a value to convert.</p>
        ) : (
          <>
            <p className="text-sm text-slate-500">{fmtNum(num)} {fromUnit.name.toLowerCase()} =</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <span className="break-all text-3xl font-extrabold tracking-tight text-brand-dark sm:text-4xl">{fmtNum(result)}</span>
              <span className="text-lg font-bold text-slate-600">{toUnit.symbol}</span>
              <CopyButton text={`${fmtNum(result)} ${toUnit.symbol}`} label="Copy" className="btn btn-secondary btn-sm ml-auto" />
            </div>
            <p className="mt-1 text-xs text-muted">{toUnit.name}</p>
          </>
        )}
      </div>

      {result !== null && (
        <div className="mt-5">
          <p className="label">{fmtNum(num)} {fromUnit.symbol} in all {def.label.toLowerCase()} units</p>
          <div className="overflow-hidden rounded-2xl border border-slate-100">
            <div className="max-h-72 overflow-auto scrollbar-thin">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-2.5 font-semibold">Unit</th><th className="px-4 py-2.5 font-semibold">Symbol</th><th className="px-4 py-2.5 text-right font-semibold">Value</th></tr></thead>
                <tbody>
                  {def.units.map((u) => (
                    <tr key={u.id} className={`border-t border-slate-100 ${u.id === to ? 'bg-brand-50/70 font-semibold' : 'odd:bg-white even:bg-slate-50/40'}`}>
                      <td className="px-4 py-2 text-slate-700">{u.name}</td>
                      <td className="px-4 py-2 text-slate-500">{u.symbol}</td>
                      <td className="whitespace-nowrap px-4 py-2 text-right font-mono tabular-nums text-ink">{fmtNum(convert(num, from, u.id))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
