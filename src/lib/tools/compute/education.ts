import type { ComputeFn } from '../types';
import { num, str, bool, fmt, parseYMD, todayYMD } from './helpers';

const GRADE_POINTS_4: Record<string, number> = {
  'A+': 4.0, A: 4.0, 'A-': 3.7, 'B+': 3.3, B: 3.0, 'B-': 2.7, 'C+': 2.3, C: 2.0, 'C-': 1.7,
  'D+': 1.3, D: 1.0, 'D-': 0.7, E: 0.5, F: 0,
};

function gradeToPoints(gradeRaw: string, scale: number): number | null {
  const grade = gradeRaw.trim().toUpperCase();
  if (grade in GRADE_POINTS_4) {
    const base = GRADE_POINTS_4[grade];
    if (scale === 5) return base === 0 ? 0 : Math.min(5, base + 1);
    return (base * scale) / 4;
  }
  const n = Number(grade);
  if (Number.isFinite(n) && n >= 0) {
    // A number within the scale is treated as GPA points. A larger number is treated as a percentage.
    if (n <= scale) return n;
    if (n <= 100) {
      const p4 = n >= 90 ? 4.0 : n >= 85 ? 3.7 : n >= 80 ? 3.3 : n >= 75 ? 3.0 : n >= 70 ? 2.7 : n >= 65 ? 2.3 : n >= 60 ? 2.0 : n >= 55 ? 1.7 : n >= 50 ? 1.0 : 0;
      return (p4 * scale) / 4;
    }
  }
  return null;
}

const gpa: ComputeFn = (input) => {
  const scale = num(input, 'scale', 4);
  const lines = str(input, 'courses').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { error: 'Add at least one course line: name, grade, credits.' };
  const rows: (string | number)[][] = [];
  let totalPoints = 0;
  let totalCredits = 0;
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(',').map((p) => p.trim());
    if (parts.length < 3) return { error: `Line ${i + 1} is invalid: "${lines[i]}". Use: name, grade, credits.` };
    const credits = Number(parts[parts.length - 1]);
    const grade = parts[parts.length - 2];
    const name = parts.slice(0, parts.length - 2).join(', ');
    if (!Number.isFinite(credits) || credits <= 0) return { error: `Line ${i + 1}: credits must be a number greater than zero.` };
    const points = gradeToPoints(grade, scale);
    if (points === null) return { error: `Line ${i + 1}: "${grade}" is not a recognised grade.` };
    totalPoints += points * credits;
    totalCredits += credits;
    rows.push([name || `Course ${i + 1}`, grade.toUpperCase(), credits, fmt(points, 2), fmt(points * credits, 2)]);
  }
  const gpaValue = totalPoints / totalCredits;
  rows.push(['Total', '', totalCredits, '', fmt(totalPoints, 2)]);
  return {
    values: [
      { label: 'GPA', value: `${fmt(gpaValue, 2)} / ${scale}`, primary: true },
      { label: 'Total credits', value: fmt(totalCredits, 2) },
      { label: 'Total grade points', value: fmt(totalPoints, 2) },
      { label: 'Estimated percentage', value: `${fmt(scale === 4 ? gpaValue * 25 : scale === 5 ? gpaValue * 20 : gpaValue * 10, 2)}%` },
    ],
    table: { columns: ['Course', 'Grade', 'Credits', 'Points', 'Grade points'], rows },
  };
};

