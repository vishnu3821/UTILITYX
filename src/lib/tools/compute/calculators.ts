import type { ComputeFn, ResultValue } from '../types';
import { XMLParser, XMLBuilder } from 'fast-xml-parser';
import { parseCsvInternal } from './csv';
import { evaluateExpression } from '../math';
import { num, str, bool, fmt, money, parseYMD, todayYMD, ymd, daysBetweenUTC } from './helpers';

const scientific: ComputeFn = (input) => {
  const expr = str(input, 'expression').trim();
  if (!expr) return { error: 'Enter a maths expression.' };
  try {
    const value = evaluateExpression(expr, str(input, 'angle', 'deg') === 'rad' ? 'rad' : 'deg');
    return {
      values: [
        { label: 'Result', value: value.toLocaleString('en-US', { maximumFractionDigits: 12 }), primary: true },
        { label: 'Expression', value: expr },
      ],
      note: 'Angle mode: ' + (str(input, 'angle', 'deg') === 'rad' ? 'radians' : 'degrees'),
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
};

const age: ComputeFn = (input) => {
  const birth = parseYMD(str(input, 'birthDate'));
  if (!birth) return { error: 'Choose a valid date of birth.' };
  const onStr = str(input, 'onDate');
  const on = onStr ? parseYMD(onStr) : parseYMD(todayYMD());
  if (!on) return { error: 'Choose a valid "age on" date.' };
  if (on.getTime() < birth.getTime()) return { error: 'The "age on" date must be after the date of birth.' };

  let years = on.getUTCFullYear() - birth.getUTCFullYear();
  let months = on.getUTCMonth() - birth.getUTCMonth();
  let days = on.getUTCDate() - birth.getUTCDate();
  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(Date.UTC(on.getUTCFullYear(), on.getUTCMonth(), 0)).getUTCDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalDays = daysBetweenUTC(birth, on);
  const totalHours = totalDays * 24;
  const totalMinutes = totalHours * 60;
  const totalWeeks = Math.floor(totalDays / 7);

  // Next birthday from the "on" date
  let next = new Date(Date.UTC(on.getUTCFullYear(), birth.getUTCMonth(), birth.getUTCDate()));
  if (next.getTime() < on.getTime()) next = new Date(Date.UTC(on.getUTCFullYear() + 1, birth.getUTCMonth(), birth.getUTCDate()));
  const daysToBirthday = daysBetweenUTC(on, next);
  const weekday = next.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });

  const values: ResultValue[] = [
    { label: 'Age', value: `${years} years, ${months} months, ${days} days`, primary: true },
    { label: 'Total days', value: fmt(totalDays, 0) },
    { label: 'Total weeks', value: `${fmt(totalWeeks, 0)} weeks ${totalDays % 7} days` },
    { label: 'Total hours', value: fmt(totalHours, 0) },
    { label: 'Total minutes', value: fmt(totalMinutes, 0) },
    { label: 'Next birthday', value: daysToBirthday === 0 ? `Today (${weekday})` : `In ${daysToBirthday} days (${weekday}, ${ymd(next)})` },
  ];
  const table = {
    columns: ['Unit', 'Value'],
    rows: [
      ['Years', years],
      ['Months', years * 12 + months],
      ['Weeks', totalWeeks],
      ['Days', totalDays],
      ['Hours', totalHours],
      ['Minutes', totalMinutes],
      ['Seconds', totalMinutes * 60],
    ] as (string | number)[][],
  };
  return { values, table };
};

