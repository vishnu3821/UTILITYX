'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, Spinner } from './ui';
import { downloadBlob, formatBytes } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

/* ============================ shared PDF helpers ============================ */

const CURRENCIES: Record<string, { symbol: string; label: string }> = {
  USD: { symbol: '$', label: 'US Dollar' },
  EUR: { symbol: '€', label: 'Euro' },
  GBP: { symbol: '£', label: 'British Pound' },
  INR: { symbol: 'Rs. ', label: 'Indian Rupee' },
  PKR: { symbol: 'Rs. ', label: 'Pakistani Rupee' },
  BDT: { symbol: 'Tk ', label: 'Bangladeshi Taka' },
  AED: { symbol: 'AED ', label: 'UAE Dirham' },
  SAR: { symbol: 'SAR ', label: 'Saudi Riyal' },
  CAD: { symbol: 'C$', label: 'Canadian Dollar' },
  AUD: { symbol: 'A$', label: 'Australian Dollar' },
  NGN: { symbol: 'NGN ', label: 'Nigerian Naira' },
  JPY: { symbol: '¥', label: 'Japanese Yen' },
};

function clean(s: string): string {
  return (s || '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A3\u20AC\u00A5]/g, '')
    .replace(/\u20B9/g, 'Rs.');
}

function money(n: number, cur: string): string {
  const c = CURRENCIES[cur] || CURRENCIES.USD;
  const v = (Number.isFinite(n) ? n : 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const neg = v.startsWith('-');
  return `${neg ? '-' : ''}${c.symbol}${neg ? v.slice(1) : v}`;
}

type RGB = [number, number, number];
const INK: RGB = [0.09, 0.145, 0.33];
const BRAND: RGB = [0.145, 0.388, 0.922];
const MUTED: RGB = [0.392, 0.455, 0.545];
const LINE: RGB = [0.886, 0.91, 0.941];

interface Party { name: string; email: string; address: string; phone: string }
interface LineItem { description: string; qty: number; price: number }

async function buildDocumentPdf(kind: 'invoice' | 'receipt', d: {
  from: Party; to: Party; number: string; date: string; dueDate: string; currency: string; items: LineItem[]; taxRate: number; discountRate: number; notes: string; paymentMethod?: string; paid?: number;
}): Promise<{ blob: Blob; totals: { subtotal: number; discount: number; tax: number; total: number; paid: number; balance: number } }> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle(`${kind === 'invoice' ? 'Invoice' : 'Receipt'} ${d.number}`);
  doc.setAuthor(clean(d.from.name) || 'UTILITYX');
  doc.setCreator('UTILITYX');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);
  const W = 595.28;
  const H = 841.89;
  const M = 48;
  const col = (c: RGB) => rgb(c[0], c[1], c[2]);

  const text = (s: string, x: number, y: number, size = 10, f = font, c: RGB = INK, align: 'left' | 'right' | 'center' = 'left') => {
    const str = clean(s);
    const w = f.widthOfTextAtSize(str, size);
    page.drawText(str, { x: align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, y, size, font: f, color: col(c) });
  };
  const wrap = (s: string, maxW: number, size: number, f = font): string[] => {
    const out: string[] = [];
    for (const para of clean(s).split(/\r?\n/)) {
      const words = para.split(/\s+/).filter(Boolean);
      let line = '';
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(test, size) > maxW && line) {
          out.push(line);
          line = word;
        } else line = test;
      }
      out.push(line);
    }
    return out;
  };
  const rect = (x: number, y: number, w: number, h: number, c: RGB) => page.drawRectangle({ x, y, width: w, height: h, color: col(c) });

  // Header band
  rect(0, H - 112, W, 112, BRAND);
  rect(0, H - 118, W, 6, [0.58, 0.77, 0.99]);
  text(kind === 'invoice' ? 'INVOICE' : 'RECEIPT', M, H - 62, 28, bold, [1, 1, 1]);
  text(kind === 'invoice' ? `Invoice No. ${d.number}` : `Receipt No. ${d.number}`, M, H - 84, 10, font, [0.85, 0.92, 1]);
  text(clean(d.from.name) || 'Your Business', W - M, H - 58, 14, bold, [1, 1, 1], 'right');
  let hy = H - 74;
  for (const l of [d.from.email, d.from.phone, ...d.from.address.split(/\r?\n/)].filter((x) => x && x.trim()).slice(0, 3)) {
    text(l, W - M, hy, 8.5, font, [0.85, 0.92, 1], 'right');
    hy -= 11;
  }

  // Parties
  let y = H - 150;
  text(kind === 'invoice' ? 'BILL TO' : 'RECEIVED FROM', M, y, 8, bold, BRAND);
  text(kind === 'invoice' ? 'FROM' : 'PAYMENT DETAILS', W / 2 + 20, y, 8, bold, BRAND);
  y -= 15;
  text(d.to.name || 'Client name', M, y, 11.5, bold, INK);
  let ly = y - 13;
  for (const l of [d.to.email, d.to.phone, ...d.to.address.split(/\r?\n/)].filter((x) => x && x.trim()).slice(0, 3)) {
    text(l, M, ly, 9, font, MUTED);
    ly -= 11.5;
  }
  let ry = y;
  const metaRows: [string, string][] = kind === 'invoice'
    ? [['Issue date', d.date], ['Due date', d.dueDate], ['Currency', `${d.currency} - ${CURRENCIES[d.currency]?.label || ''}`]]
    : [['Date', d.date], ['Payment method', d.paymentMethod || 'Cash'], ['Currency', `${d.currency} - ${CURRENCIES[d.currency]?.label || ''}`]];
  for (const [k, v] of metaRows) {
    text(k, W / 2 + 20, ry, 9, font, MUTED);
    text(v, W - M, ry, 9.5, bold, INK, 'right');
    ry -= 14;
  }

  // Items table
  y = Math.min(ly, ry) - 14;
  const tableTop = y;
  rect(M, y - 4, W - M * 2, 22, [0.937, 0.965, 1]);
  text('#', M + 8, y + 3, 8.5, bold, MUTED);
  text('DESCRIPTION', M + 28, y + 3, 8.5, bold, MUTED);
  text('QTY', W - M - 190, y + 3, 8.5, bold, MUTED, 'right');
  text('UNIT PRICE', W - M - 95, y + 3, 8.5, bold, MUTED, 'right');
  text('AMOUNT', W - M - 8, y + 3, 8.5, bold, MUTED, 'right');
  y -= 22;
  const descMax = W - M * 2 - 28 - 205;
  let subtotal = 0;
  d.items.forEach((it, i) => {
    const lines = wrap(it.description || 'Item', descMax, 9.5);
    const amount = it.qty * it.price;
    subtotal += amount;
    const rowH = Math.max(20, lines.length * 12 + 8);
    if (y - rowH < 150) {
      // keep the table from colliding with totals (small invoices only by default)
    }
    text(String(i + 1), M + 8, y - 12, 9, font, MUTED);
    lines.forEach((ln, li) => text(ln, M + 28, y - 12 - li * 12, 9.5, font, INK));
    text(String(it.qty), W - M - 190, y - 12, 9.5, font, INK, 'right');
    text(money(it.price, d.currency), W - M - 95, y - 12, 9.5, font, INK, 'right');
    text(money(amount, d.currency), W - M - 8, y - 12, 9.5, bold, INK, 'right');
    y -= rowH;
    page.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.6, color: col(LINE) });
  });
  void tableTop;

  const discount = subtotal * (Math.max(0, d.discountRate) / 100);
  const taxable = subtotal - discount;
  const tax = taxable * (Math.max(0, d.taxRate) / 100);
  const total = taxable + tax;
  const paid = kind === 'receipt' ? Math.max(0, d.paid ?? total) : 0;
  const balance = total - paid;

  y -= 14;
  const tX = W - M - 230;
  const tRow = (label: string, value: string, strong = false) => {
    text(label, tX, y, strong ? 11 : 9.5, strong ? bold : font, strong ? INK : MUTED);
    text(value, W - M, y, strong ? 13 : 9.5, strong ? bold : font, strong ? BRAND : INK, 'right');
    y -= strong ? 22 : 16;
  };
  tRow('Subtotal', money(subtotal, d.currency));
  if (discount > 0) tRow(`Discount (${d.discountRate}%)`, `-${money(discount, d.currency)}`);
  if (d.taxRate > 0) tRow(`Tax (${d.taxRate}%)`, money(tax, d.currency));
  page.drawLine({ start: { x: tX, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 1, color: col(BRAND) });
  y -= 4;
  tRow(kind === 'invoice' ? 'Total due' : 'Total', money(total, d.currency), true);
  if (kind === 'receipt') {
    tRow('Paid', money(paid, d.currency));
    tRow(balance > 0 ? 'Balance due' : 'Change', money(Math.abs(balance), d.currency));
  }

  // Notes + footer
  let fy = Math.min(y, 170);
  if (d.notes.trim()) {
    text('NOTES', M, fy, 8, bold, BRAND);
    fy -= 13;
    wrap(d.notes, W - M * 2 - 240, 9).slice(0, 6).forEach((ln) => {
      text(ln, M, fy, 9, font, MUTED);
      fy -= 11.5;
    });
  }
  page.drawLine({ start: { x: M, y: 58 }, end: { x: W - M, y: 58 }, thickness: 0.6, color: col(LINE) });
  text(kind === 'invoice' ? 'Thank you for your business.' : 'Thank you for your payment.', M, 42, 9, bold, INK);
  text('Generated with UTILITYX - free online tools', W - M, 42, 8, font, MUTED, 'right');

  const bytes = await doc.save();
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  return { blob, totals: { subtotal, discount, tax, total, paid, balance } };
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function prettyDate(iso: string): string {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function ItemsEditor({ items, setItems, currency }: { items: LineItem[]; setItems: React.Dispatch<React.SetStateAction<LineItem[]>>; currency: string }) {
  return (
    <div>
      <p className="label">Items</p>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_70px_100px_auto] items-center gap-2">
            <input className="input" placeholder="Description of work or product" value={it.description} onChange={(e) => setItems((prev) => prev.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} aria-label={`Item ${i + 1} description`} />
            <input className="input text-right" type="number" min={0} step="any" placeholder="Qty" value={it.qty === 0 ? '' : it.qty} onChange={(e) => setItems((prev) => prev.map((x, j) => (j === i ? { ...x, qty: Math.max(0, Number(e.target.value) || 0) } : x)))} aria-label={`Item ${i + 1} quantity`} />
            <input className="input text-right" type="number" min={0} step="any" placeholder="Price" value={it.price === 0 ? '' : it.price} onChange={(e) => setItems((prev) => prev.map((x, j) => (j === i ? { ...x, price: Math.max(0, Number(e.target.value) || 0) } : x)))} aria-label={`Item ${i + 1} unit price`} />
            <button type="button" className="grid h-10 w-9 place-items-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-30" disabled={items.length <= 1} onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))} aria-label={`Remove item ${i + 1}`}><Icon name="Trash2" size={15} /></button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setItems((prev) => [...prev, { description: '', qty: 1, price: 0 }])}><Icon name="Plus" size={14} /> Add item</button>
        <span className="text-xs text-muted">Line total: {money(items.reduce((s, it) => s + it.qty * it.price, 0), currency)}</span>
      </div>
    </div>
  );
}

