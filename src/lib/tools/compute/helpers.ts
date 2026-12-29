import type { FormInput } from '../types';

export function num(input: FormInput, key: string, fallback = 0): number {
  const raw = input[key];
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : fallback;
}

export function str(input: FormInput, key: string, fallback = ''): string {
  const raw = input[key];
  if (raw === undefined || raw === null) return fallback;
  return String(raw);
}

export function bool(input: FormInput, key: string, fallback = false): boolean {
  const raw = input[key];
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw === 'boolean') return raw;
  return raw === 'true' || raw === '1' || raw === 'on';
}

export function fmt(n: number, maxDecimals = 2): string {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { maximumFractionDigits: maxDecimals, minimumFractionDigits: 0 });
}

export function money(n: number, symbol = '', maxDecimals = 2): string {
  if (!Number.isFinite(n)) return '—';
  const negative = n < 0;
  const formatted = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: maxDecimals });
  return `${negative ? '-' : ''}${symbol}${formatted}`;
}

export function pct(n: number, decimals = 2): string {
  return `${fmt(n, decimals)}%`;
}

/** Parse YYYY-MM-DD into a UTC-midnight Date. Returns null for invalid input. */
export function parseYMD(value: string): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function todayYMD(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function ymd(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function daysBetweenUTC(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function addDaysUTC(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86400000);
}

export function round(n: number, decimals = 2): number {
  const f = Math.pow(10, decimals);
  return Math.round((n + Number.EPSILON) * f) / f;
}