const bmi: ComputeFn = (input) => {
  const unit = str(input, 'unit', 'metric');
  const weight = num(input, 'weight');
  const height = num(input, 'height');
  if (weight <= 0 || height <= 0) return { error: 'Enter a weight and height greater than zero.' };
  let kg = weight;
  let meters = height / 100;
  if (unit === 'imperial') {
    kg = weight * 0.45359237;
    meters = height * 0.0254;
  }
  const value = kg / (meters * meters);
  let category = 'Normal weight';
  if (value < 16) category = 'Severe thinness';
  else if (value < 18.5) category = 'Underweight';
  else if (value < 25) category = 'Normal weight';
  else if (value < 30) category = 'Overweight';
  else if (value < 35) category = 'Obesity class I';
  else if (value < 40) category = 'Obesity class II';
  else category = 'Obesity class III';
  const minHealthy = 18.5 * meters * meters;
  const maxHealthy = 24.9 * meters * meters;
  const toDisplayWeight = (kgValue: number) => (unit === 'imperial' ? `${fmt(kgValue / 0.45359237, 1)} lb` : `${fmt(kgValue, 1)} kg`);
  return {
    values: [
      { label: 'BMI', value: fmt(value, 1), primary: true, hint: category },
      { label: 'Category', value: category },
      { label: 'Healthy weight range', value: `${toDisplayWeight(minHealthy)} – ${toDisplayWeight(maxHealthy)}` },
      { label: 'BMI Prime', value: fmt(value / 25, 2), hint: 'Ratio to the upper limit of normal BMI (25).' },
    ],
  };
};

const percentage: ComputeFn = (input) => {
  const mode = str(input, 'mode', 'of');
  const a = num(input, 'a');
  const b = num(input, 'b');
  switch (mode) {
    case 'of':
      return { values: [{ label: `${fmt(a)}% of ${fmt(b)}`, value: fmt((a / 100) * b, 4), primary: true }] };
    case 'is':
      if (b === 0) return { error: 'Value B cannot be zero.' };
      return { values: [{ label: `${fmt(a)} is what percent of ${fmt(b)}?`, value: `${fmt((a / b) * 100, 4)}%`, primary: true }] };
    case 'change': {
      if (a === 0) return { error: 'Value A cannot be zero for a percent change.' };
      const change = ((b - a) / Math.abs(a)) * 100;
      return {
        values: [
          { label: 'Percent change', value: `${change >= 0 ? '+' : ''}${fmt(change, 4)}%`, primary: true, hint: change >= 0 ? 'Increase' : 'Decrease' },
          { label: 'Absolute change', value: fmt(b - a, 4) },
        ],
      };
    }
    case 'increase':
      return {
        values: [
          { label: `${fmt(a)} increased by ${fmt(b)}%`, value: fmt(a * (1 + b / 100), 4), primary: true },
          { label: 'Amount added', value: fmt((a * b) / 100, 4) },
        ],
      };
    case 'decrease':
      return {
        values: [
          { label: `${fmt(a)} decreased by ${fmt(b)}%`, value: fmt(a * (1 - b / 100), 4), primary: true },
          { label: 'Amount removed', value: fmt((a * b) / 100, 4) },
        ],
      };
    default:
      return { error: 'Choose a calculation type.' };
  }
};

const gst: ComputeFn = (input) => {
  const amount = num(input, 'amount');
  const rate = num(input, 'rate');
  const mode = str(input, 'mode', 'exclusive');
  if (amount < 0) return { error: 'Amount cannot be negative.' };
  if (mode === 'inclusive') {
    const base = amount / (1 + rate / 100);
    return {
      values: [
        { label: 'Base amount (before GST)', value: money(base), primary: true },
        { label: `GST (${fmt(rate)}%)`, value: money(amount - base) },
        { label: 'Total (including GST)', value: money(amount) },
      ],
    };
  }
  const tax = (amount * rate) / 100;
  return {
    values: [
      { label: 'Total (including GST)', value: money(amount + tax), primary: true },
      { label: `GST (${fmt(rate)}%)`, value: money(tax) },
      { label: 'Base amount', value: money(amount) },
    ],
  };
};