const cgpa: ComputeFn = (input) => {
  const scale = num(input, 'scale', 10);
  const lines = str(input, 'semesters').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { error: 'Add at least one semester line: name, GPA, credits.' };
  let total = 0;
  let credits = 0;
  const rows: (string | number)[][] = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(',').map((p) => p.trim());
    if (parts.length < 3) return { error: `Line ${i + 1} is invalid: "${lines[i]}". Use: name, GPA, credits.` };
    const c = Number(parts[parts.length - 1]);
    const g = Number(parts[parts.length - 2]);
    const name = parts.slice(0, parts.length - 2).join(', ');
    if (!Number.isFinite(c) || c <= 0) return { error: `Line ${i + 1}: credits must be greater than zero.` };
    if (!Number.isFinite(g) || g < 0 || g > scale) return { error: `Line ${i + 1}: GPA must be between 0 and ${scale}.` };
    total += g * c;
    credits += c;
    rows.push([name || `Semester ${i + 1}`, fmt(g, 2), c, fmt(g * c, 2)]);
  }
  const value = total / credits;
  const pct = scale === 10 ? value * 9.5 : scale === 5 ? value * 20 : value * 25;
  rows.push(['Overall', '', credits, fmt(total, 2)]);
  return {
    values: [
      { label: 'CGPA', value: `${fmt(value, 2)} / ${scale}`, primary: true },
      { label: 'Total credits', value: fmt(credits, 2) },
      { label: 'Estimated percentage', value: `${fmt(pct, 2)}%`, hint: scale === 10 ? 'CGPA × 9.5' : scale === 5 ? 'CGPA × 20' : 'CGPA × 25' },
    ],
    table: { columns: ['Semester', 'GPA', 'Credits', 'GPA × Credits'], rows },
    note: 'CGPA is credit-weighted. The percentage is an approximation; your institution may use a different formula.',
  };
};

const marks: ComputeFn = (input) => {
  const obtained = num(input, 'obtained');
  const total = num(input, 'total');
  const passPercent = num(input, 'passPercent', 33);
  if (total <= 0) return { error: 'Total marks must be greater than zero.' };
  if (obtained < 0) return { error: 'Marks obtained cannot be negative.' };
  if (obtained > total) return { error: 'Marks obtained cannot be more than the total marks.' };
  const percentage = (obtained / total) * 100;
  const grade = percentage >= 90 ? 'A+' : percentage >= 80 ? 'A' : percentage >= 70 ? 'B' : percentage >= 60 ? 'C' : percentage >= 50 ? 'D' : percentage >= 40 ? 'E' : 'F';
  return {
    values: [
      { label: 'Percentage', value: `${fmt(percentage, 2)}%`, primary: true },
      { label: 'Grade', value: grade },
      { label: 'Result', value: percentage >= passPercent ? 'PASS' : 'FAIL', hint: `Pass mark: ${fmt(passPercent)}%` },
      { label: 'Marks obtained', value: `${fmt(obtained, 2)} / ${fmt(total, 2)}` },
      { label: 'Marks needed to pass', value: fmt(Math.max(0, Math.ceil((passPercent / 100) * total - obtained)), 0) },
    ],
  };
};

const attendance: ComputeFn = (input) => {
  const attended = num(input, 'attended');
  const total = num(input, 'total');
  const required = num(input, 'required', 75);
  if (total <= 0) return { error: 'Total classes must be greater than zero.' };
  if (attended < 0 || attended > total) return { error: 'Classes attended must be between 0 and total classes.' };
  if (required <= 0 || required > 100) return { error: 'Required attendance must be between 1 and 100%.' };
  const current = (attended / total) * 100;
  const meets = current >= required;
  const needed = meets ? 0 : Math.max(0, Math.ceil((required * total - 100 * attended) / (100 - required)));
  const canSkip = meets ? Math.floor((100 * attended - required * total) / required) : 0;
  return {
    values: [
      { label: 'Current attendance', value: `${fmt(current, 2)}%`, primary: true, hint: `${attended} of ${total} classes` },
      { label: 'Status', value: meets ? 'On track' : 'Below requirement' },
      { label: 'Classes to attend in a row', value: meets ? 'None needed' : `${needed} more classes`, hint: meets ? undefined : 'With no absences, to reach the requirement.' },
      { label: 'Classes you can still miss', value: meets ? `${canSkip} classes` : '0 classes', hint: meets ? 'And still stay at the required percentage.' : undefined },
      { label: 'Classes to reach ' + fmt(required) + '%', value: fmt(Math.max(attended, Math.ceil((required / 100) * total)), 0) + ' attended out of ' + total },
    ],
  };
};

function initials(name: string): string {
  const parts = name.replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const last = parts[parts.length - 1];
  const first = parts[0];
  return `${last.charAt(0).toUpperCase()}. ${first.charAt(0).toUpperCase()}.`;
}