function PartyFields({ title, party, setParty }: { title: string; party: Party; setParty: React.Dispatch<React.SetStateAction<Party>> }) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-bold text-ink">{title}</p>
      <div>
        <label className="label">Name</label>
        <input className="input" value={party.name} onChange={(e) => setParty({ ...party, name: e.target.value })} placeholder={title === 'Your business' ? 'Acme Studio' : 'Client name'} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Email</label><input className="input" type="email" value={party.email} onChange={(e) => setParty({ ...party, email: e.target.value })} placeholder="billing@example.com" /></div>
        <div><label className="label">Phone</label><input className="input" value={party.phone} onChange={(e) => setParty({ ...party, phone: e.target.value })} placeholder="+1 555 0100" /></div>
      </div>
      <div><label className="label">Address</label><textarea className="input" rows={2} value={party.address} onChange={(e) => setParty({ ...party, address: e.target.value })} placeholder="Street, City, Country" /></div>
    </div>
  );
}

/* ============================ Invoice Generator ============================ */

export function InvoiceGenerator() {
  const [from, setFrom] = useState<Party>({ name: '', email: '', phone: '', address: '' });
  const [to, setTo] = useState<Party>({ name: '', email: '', phone: '', address: '' });
  const [number, setNumber] = useState('INV-0001');
  const [date, setDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState(addDays(todayIso(), 14));
  const [currency, setCurrency] = useState('USD');
  const [items, setItems] = useState<LineItem[]>([{ description: 'Design services', qty: 1, price: 500 }]);
  const [taxRate, setTaxRate] = useState(0);
  const [discountRate, setDiscountRate] = useState(0);
  const [notes, setNotes] = useState('Payment is due within 14 days. Thank you!');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ blob: Blob; filename: string; total: number } | null>(null);
  const { record } = useToolRuntime();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('utilityx:invoice') || 'null');
      if (saved) {
        if (saved.from) setFrom(saved.from);
        if (saved.to) setTo(saved.to);
        if (saved.number) setNumber(saved.number);
        if (saved.currency) setCurrency(saved.currency);
        if (saved.notes !== undefined) setNotes(saved.notes);
      }
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem('utilityx:invoice', JSON.stringify({ from, to, number, currency, notes })); } catch { /* ignore */ }
  }, [from, to, number, currency, notes]);

  const subtotal = items.reduce((s, it) => s + it.qty * it.price, 0);
  const discount = subtotal * (discountRate / 100);
  const tax = (subtotal - discount) * (taxRate / 100);
  const total = subtotal - discount + tax;

  const generate = async () => {
    setError(null);
    setOut(null);
    if (!from.name.trim() || !to.name.trim()) {
      setError('Enter both your business name and the client name.');
      return;
    }
    if (items.every((it) => !it.description.trim())) {
      setError('Add at least one item with a description.');
      return;
    }
    setBusy(true);
    const started = Date.now();
    try {
      const { blob, totals } = await buildDocumentPdf('invoice', { from, to, number: number.trim() || 'INV-0001', date: prettyDate(date), dueDate: prettyDate(dueDate), currency, items: items.filter((it) => it.description.trim()), taxRate, discountRate, notes });
      setOut({ blob, filename: `${(number.trim() || 'invoice').replace(/[^a-z0-9-_]/gi, '')}.pdf`, total: totals.total });
      record(`Invoice ${number} - ${money(totals.total, currency)}`, 'success', Date.now() - started);
    } catch (e) {
      setError((e as Error).message || 'Could not create the PDF.');
      record('Invoice generation failed', 'failed', Date.now() - started);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <PartyFields title="Your business" party={from} setParty={setFrom} />
          <PartyFields title="Bill to (client)" party={to} setParty={setTo} />
        </div>
        <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
          <div><label className="label" htmlFor="inv-no">Invoice number</label><input id="inv-no" className="input" value={number} onChange={(e) => setNumber(e.target.value)} /></div>
          <div><label className="label" htmlFor="inv-date">Issue date</label><input id="inv-date" type="date" className="input" value={date} onChange={(e) => { setDate(e.target.value); if (dueDate <= e.target.value) setDueDate(addDays(e.target.value, 14)); }} /></div>
          <div><label className="label" htmlFor="inv-due">Due date</label><input id="inv-due" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
          <div>
            <label className="label" htmlFor="inv-cur">Currency</label>
            <select id="inv-cur" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {Object.entries(CURRENCIES).map(([code, c]) => <option key={code} value={code}>{code} — {c.label}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-5 border-t border-slate-100 pt-5">
          <ItemsEditor items={items} setItems={setItems} currency={currency} />
        </div>
        <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <div><label className="label" htmlFor="inv-tax">Tax rate (%)</label><input id="inv-tax" type="number" className="input" min={0} max={100} step="any" value={taxRate} onChange={(e) => setTaxRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} /></div>
          <div><label className="label" htmlFor="inv-disc">Discount (%)</label><input id="inv-disc" type="number" className="input" min={0} max={100} step="any" value={discountRate} onChange={(e) => setDiscountRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} /></div>
          <div className="flex flex-col justify-end">
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-brand-50 to-white px-4 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total due</p>
              <p className="text-2xl font-extrabold tracking-tight text-ink">{money(total, currency)}</p>
            </div>
          </div>
        </div>
        <div className="mt-4"><label className="label" htmlFor="inv-notes">Notes / payment terms</label><textarea id="inv-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" onClick={generate} disabled={busy}>{busy ? <Spinner /> : <Icon name="Receipt" size={16} />} {busy ? 'Building PDF…' : 'Generate invoice PDF'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setFrom({ name: '', email: '', phone: '', address: '' }); setTo({ name: '', email: '', phone: '', address: '' }); setItems([{ description: '', qty: 1, price: 0 }]); setTaxRate(0); setDiscountRate(0); setOut(null); setError(null); }} disabled={busy}><Icon name="RotateCcw" size={15} /> Reset</button>
          <span className="text-xs text-muted">The PDF is created on your device with pdf-lib. Your details stay in this browser.</span>
        </div>
        {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      </div>
      {out && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-emerald-200 bg-emerald-50/60 p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-emerald-600 shadow-sm"><Icon name="FileText" size={19} /></span>
            <div>
              <p className="text-sm font-bold text-ink">{out.filename} · {formatBytes(out.blob.size)}</p>
              <p className="text-xs text-muted">Total {money(out.total, currency)} · ready to send</p>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => downloadBlob(out.filename, out.blob)}><Icon name="Download" size={15} /> Download invoice PDF</button>
        </div>
      )}
    </div>
  );
}

