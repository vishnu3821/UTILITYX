import { describe, expect, it } from 'vitest';
import { FORM_COMPUTE } from '@/lib/tools/compute';
import { parseCsvWithDelimiter, toCsv } from '@/lib/tools/compute/csv';
import type { FormInput, ToolResult } from '@/lib/tools/types';

function allText(r: ToolResult): string {
  return [r.error || '', r.text || '', r.note || '', ...(r.values || []).map((v) => `${v.label} ${v.value}`)].join(' ');
}

/** Runs a synchronous compute function and unwraps the result type. */
function cmp(op: string, input: FormInput): ToolResult {
  const fn = FORM_COMPUTE[op];
  if (!fn) throw new Error(`Missing compute function: ${op}`);
  const out = fn(input);
  if (out instanceof Promise) throw new Error(`Unexpected async compute: ${op}`);
  return out;
}

describe('form compute functions', () => {
  it('BMI (metric): 70 kg, 175 cm → 22.9', () => {
    const r = cmp('bmi', { unit: 'metric', weight: 70, height: 175 });
    expect(r.error).toBeUndefined();
    expect(allText(r)).toMatch(/22\.9/);
  });

  it('GST exclusive: 1000 at 18% → 1180 total', () => {
    const r = cmp('gst', { amount: 1000, rate: 18, mode: 'exclusive' });
    expect(allText(r)).toMatch(/1,?180/);
  });

  it('EMI: 100000 at 12% for 1 year → about 8885 per month', () => {
    const r = cmp('emi', { principal: 100000, rate: 12, years: 1 });
    expect(r.error).toBeUndefined();
    expect(allText(r)).toMatch(/8,?884|8,?885/);
  });

  it('date difference: 1 Jan 2024 to 31 Jan 2024 → 30 days', () => {
    const r = cmp('date-difference', { startDate: '2024-01-01', endDate: '2024-01-31', includeEnd: false });
    expect(r.error).toBeUndefined();
    expect(allText(r)).toMatch(/\b30\b/);
  });

  it('bill split: 100 bill + 10% tip among 4 people', () => {
    const r = cmp('bill-split', { bill: 100, tip: 10, people: 4, roundUp: false });
    expect(allText(r)).toMatch(/27\.5/);
  });

  it('shopping discount: 100 with 20% and 10% off → 72', () => {
    const r = cmp('shopping-discount', { price: 100, discount1: 20, discount2: 10, tax: 0 });
    expect(allText(r)).toMatch(/\b72\b/);
  });

  it('profit margin: cost 40, price 100 → 60% margin', () => {
    const r = cmp('profit-margin', { cost: 40, price: 100, quantity: 1, currency: '$' });
    expect(allText(r)).toMatch(/60/);
  });

  it('JSON → CSV → JSON round trip', () => {
    const json = JSON.stringify([{ name: 'A', age: 30 }, { name: 'B', age: 25 }]);
    const csv = cmp('json-to-csv', { json });
    expect(csv.error).toBeUndefined();
    expect(csv.text).toContain('name,age');
    const back = cmp('csv-to-json', { csv: csv.text! });
    expect(back.error).toBeUndefined();
    const parsed = JSON.parse(back.text!);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].name).toBe('A');
  });
});

describe('CSV parser', () => {
  it('parses quoted values and headers', () => {
    const out = parseCsvWithDelimiter('name,city\n"Doe, Jane",Paris\nBob,"New York"', ',');
    expect(out.error).toBeUndefined();
    expect(out.columns).toEqual(['name', 'city']);
    expect(out.data[0].name).toBe('Doe, Jane');
    expect(out.data[1].city).toBe('New York');
  });

  it('escapes values with toCsv', () => {
    const csv = toCsv([['a', 'b'], ['x,y', 'say "hi"']]);
    expect(csv).toContain('"x,y"');
    expect(csv).toContain('"say ""hi"""');
  });
});