function apaAuthor(author: string): string {
  const a = author.trim();
  if (a.includes(',')) {
    const [last, first] = a.split(',').map((p) => p.trim());
    const inits = first.split(/\s+/).map((p) => `${p.charAt(0).toUpperCase()}.`).join(' ');
    return `${last}, ${inits}`;
  }
  const parts = a.split(/\s+/);
  const last = parts.pop() || '';
  return `${last}, ${parts.map((p) => `${p.charAt(0).toUpperCase()}.`).join(' ')}`;
}

function mlaAuthor(author: string): string {
  const a = author.trim();
  if (a.includes(',')) {
    const [last, first] = a.split(',').map((p) => p.trim());
    return `${last}, ${first}`;
  }
  const parts = a.split(/\s+/);
  const last = parts.pop() || '';
  return `${last}, ${parts.join(' ')}`;
}

function formatAuthors(authorsRaw: string, style: string): string {
  const authors = authorsRaw.split(';').map((a) => a.trim()).filter(Boolean);
  if (!authors.length) return '';
  if (style === 'apa') {
    const formatted = authors.map(apaAuthor);
    if (formatted.length === 1) return formatted[0];
    if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
    return formatted.slice(0, -1).join(', ') + ', & ' + formatted[formatted.length - 1];
  }
  if (style === 'mla') {
    const first = mlaAuthor(authors[0]);
    if (authors.length === 1) return first;
    if (authors.length === 2) return `${first}, and ${authors[1]}`;
    return `${first}, et al.`;
  }
  // chicago
  const first = mlaAuthor(authors[0]);
  if (authors.length === 1) return first;
  return `${first}, and ${authors.slice(1).join(', and ')}`;
}

const citation: ComputeFn = (input) => {
  const style = str(input, 'style', 'apa');
  const type = str(input, 'sourceType', 'website');
  const authors = formatAuthors(str(input, 'authors'), style);
  const title = str(input, 'title').trim();
  const year = str(input, 'year').trim() || 'n.d.';
  const container = str(input, 'container').trim();
  const volume = str(input, 'volume').trim();
  const pages = str(input, 'pages').trim();
  const url = str(input, 'url').trim();
  const accessed = str(input, 'accessed');
  if (!title) return { error: 'Enter a title.' };
  let out = '';
  let inText = '';
  const firstAuthor = str(input, 'authors').split(';')[0]?.trim() || '';
  const surname = firstAuthor.includes(',') ? firstAuthor.split(',')[0].trim() : firstAuthor.split(/\s+/).slice(-1)[0] || title;

  if (style === 'apa') {
    out = `${authors ? authors + ' ' : ''}(${year}). ${title}. `;
    if (type === 'book') out += container ? `${container}.` : '';
    else if (type === 'journal') {
      out += container ? `${container}${volume ? `, ${volume}` : ''}${pages ? `, ${pages}` : ''}.` : '';
    } else out += container ? `${container}. ` : '';
    if (url) out += `${url}`;
    if (accessed && type === 'website') out += ` (Accessed ${accessed})`;
    inText = `(${surname}, ${year})`;
  } else if (style === 'mla') {
    out = `${authors ? authors + '. ' : ''}"${title}." `;
    if (type === 'book') out += `${container ? container + ', ' : ''}${year}.`;
    else if (type === 'journal') out += `${container || 'Journal'}${volume ? ', vol. ' + volume : ''}${pages ? ', pp. ' + pages : ''}, ${year}.`;
    else out += `${container ? container + ', ' : ''}${year}${url ? ', ' + url : ''}${accessed ? '. Accessed ' + accessed : ''}.`;
    inText = `(${surname}${pages ? ' ' + pages.split('-')[0] : ''})`;
  } else {
    out = `${authors ? authors + '. ' : ''}${title}. `;
    if (type === 'journal') out += `${container || 'Journal'}${volume ? ' ' + volume : ''}${pages ? ': ' + pages : ''} (${year}).`;
    else out += `${container ? container + '. ' : ''}${year}${url ? '. ' + url : ''}.`;
    inText = `(${surname} ${year})`;
  }
  return {
    values: [
      { label: 'Full citation', value: out.replace(/\s+/g, ' ').trim(), primary: true },
      { label: 'In-text citation', value: inText },
    ],
    text: out.replace(/\s+/g, ' ').trim(),
    textLabel: 'Citation',
    download: { filename: 'citation.txt', content: out.replace(/\s+/g, ' ').trim(), mime: 'text/plain' },
    note: 'Generated from the details you entered. Check your institution’s style guide for special cases (editors, editions, DOIs).',
  };
};