/* ============================ Receipt Generator ============================ */

export function ReceiptGenerator() {
  const [from, setFrom] = useState<Party>({ name: '', email: '', phone: '', address: '' });
  const [to, setTo] = useState<Party>({ name: '', email: '', phone: '', address: '' });
  const [number, setNumber] = useState('RCP-0001');
  const [date, setDate] = useState(todayIso());
  const [currency, setCurrency] = useState('USD');
  const [items, setItems] = useState<LineItem[]>([{ description: 'Payment for services', qty: 1, price: 100 }]);
  const [taxRate, setTaxRate] = useState(0);
  const [discountRate, setDiscountRate] = useState(0);
  const [method, setMethod] = useState('Cash');
  const [paidNow, setPaidNow] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ blob: Blob; filename: string; total: number; paid: number } | null>(null);
  const { record } = useToolRuntime();

  const subtotal = items.reduce((s, it) => s + it.qty * it.price, 0);
  const discount = subtotal * (discountRate / 100);
  const tax = (subtotal - discount) * (taxRate / 100);
  const total = subtotal - discount + tax;

  const generate = async () => {
    setError(null);
    setOut(null);
    if (!from.name.trim()) return setError('Enter the business or seller name.');
    if (!to.name.trim()) return setError('Enter the customer name.');
    if (items.every((it) => !it.description.trim())) return setError('Add at least one item.');
    const paid = paidNow === '' ? total : Math.max(0, Number(paidNow) || 0);
    setBusy(true);
    const started = Date.now();
    try {
      const { blob, totals } = await buildDocumentPdf('receipt', { from, to, number: number.trim() || 'RCP-0001', date: prettyDate(date), dueDate: '', currency, items: items.filter((it) => it.description.trim()), taxRate, discountRate, notes, paymentMethod: method, paid });
      setOut({ blob, filename: `${(number.trim() || 'receipt').replace(/[^a-z0-9-_]/gi, '')}.pdf`, total: totals.total, paid: totals.paid });
      record(`Receipt ${number} - ${money(totals.total, currency)}`, 'success', Date.now() - started);
    } catch (e) {
      setError((e as Error).message || 'Could not create the PDF.');
      record('Receipt generation failed', 'failed', Date.now() - started);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <PartyFields title="Your business" party={from} setParty={setFrom} />
          <PartyFields title="Customer" party={to} setParty={setTo} />
        </div>
        <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">
          <div><label className="label" htmlFor="rc-no">Receipt number</label><input id="rc-no" className="input" value={number} onChange={(e) => setNumber(e.target.value)} /></div>
          <div><label className="label" htmlFor="rc-date">Date</label><input id="rc-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div>
            <label className="label" htmlFor="rc-method">Payment method</label>
            <select id="rc-method" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
              {['Cash', 'Credit card', 'Debit card', 'Bank transfer', 'Mobile wallet', 'Cheque', 'Other'].map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rc-cur">Currency</label>
            <select id="rc-cur" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {Object.entries(CURRENCIES).map(([code, c]) => <option key={code} value={code}>{code} — {c.label}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-5 border-t border-slate-100 pt-5">
          <ItemsEditor items={items} setItems={setItems} currency={currency} />
        </div>
        <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div><label className="label" htmlFor="rc-tax">Tax (%)</label><input id="rc-tax" type="number" className="input" min={0} max={100} step="any" value={taxRate} onChange={(e) => setTaxRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} /></div>
          <div><label className="label" htmlFor="rc-disc">Discount (%)</label><input id="rc-disc" type="number" className="input" min={0} max={100} step="any" value={discountRate} onChange={(e) => setDiscountRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} /></div>
          <div><label className="label" htmlFor="rc-paid">Amount paid (blank = full)</label><input id="rc-paid" type="number" className="input" min={0} step="any" placeholder={total.toFixed(2)} value={paidNow} onChange={(e) => setPaidNow(e.target.value)} /></div>
          <div className="flex flex-col justify-end">
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-brand-50 to-white px-4 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total paid</p>
              <p className="text-2xl font-extrabold tracking-tight text-ink">{money(paidNow === '' ? total : Math.max(0, Number(paidNow) || 0), currency)}</p>
              <p className="text-[11px] text-muted">of {money(total, currency)}</p>
            </div>
          </div>
        </div>
        <div className="mt-4"><label className="label" htmlFor="rc-notes">Notes (optional)</label><textarea id="rc-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Thank you for shopping with us!" /></div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" onClick={generate} disabled={busy}>{busy ? <Spinner /> : <Icon name="ReceiptText" size={16} />} {busy ? 'Building PDF…' : 'Generate receipt PDF'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setFrom({ name: '', email: '', phone: '', address: '' }); setTo({ name: '', email: '', phone: '', address: '' }); setItems([{ description: '', qty: 1, price: 0 }]); setTaxRate(0); setDiscountRate(0); setPaidNow(''); setNotes(''); setOut(null); setError(null); }} disabled={busy}><Icon name="RotateCcw" size={15} /> Reset</button>
          <span className="text-xs text-muted">Created on your device with pdf-lib.</span>
        </div>
        {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      </div>
      {out && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-emerald-200 bg-emerald-50/60 p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-emerald-600 shadow-sm"><Icon name="FileText" size={19} /></span>
            <div>
              <p className="text-sm font-bold text-ink">{out.filename} · {formatBytes(out.blob.size)}</p>
              <p className="text-xs text-muted">Total {money(out.total, currency)} · paid {money(out.paid, currency)}</p>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => downloadBlob(out.filename, out.blob)}><Icon name="Download" size={15} /> Download receipt PDF</button>
        </div>
      )}
    </div>
  );
}

/* ============================ Expense Tracker ============================ */

interface Expense { id: string; date: string; category: string; note: string; amount: number }
const CATEGORIES = ['Food', 'Transport', 'Housing', 'Utilities', 'Shopping', 'Health', 'Education', 'Entertainment', 'Travel', 'Other'];
const CAT_COLORS: Record<string, string> = { Food: '#2563EB', Transport: '#0EA5E9', Housing: '#6366F1', Utilities: '#F59E0B', Shopping: '#EC4899', Health: '#10B981', Education: '#8B5CF6', Entertainment: '#F97316', Travel: '#14B8A6', Other: '#64748B' };
const EXP_KEY = 'utilityx:expenses';

export function ExpenseTracker() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [date, setDate] = useState(todayIso());
  const [category, setCategory] = useState('Food');
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [currency, setCurrency] = useState('USD');
  const [filter, setFilter] = useState('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(EXP_KEY) || '[]');
      if (Array.isArray(saved)) setExpenses(saved);
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) { try { localStorage.setItem(EXP_KEY, JSON.stringify(expenses)); } catch { /* ignore */ } }
  }, [expenses, loaded]);

  const add = () => {
    const val = Number(amount);
    if (!amount || !Number.isFinite(val) || val <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    setExpenses((prev) => [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, date, category, note: note.trim(), amount: val }, ...prev]);
    setAmount('');
    setNote('');
    setError(null);
    inputRef.current?.focus();
  };

  const months = useMemo(() => Array.from(new Set(expenses.map((e) => e.date.slice(0, 7)))).sort().reverse(), [expenses]);
  const visible = useMemo(() => expenses.filter((e) => filter === 'all' || e.date.startsWith(filter)), [expenses, filter]);
  const total = visible.reduce((s, e) => s + e.amount, 0);
  const byCat = useMemo(() => {
    const m = new Map<string, number>();
    visible.forEach((e) => m.set(e.category, (m.get(e.category) || 0) + e.amount));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [visible]);
  const thisMonth = expenses.filter((e) => e.date.startsWith(todayIso().slice(0, 7))).reduce((s, e) => s + e.amount, 0);

  const exportCsv = () => {
    const rows = [['Date', 'Category', 'Note', 'Amount', 'Currency'], ...visible.map((e) => [e.date, e.category, e.note, e.amount.toFixed(2), currency])];
    downloadBlob('expenses.csv', new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }));
  };

  return (
    <div className="space-y-5">
      <div className="card p-5 sm:p-6">
        <p className="mb-3 text-sm font-bold text-ink">Add an expense</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[150px_150px_1fr_130px_auto] lg:items-end">
          <div><label className="label" htmlFor="ex-date">Date</label><input id="ex-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div>
            <label className="label" htmlFor="ex-cat">Category</label>
            <select id="ex-cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <div><label className="label" htmlFor="ex-note">Note</label><input id="ex-note" ref={inputRef} className="input" placeholder="Lunch with team" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} /></div>
          <div><label className="label" htmlFor="ex-amt">Amount</label><input id="ex-amt" type="number" min={0} step="any" className="input text-right" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} /></div>
          <button type="button" className="btn btn-primary" onClick={add}><Icon name="Plus" size={15} /> Add</button>
        </div>
        {error && <div className="mt-3"><Alert type="error">{error}</Alert></div>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="card p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total {filter === 'all' ? '(all time)' : `for ${filter}`}</p>
              <p className="text-3xl font-extrabold tracking-tight text-ink">{money(total, currency)}</p>
              <p className="text-xs text-muted">{visible.length} expense{visible.length === 1 ? '' : 's'} · this month {money(thisMonth, currency)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select className="input !w-auto !py-2 text-sm" value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Display currency">
                {Object.keys(CURRENCIES).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="input !w-auto !py-2 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by month">
                <option value="all">All time</option>
                {months.map((m) => <option key={m} value={m}>{new Date(`${m}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</option>)}
              </select>
              <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsv} disabled={!visible.length}><Icon name="Download" size={14} /> CSV</button>
              <button type="button" className="btn btn-secondary btn-sm !text-rose-600" disabled={!visible.length} onClick={() => { if (confirm(`Delete ${filter === 'all' ? 'all' : 'the selected month\'s'} expenses?`)) setExpenses((prev) => prev.filter((e) => !(filter === 'all' || e.date.startsWith(filter)))); }}><Icon name="Trash2" size={14} /> Clear</button>
            </div>
          </div>
          {visible.length === 0 ? (
            <div className="mt-4"><Alert type="info">No expenses yet. Add your first expense above — data is saved in this browser.</Alert></div>
          ) : (
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-100">
              <div className="max-h-96 overflow-auto scrollbar-thin">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr><th className="px-3 py-2.5 font-semibold">Date</th><th className="px-3 py-2.5 font-semibold">Category</th><th className="px-3 py-2.5 font-semibold">Note</th><th className="px-3 py-2.5 text-right font-semibold">Amount</th><th className="w-10" /></tr>
                  </thead>
                  <tbody>
                    {[...visible].sort((a, b) => b.date.localeCompare(a.date)).map((e) => (
                      <tr key={e.id} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-500">{prettyDate(e.date)}</td>
                        <td className="px-3 py-2"><span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"><span className="h-2 w-2 rounded-full" style={{ background: CAT_COLORS[e.category] || '#64748B' }} />{e.category}</span></td>
                        <td className="px-3 py-2 text-slate-700 [overflow-wrap:anywhere]">{e.note || '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-ink">{money(e.amount, currency)}</td>
                        <td className="px-2 py-2"><button type="button" className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label="Delete expense" onClick={() => setExpenses((prev) => prev.filter((x) => x.id !== e.id))}><Icon name="X" size={14} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
        <div className="card p-5">
          <p className="text-sm font-bold text-ink">Spending by category</p>
          {byCat.length === 0 ? (
            <p className="mt-2 text-sm text-muted">The breakdown appears after you add expenses.</p>
          ) : (
            <>
              <div className="mt-4 flex h-4 overflow-hidden rounded-full bg-slate-100">
                {byCat.map(([c, v]) => <span key={c} style={{ width: `${(v / total) * 100}%`, background: CAT_COLORS[c] || '#64748B' }} title={`${c}: ${money(v, currency)}`} />)}
              </div>
              <ul className="mt-4 space-y-3">
                {byCat.map(([c, v]) => (
                  <li key={c}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 font-medium text-slate-700"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLORS[c] || '#64748B' }} />{c}</span>
                      <span className="font-semibold tabular-nums text-ink">{money(v, currency)} <span className="text-xs font-normal text-muted">({((v / total) * 100).toFixed(1)}%)</span></span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${(v / total) * 100}%`, background: CAT_COLORS[c] || '#64748B' }} /></div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