function amortize(principal: number, annualRate: number, years: number, extra = 0) {
  const months = Math.round(years * 12);
  const r = annualRate / 100 / 12;
  const payment = r === 0 ? principal / months : (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  let balance = principal;
  let totalInterest = 0;
  let paidMonths = 0;
  const yearly: { year: number; principal: number; interest: number; balance: number }[] = [];
  let yearPrincipal = 0;
  let yearInterest = 0;
  const maxMonths = months * 3 + 12; // safety for extra payments
  for (let m = 1; m <= maxMonths && balance > 0.005; m++) {
    const interest = balance * r;
    let principalPart = payment - interest + extra;
    if (principalPart > balance) principalPart = balance;
    if (principalPart <= 0 && m === 1) {
      // Payment does not cover interest (very long term / negative amortization is not allowed)
      return { payment, totalInterest: NaN, paidMonths: 0, yearly: [], totalPaid: NaN };
    }
    balance -= principalPart;
    totalInterest += interest;
    yearPrincipal += principalPart;
    yearInterest += interest;
    paidMonths = m;
    if (m % 12 === 0 || balance <= 0.005) {
      yearly.push({ year: Math.ceil(m / 12), principal: yearPrincipal, interest: yearInterest, balance: Math.max(0, balance) });
      yearPrincipal = 0;
      yearInterest = 0;
    }
  }
  return { payment, totalInterest, paidMonths, yearly, totalPaid: principal + totalInterest };
}

const emi: ComputeFn = (input) => {
  const principal = num(input, 'principal');
  const rate = num(input, 'rate');
  const years = num(input, 'years');
  if (principal <= 0) return { error: 'Loan amount must be greater than zero.' };
  if (years <= 0) return { error: 'Loan tenure must be greater than zero.' };
  if (rate < 0) return { error: 'Interest rate cannot be negative.' };
  const res = amortize(principal, rate, years);
  if (!Number.isFinite(res.payment)) return { error: 'The payment does not cover the monthly interest. Increase the tenure or reduce the rate.' };
  return {
    values: [
      { label: 'Monthly EMI', value: money(res.payment), primary: true },
      { label: 'Total interest', value: money(res.totalInterest) },
      { label: 'Total payment', value: money(principal + res.totalInterest) },
      { label: 'Loan amount', value: money(principal) },
      { label: 'Tenure', value: `${Math.round(years * 12)} months` },
    ],
    table: {
      columns: ['Year', 'Principal paid', 'Interest paid', 'Balance left'],
      rows: res.yearly.map((y) => [y.year, money(y.principal), money(y.interest), money(y.balance)]),
    },
    note: 'Yearly amortization summary. Interest is calculated on the reducing balance.',
  };
};

const loan: ComputeFn = (input) => {
  const principal = num(input, 'principal');
  const rate = num(input, 'rate');
  const years = num(input, 'years');
  const extra = Math.max(0, num(input, 'extra'));
  if (principal <= 0 || years <= 0) return { error: 'Enter a loan amount and term greater than zero.' };
  const base = amortize(principal, rate, years, 0);
  if (!Number.isFinite(base.payment)) return { error: 'The payment does not cover the monthly interest.' };
  if (extra <= 0) {
    return {
      values: [
        { label: 'Monthly payment', value: money(base.payment), primary: true },
        { label: 'Total interest', value: money(base.totalInterest) },
        { label: 'Payoff time', value: `${base.paidMonths} months (${fmt(base.paidMonths / 12, 1)} years)` },
        { label: 'Total paid', value: money(principal + base.totalInterest) },
      ],
    };
  }
  const withExtra = amortize(principal, rate, years, extra);
  const interestSaved = base.totalInterest - withExtra.totalInterest;
  const monthsSaved = base.paidMonths - withExtra.paidMonths;
  return {
    values: [
      { label: 'Monthly payment (with extra)', value: money(base.payment + extra), primary: true, hint: `Scheduled payment ${money(base.payment)} + extra ${money(extra)}` },
      { label: 'Interest saved', value: money(interestSaved) },
      { label: 'Time saved', value: `${monthsSaved} months (${fmt(monthsSaved / 12, 1)} years)` },
      { label: 'New payoff time', value: `${withExtra.paidMonths} months` },
      { label: 'Total interest with extra', value: money(withExtra.totalInterest) },
      { label: 'Total interest without extra', value: money(base.totalInterest) },
    ],
  };
};

const sip: ComputeFn = (input) => {
  const monthly = num(input, 'monthly');
  const rate = num(input, 'rate');
  const years = num(input, 'years');
  const stepUp = num(input, 'stepUp');
  if (monthly <= 0 || years <= 0) return { error: 'Enter a monthly investment and period greater than zero.' };
  const r = rate / 100 / 12;
  let balance = 0;
  let invested = 0;
  let contribution = monthly;
  const totalMonths = Math.round(years * 12);
  const yearly: (string | number)[][] = [];
  for (let m = 1; m <= totalMonths; m++) {
    balance = (balance + contribution) * (1 + r);
    invested += contribution;
    if (m % 12 === 0) {
      yearly.push([Math.floor(m / 12), money(invested), money(balance - invested), money(balance)]);
      contribution *= 1 + stepUp / 100;
    }
  }
  // handle partial final year
  if (totalMonths % 12 !== 0) yearly.push([fmt(totalMonths / 12, 1), money(invested), money(balance - invested), money(balance)]);
  return {
    values: [
      { label: 'Total value at maturity', value: money(balance), primary: true },
      { label: 'Total invested', value: money(invested) },
      { label: 'Estimated returns', value: money(balance - invested) },
      { label: 'Wealth multiplier', value: `${fmt(balance / invested, 2)}×` },
    ],
    table: { columns: ['Year', 'Invested', 'Returns', 'Value'], rows: yearly },
    note: 'Assumes returns are compounded monthly at the stated annual rate. Actual returns vary with the market.',
  };
};

const fd: ComputeFn = (input) => {
  const principal = num(input, 'principal');
  const rate = num(input, 'rate');
  const years = num(input, 'years');
  const n = num(input, 'compounding', 4);
  if (principal <= 0 || years <= 0) return { error: 'Enter a deposit amount and tenure greater than zero.' };
  const maturity = principal * Math.pow(1 + rate / 100 / n, n * years);
  return {
    values: [
      { label: 'Maturity value', value: money(maturity), primary: true },
      { label: 'Interest earned', value: money(maturity - principal) },
      { label: 'Principal', value: money(principal) },
      { label: 'Effective annual yield', value: `${fmt((Math.pow(1 + rate / 100 / n, n) - 1) * 100, 2)}%` },
    ],
    note: `Compounded ${n === 12 ? 'monthly' : n === 4 ? 'quarterly' : n === 2 ? 'half-yearly' : 'yearly'}.`,
  };
};

const currency: ComputeFn = async (input) => {
  const amount = num(input, 'amount');
  const from = str(input, 'from', 'USD');
  const to = str(input, 'to', 'EUR');
  if (amount < 0) return { error: 'Amount cannot be negative.' };
  try {
    const res = await fetch(`/api/v1/rates?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
    const json = await res.json();
    if (!res.ok || !json.success) return { error: json.error || 'The exchange rate service is not available right now.' };
    const rate = Number(json.data.rate);
    return {
      values: [
        { label: `${fmt(amount, 2)} ${from} =`, value: `${fmt(amount * rate, 2)} ${to}`, primary: true },
        { label: 'Exchange rate', value: `1 ${from} = ${fmt(rate, 6)} ${to}` },
        { label: 'Inverse rate', value: `1 ${to} = ${fmt(1 / rate, 6)} ${from}` },
      ],
      note: `Reference rates from the European Central Bank via Frankfurter, dated ${json.data.date}. Bank rates may differ.`,
    };
  } catch {
    return { error: 'Could not reach the exchange rate service. Check your connection and try again.' };
  }
};

const dateDifference: ComputeFn = (input) => {
  const start = parseYMD(str(input, 'startDate'));
  const end = parseYMD(str(input, 'endDate'));
  if (!start || !end) return { error: 'Choose a valid start date and end date.' };
  const includeEnd = bool(input, 'includeEnd');
  let diff = daysBetweenUTC(start, end);
  if (diff < 0) return { error: 'The end date must be on or after the start date.' };
  if (includeEnd) diff += 1;

  let years = 0;
  let months = 0;
  const effectiveEnd = new Date(end.getTime() + (includeEnd ? 86400000 : 0));
  years = effectiveEnd.getUTCFullYear() - start.getUTCFullYear();
  months = effectiveEnd.getUTCMonth() - start.getUTCMonth();
  if (effectiveEnd.getUTCDate() < start.getUTCDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  let businessDays = 0;
  for (let i = 0; i < diff; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) businessDays++;
  }
  return {
    values: [
      { label: 'Difference', value: `${fmt(diff, 0)} days`, primary: true },
      { label: 'Weeks', value: `${Math.floor(diff / 7)} weeks ${diff % 7} days` },
      { label: 'Calendar length', value: `${years} years, ${months} months` },
      { label: 'Business days (Mon–Fri)', value: fmt(businessDays, 0) },
      { label: 'Hours', value: fmt(diff * 24, 0) },
    ],
    note: includeEnd ? 'The end date is included in the count.' : 'The end date is not included in the count.',
  };
};

const timeCalc: ComputeFn = (input) => {
  const t1 = num(input, 'h1') * 3600 + num(input, 'm1') * 60 + num(input, 's1');
  const t2 = num(input, 'h2') * 3600 + num(input, 'm2') * 60 + num(input, 's2');
  const op = str(input, 'operation', 'add');
  const total = op === 'subtract' ? t1 - t2 : t1 + t2;
  const sign = total < 0 ? '-' : '';
  const abs = Math.abs(Math.round(total));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  return {
    values: [
      { label: 'Result', value: `${sign}${h}h ${m}m ${s}s`, primary: true },
      { label: 'Normalised (HH:MM:SS)', value: `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` },
      { label: 'Total hours', value: fmt(total / 3600, 4) },
      { label: 'Total minutes', value: fmt(total / 60, 2) },
      { label: 'Total seconds', value: fmt(total, 0) },
    ],
  };
};

const birthday: ComputeFn = (input) => {
  const birth = parseYMD(str(input, 'birthDate'));
  if (!birth) return { error: 'Choose your birthday date.' };
  const today = parseYMD(todayYMD())!;
  let next = new Date(Date.UTC(today.getUTCFullYear(), birth.getUTCMonth(), birth.getUTCDate()));
  if (next.getTime() < today.getTime()) next = new Date(Date.UTC(today.getUTCFullYear() + 1, birth.getUTCMonth(), birth.getUTCDate()));
  const days = daysBetweenUTC(today, next);
  const weekday = next.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const turning = next.getUTCFullYear() - birth.getUTCFullYear();
  return {
    values: [
      { label: 'Days until your next birthday', value: days === 0 ? 'Today! 🎉' : `${days} day${days === 1 ? '' : 's'}`, primary: true },
      { label: 'Next birthday date', value: `${ymd(next)} (${weekday})` },
      { label: 'You will turn', value: `${turning} years old` },
      { label: 'Weeks to go', value: `${Math.floor(days / 7)} weeks ${days % 7} days` },
    ],
  };
};

const workingDays: ComputeFn = (input) => {
  const start = parseYMD(str(input, 'startDate'));
  const end = parseYMD(str(input, 'endDate'));
  if (!start || !end) return { error: 'Choose a valid start date and end date.' };
  if (end.getTime() < start.getTime()) return { error: 'The end date must be on or after the start date.' };
  const weekendMode = str(input, 'weekend', 'sat-sun');
  const weekendDays = weekendMode === 'fri-sat' ? [5, 6] : weekendMode === 'sun' ? [0] : [0, 6];
  const holidays = new Set(
    str(input, 'holidays')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
  );
  let working = 0;
  let weekendCount = 0;
  let holidayCount = 0;
  const total = daysBetweenUTC(start, end) + 1;
  for (let i = 0; i < total; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const key = ymd(d);
    if (weekendDays.includes(d.getUTCDay())) {
      weekendCount++;
    } else if (holidays.has(key)) {
      holidayCount++;
    } else {
      working++;
    }
  }
  return {
    values: [
      { label: 'Working days', value: fmt(working, 0), primary: true },
      { label: 'Total days (inclusive)', value: fmt(total, 0) },
      { label: 'Weekend days', value: fmt(weekendCount, 0) },
      { label: 'Holidays excluded', value: fmt(holidayCount, 0) },
      { label: 'Working weeks', value: fmt(working / 5, 2) },
    ],
    note: 'Both the start and end dates are included.',
  };
};

function randomBytes(count: number): Uint8Array {
  const arr = new Uint8Array(count);
  globalThis.crypto.getRandomValues(arr);
  return arr;
}

const apiKey: ComputeFn = (input) => {
  const prefix = str(input, 'prefix');
  const bytes = Math.min(64, Math.max(16, Math.round(num(input, 'bytes', 24))));
  const count = Math.min(20, Math.max(1, Math.round(num(input, 'count', 1))));
  const format = str(input, 'format', 'base64url');
  const keys: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = randomBytes(bytes);
    let encoded: string;
    if (format === 'hex') {
      encoded = Array.from(raw, (b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      let bin = '';
      raw.forEach((b) => (bin += String.fromCharCode(b)));
      encoded = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    keys.push(prefix + encoded);
  }
  return {
    values: [{ label: `${count} key${count > 1 ? 's' : ''} generated`, value: `${bytes * 8} bits of entropy each`, primary: true }],
    text: keys.join('\n'),
    textLabel: 'Generated keys',
    download: { filename: 'api-keys.txt', content: keys.join('\n'), mime: 'text/plain' },
    note: 'Keys are generated locally in your browser with a cryptographically secure random number generator. Store them safely.',
  };
};

const FILE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
const fileSize: ComputeFn = (input) => {
  const value = num(input, 'value');
  const unit = str(input, 'unit', 'MB');
  const base = num(input, 'base', 1024);
  if (value < 0) return { error: 'Value cannot be negative.' };
  const idx = FILE_UNITS.indexOf(unit);
  if (idx < 0) return { error: 'Choose a valid unit.' };
  const bytes = value * Math.pow(base, idx);
  const rows = FILE_UNITS.map((u, i) => [u, fmt(bytes / Math.pow(base, i), 6)]);
  return {
    values: [
      { label: `${fmt(value, 6)} ${unit} =`, value: `${fmt(bytes / Math.pow(base, Math.min(FILE_UNITS.length - 1, idx + 1)), 6)} ${FILE_UNITS[Math.min(FILE_UNITS.length - 1, idx + 1)]}`, primary: true },
      { label: 'In bytes', value: fmt(bytes, 0) },
    ],
    table: { columns: ['Unit', 'Value'], rows },
    note: base === 1024 ? 'Binary units: 1 KB = 1024 bytes.' : 'Decimal units: 1 KB = 1000 bytes.',
  };
};

const MEASUREMENTS: Record<string, { dim: string; factor: number; label: string }> = {
  cm: { dim: 'length', factor: 1, label: 'cm' },
  m: { dim: 'length', factor: 100, label: 'm' },
  km: { dim: 'length', factor: 100000, label: 'km' },
  in: { dim: 'length', factor: 2.54, label: 'in' },
  ft: { dim: 'length', factor: 30.48, label: 'ft' },
  yd: { dim: 'length', factor: 91.44, label: 'yd' },
  mi: { dim: 'length', factor: 160934.4, label: 'mi' },
  kg: { dim: 'mass', factor: 1000, label: 'kg' },
  g: { dim: 'mass', factor: 1, label: 'g' },
  lb: { dim: 'mass', factor: 453.59237, label: 'lb' },
  oz: { dim: 'mass', factor: 28.349523125, label: 'oz' },
  st: { dim: 'mass', factor: 6350.29318, label: 'st' },
  ml: { dim: 'volume', factor: 1, label: 'ml' },
  l: { dim: 'volume', factor: 1000, label: 'L' },
  cup: { dim: 'volume', factor: 236.5882365, label: 'cups' },
  floz: { dim: 'volume', factor: 29.5735295625, label: 'fl oz' },
  tbsp: { dim: 'volume', factor: 14.78676478125, label: 'tbsp' },
  tsp: { dim: 'volume', factor: 4.92892159375, label: 'tsp' },
  gal: { dim: 'volume', factor: 3785.411784, label: 'gal' },
};

const measurement: ComputeFn = (input) => {
  const value = num(input, 'value');
  const from = MEASUREMENTS[str(input, 'from', 'cm')];
  const to = MEASUREMENTS[str(input, 'to', 'ft')];
  if (!from || !to) return { error: 'Choose valid units.' };
  if (from.dim !== to.dim) return { error: `Cannot convert ${from.dim} to ${to.dim}. Choose units of the same type.` };
  const result = (value * from.factor) / to.factor;
  const values: ResultValue[] = [{ label: `${fmt(value, 6)} ${from.label} =`, value: `${fmt(result, 6)} ${to.label}`, primary: true }];
  if (from.dim === 'length') {
    values.push({ label: 'In inches', value: `${fmt((value * from.factor) / 2.54, 3)} in` });
    values.push({ label: 'In feet', value: `${fmt((value * from.factor) / 30.48, 3)} ft` });
  }
  if (from.dim === 'mass') {
    values.push({ label: 'In kilograms', value: `${fmt((value * from.factor) / 1000, 4)} kg` });
    values.push({ label: 'In pounds', value: `${fmt((value * from.factor) / 453.59237, 4)} lb` });
  }
  return { values };
};

const RECIPE_DENSITY: Record<string, number> = {
  water: 1,
  flour: 0.529,
  sugar: 0.845,
  milk: 1.03,
  butter: 0.955,
  rice: 0.85,
  honey: 1.42,
  oil: 0.92,
  cocoa: 0.42,
  salt: 1.217,
  oats: 0.41,
};

const VOLUME_ML: Record<string, number> = { cup: 236.5882365, tbsp: 14.78676478125, tsp: 4.92892159375, floz: 29.5735295625, ml: 1, l: 1000 };
const WEIGHT_G: Record<string, number> = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };

const recipe: ComputeFn = (input) => {
  const ingredient = str(input, 'ingredient', 'flour');
  const density = RECIPE_DENSITY[ingredient];
  const amount = num(input, 'amount');
  const from = str(input, 'from', 'cup');
  const to = str(input, 'to', 'g');
  if (amount < 0) return { error: 'Amount cannot be negative.' };
  if (!density) return { error: 'Unknown ingredient.' };
  // Convert input to millilitres
  let ml: number;
  if (from in VOLUME_ML) ml = amount * VOLUME_ML[from];
  else if (from in WEIGHT_G) ml = (amount * WEIGHT_G[from]) / density;
  else return { error: 'Unsupported "from" unit.' };
  let out: number;
  if (to in VOLUME_ML) out = ml / VOLUME_ML[to];
  else if (to in WEIGHT_G) out = (ml * density) / WEIGHT_G[to];
  else return { error: 'Unsupported "to" unit.' };
  const ingredientName = ingredient.charAt(0).toUpperCase() + ingredient.slice(1);
  return {
    values: [
      { label: `${fmt(amount, 4)} ${from} of ${ingredientName.toLowerCase()} =`, value: `${fmt(out, 3)} ${to}`, primary: true },
      { label: 'Approximate weight', value: `${fmt((ml * density) / 1, 1)} g` },
      { label: 'Approximate volume', value: `${fmt(ml, 1)} ml` },
    ],
    note: `Density used: ${density} g/ml. Cup = 236.6 ml (US). Spoon and cup results are approximate.`,
  };
};

function flatten(obj: Record<string, unknown>, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) flatten(v as Record<string, unknown>, key, out);
    else if (Array.isArray(v)) out[key] = JSON.stringify(v);
    else out[key] = v;
  }
  return out;
}

function csvEscape(value: unknown, delimiter: string): string {
  if (value === null || value === undefined) return '';
  const s = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (s.includes('"') || s.includes('\n') || s.includes('\r') || s.includes(delimiter)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

const jsonToCsv: ComputeFn = (input) => {
  let data: unknown;
  try {
    data = JSON.parse(str(input, 'json'));
  } catch (e) {
    return { error: `Invalid JSON: ${(e as Error).message}` };
  }
  const delimiter = str(input, 'delimiter', ',') === 'tab' ? '\t' : str(input, 'delimiter', ',');
  const rowsRaw = Array.isArray(data) ? data : typeof data === 'object' && data !== null ? [data] : null;
  if (!rowsRaw) return { error: 'JSON must be an array of objects (or a single object).' };
  const rows: Record<string, unknown>[] = rowsRaw.map((r) => (r && typeof r === 'object' && !Array.isArray(r) ? flatten(r as Record<string, unknown>) : { value: r }));
  const columns: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!columns.includes(k)) columns.push(k);
  if (!columns.length) return { error: 'No columns found in the JSON data.' };
  const csv = [columns.map((c) => csvEscape(c, delimiter)).join(delimiter), ...rows.map((r) => columns.map((c) => csvEscape(r[c], delimiter)).join(delimiter))].join('\r\n');
  return {
    values: [
      { label: 'Rows converted', value: fmt(rows.length, 0), primary: true },
      { label: 'Columns', value: fmt(columns.length, 0) },
    ],
    text: csv,
    textLabel: 'CSV output',
    download: { filename: 'data.csv', content: csv, mime: 'text/csv' },
  };
};

const csvToJson: ComputeFn = (input) => {
  const csv = str(input, 'csv');
  if (!csv.trim()) return { error: 'Paste CSV data first.' };
  const result = parseCsvInternal(csv, bool(input, 'header', true));
  if (result.error) return { error: result.error };
  const json = JSON.stringify(result.data, null, bool(input, 'pretty', true) ? 2 : 0);
  return {
    values: [
      { label: 'Rows converted', value: fmt(result.data.length, 0), primary: true },
      { label: 'Columns', value: fmt(result.columns.length, 0) },
    ],
    text: json,
    textLabel: 'JSON output',
    download: { filename: 'data.json', content: json, mime: 'application/json' },
  };
};

const xmlToJson: ComputeFn = (input) => {
  const xml = str(input, 'xml');
  if (!xml.trim()) return { error: 'Paste XML first.' };
  if (xml.includes('<!DOCTYPE') || xml.includes('<!ENTITY')) return { error: 'XML with DOCTYPE or ENTITY declarations is not accepted.' };
  try {
    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', parseAttributeValue: true, textNodeName: '#text', trimValues: true });
    const data = parser.parse(xml);
    const json = JSON.stringify(data, null, 2);
    return {
      values: [{ label: 'Converted successfully', value: `${fmt(json.length, 0)} characters of JSON`, primary: true }],
      text: json,
      textLabel: 'JSON output',
      download: { filename: 'data.json', content: json, mime: 'application/json' },
    };
  } catch (e) {
    return { error: `Invalid XML: ${(e as Error).message}` };
  }
};

const jsonToXml: ComputeFn = (input) => {
  try {
    const data = JSON.parse(str(input, 'json'));
    const builder = new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@_', format: true, indentBy: '  ', textNodeName: '#text' });
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` + builder.build({ [str(input, 'root', 'root') || 'root']: data });
    return {
      values: [{ label: 'Converted successfully', value: `${fmt(xml.length, 0)} characters of XML`, primary: true }],
      text: xml,
      textLabel: 'XML output',
      download: { filename: 'data.xml', content: xml, mime: 'application/xml' },
    };
  } catch (e) {
    return { error: `Invalid JSON: ${(e as Error).message}` };
  }
};

export const CALCULATOR_COMPUTE: Record<string, ComputeFn> = {
  scientific,
  age,
  bmi,
  percentage,
  gst,
  emi,
  loan,
  sip,
  fd,
  currency,
  'date-difference': dateDifference,
  time: timeCalc,
  birthday,
  'working-days': workingDays,
  'api-key': apiKey,
  'file-size': fileSize,
  measurement,
  recipe,
  'json-to-csv': jsonToCsv,
  'csv-to-json': csvToJson,
  'xml-to-json': xmlToJson,
  'json-to-xml': jsonToXml,
};