/** Unbiased random integer in [0, limit) using the Web Crypto API. */
function secureRandomInt(limit: number): number {
  if (limit <= 1) return 0;
  const max = Math.floor(0x100000000 / limit) * limit;
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < max) return buf[0] % limit;
  }
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const teamPicker: ComputeFn = (input) => {
  const names = str(input, 'names').split(/\r?\n/).map((n) => n.trim()).filter(Boolean);
  const teams = Math.round(num(input, 'teams', 2));
  const teamNames = str(input, 'teamNames').split(',').map((s) => s.trim()).filter(Boolean);
  if (names.length < 2) return { error: 'Enter at least two names, one per line.' };
  if (teams < 1) return { error: 'Choose at least one team.' };
  if (teams > names.length) return { error: 'You cannot have more teams than names.' };
  const shuffled = shuffle(names);
  const groups: string[][] = Array.from({ length: teams }, () => []);
  shuffled.forEach((name, i) => groups[i % teams].push(name));
  const rows = groups.map((g, i) => [teamNames[i] || `Team ${i + 1}`, g.join(', ')]);
  const text = groups.map((g, i) => `${teamNames[i] || `Team ${i + 1}`} (${g.length}):\n- ${g.join('\n- ')}`).join('\n\n');
  return {
    values: [
      { label: 'Teams created', value: fmt(teams, 0), primary: true },
      { label: 'Players / members', value: fmt(names.length, 0) },
      { label: 'Largest team', value: `${fmt(Math.ceil(names.length / teams), 0)} people` },
    ],
    table: { columns: ['Team', 'Members'], rows },
    text,
    textLabel: 'Team list',
    download: { filename: 'teams.txt', content: text, mime: 'text/plain' },
  };
};

const randomNumber: ComputeFn = (input) => {
  const min = Math.round(num(input, 'min', 1));
  const max = Math.round(num(input, 'max', 100));
  const count = Math.round(num(input, 'count', 5));
  const unique = bool(input, 'unique', true);
  const sort = bool(input, 'sort', false);
  if (max < min) return { error: 'Maximum must be greater than or equal to the minimum.' };
  if (count < 1 || count > 1000) return { error: 'Count must be between 1 and 1000.' };
  const range = max - min + 1;
  if (unique && count > range) return { error: `Cannot generate ${count} unique numbers from a range of only ${range} values.` };
  const nums: number[] = [];
  const rand = (limit: number) => secureRandomInt(limit);
  if (unique && range <= 100000) {
    const pool = Array.from({ length: range }, (_, i) => min + i);
    for (let i = 0; i < count; i++) {
      const j = i + rand(range - i);
      [pool[i], pool[j]] = [pool[j], pool[i]];
      nums.push(pool[i]);
    }
  } else {
    for (let i = 0; i < count; i++) nums.push(min + rand(range));
  }
  if (sort) nums.sort((a, b) => a - b);
  const sum = nums.reduce((a, b) => a + b, 0);
  return {
    values: [
      { label: 'Generated numbers', value: nums.join(', '), primary: true },
      { label: 'Count', value: fmt(nums.length, 0) },
      { label: 'Sum', value: fmt(sum, 0) },
      { label: 'Average', value: fmt(sum / nums.length, 2) },
    ],
    text: nums.join(', '),
    textLabel: 'Numbers',
    download: { filename: 'random-numbers.txt', content: nums.join('\n'), mime: 'text/plain' },
    note: 'Uses the Web Crypto API (crypto.getRandomValues) for unbiased random numbers.',
  };
};

export const EDUCATION_COMPUTE: Record<string, ComputeFn> = {
  gpa,
  cgpa,
  marks,
  attendance,
  citation,
  'team-picker': teamPicker,
  'random-number': randomNumber,
};

void parseYMD;
void todayYMD;
