import type { FormInput, ToolResult } from './types';
import { num, str, bool, fmt } from './compute/helpers';
import { words, wordFrequency, splitSentences } from './writing';

/* ---------------- Case conversion ---------------- */

function toTitleCase(text: string): string {
  const minor = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'so', 'yet', 'at', 'by', 'in', 'of', 'on', 'to', 'up', 'as', 'per', 'via']);
  return text
    .toLowerCase()
    .replace(/(^|\s|[-–—/("'])([a-z])/g, (_m, p1: string, p2: string) => p1 + p2.toUpperCase())
    .replace(/\b([a-z]+)\b/g, (m, _w, offset: number, full: string) => {
      const isFirst = full.slice(0, offset).trim().length === 0;
      return !isFirst && minor.has(m) ? m : m;
    });
}

function splitWordsForCase(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

export function convertCase(text: string, mode: string): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return toTitleCase(text);
    case 'sentence': {
      const lower = text.toLowerCase();
      return lower.replace(/(^\s*|[.!?]\s+|\n\s*)([a-z])/g, (_m, p1: string, p2: string) => p1 + p2.toUpperCase()).replace(/\bi\b/g, 'I');
    }
    case 'camel': {
      const w = splitWordsForCase(text);
      return w.map((x, i) => (i === 0 ? x : x.charAt(0).toUpperCase() + x.slice(1))).join('');
    }
    case 'pascal':
      return splitWordsForCase(text).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join('');
    case 'snake':
      return splitWordsForCase(text).join('_');
    case 'kebab':
      return splitWordsForCase(text).join('-');
    case 'alternating':
      let out = '';
      let upper = true;
      for (const ch of text) {
        if (/[a-zA-Z]/.test(ch)) {
          out += upper ? ch.toUpperCase() : ch.toLowerCase();
          upper = !upper;
        } else out += ch;
      }
      return out;
    case 'inverse':
      return Array.from(text, (ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase())).join('');
    default:
      return text;
  }
}

const caseConverter: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  if (!text) return { error: 'Type or paste some text first.' };
  const mode = str(input, 'mode', 'upper');
  const out = convertCase(text, mode);
  return {
    values: [
      { label: 'Characters', value: fmt(out.length, 0), primary: true },
      { label: 'Words', value: fmt(words(out).length, 0) },
    ],
    text: out,
    textLabel: 'Converted text',
    download: { filename: `text-${mode}.txt`, content: out, mime: 'text/plain' },
  };
};

/* ---------------- Counters ---------------- */

function countStats(text: string) {
  const trimmed = text.trim();
  const wordList = trimmed ? trimmed.split(/\s+/) : [];
  const sentences = text.trim() ? (text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || []).filter((s) => s.trim().length).length : 0;
  const paragraphs = trimmed ? text.split(/\n\s*\n/).filter((p) => p.trim().length).length : 0;
  const unique = new Set(words(text)).size;
  const avgLen = wordList.length ? wordList.reduce((s, w) => s + w.replace(/[^A-Za-z0-9]/g, '').length, 0) / wordList.length : 0;
  return {
    words: wordList.length,
    chars: text.length,
    charsNoSpaces: text.replace(/\s/g, '').length,
    sentences,
    paragraphs,
    lines: text ? text.split(/\r?\n/).length : 0,
    uniqueWords: unique,
    readingSeconds: Math.round((wordList.length / 200) * 60),
    speakingSeconds: Math.round((wordList.length / 130) * 60),
    avgWordLength: avgLen,
  };
}

function duration(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds} sec`;
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m} min${s ? ` ${s} sec` : ''}`;
}

const wordCounter: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  const st = countStats(text);
  const top = Array.from(wordFrequency(text).entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  return {
    values: [
      { label: 'Words', value: fmt(st.words, 0), primary: true },
      { label: 'Characters', value: fmt(st.chars, 0) },
      { label: 'Characters (no spaces)', value: fmt(st.charsNoSpaces, 0) },
      { label: 'Sentences', value: fmt(st.sentences, 0) },
      { label: 'Paragraphs', value: fmt(st.paragraphs, 0) },
      { label: 'Reading time', value: text.trim() ? duration(st.readingSeconds) : '0 sec', hint: 'At 200 words per minute' },
      { label: 'Speaking time', value: text.trim() ? duration(st.speakingSeconds) : '0 sec', hint: 'At 130 words per minute' },
      { label: 'Unique words', value: fmt(st.uniqueWords, 0) },
    ],
    table: top.length ? { columns: ['Top word', 'Count'], rows: top.map(([w, c]) => [w, c]) } : undefined,
  };
};

const characterCounter: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  const st = countStats(text);
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  const digits = (text.match(/[0-9]/g) || []).length;
  const spaces = (text.match(/\s/g) || []).length;
  const rows: (string | number)[][] = [
    ['X / Twitter post', 280, Math.max(0, 280 - st.chars), st.chars <= 280 ? 'Within limit' : 'Over limit'],
    ['SMS (single)', 160, Math.max(0, 160 - st.chars), st.chars <= 160 ? 'Within limit' : 'Over limit'],
    ['Meta title', 60, Math.max(0, 60 - st.chars), st.chars <= 60 ? 'Within limit' : 'Over limit'],
    ['Meta description', 160, Math.max(0, 160 - st.chars), st.chars <= 160 ? 'Within limit' : 'Over limit'],
    ['Instagram caption', 2200, Math.max(0, 2200 - st.chars), st.chars <= 2200 ? 'Within limit' : 'Over limit'],
    ['LinkedIn post', 3000, Math.max(0, 3000 - st.chars), st.chars <= 3000 ? 'Within limit' : 'Over limit'],
  ];
  return {
    values: [
      { label: 'Characters', value: fmt(st.chars, 0), primary: true },
      { label: 'Characters (no spaces)', value: fmt(st.charsNoSpaces, 0) },
      { label: 'Letters', value: fmt(letters, 0) },
      { label: 'Digits', value: fmt(digits, 0) },
      { label: 'Spaces', value: fmt(spaces, 0) },
      { label: 'Words', value: fmt(st.words, 0) },
      { label: 'Lines', value: fmt(st.lines, 0) },
    ],
    table: { columns: ['Platform / field', 'Limit', 'Remaining', 'Status'], rows },
  };
};

/* ---------------- Line tools ---------------- */

const duplicateLines: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  if (!text.trim()) return { error: 'Paste a list with one item per line.' };
  const sort = bool(input, 'sort');
  const caseSensitive = bool(input, 'caseSensitive', true);
  const trim = bool(input, 'trim', true);
  const ignoreEmpty = bool(input, 'ignoreEmpty', true);
  const lines = text.split(/\r?\n/).map((l) => (trim ? l.trim() : l)).filter((l) => (ignoreEmpty ? l.length > 0 : true));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of lines) {
    const key = caseSensitive ? line : line.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(line);
    }
  }
  if (sort) out.sort((a, b) => a.localeCompare(b));
  const result = out.join('\n');
  return {
    values: [
      { label: 'Unique lines', value: fmt(out.length, 0), primary: true },
      { label: 'Lines in input', value: fmt(lines.length, 0) },
      { label: 'Duplicates removed', value: fmt(lines.length - out.length, 0) },
    ],
    text: result,
    textLabel: 'Result',
    download: { filename: 'unique-lines.txt', content: result, mime: 'text/plain' },
  };
};

const lineBreakRemover: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  if (!text) return { error: 'Paste some text first.' };
  const mode = str(input, 'mode', 'keep-paragraphs');
  let out: string;
  if (mode === 'join') out = text.replace(/\s*\r?\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
  else if (mode === 'none') out = text.replace(/\s+/g, ' ').trim();
  else out = text.split(/\r?\n\s*\r?\n/).map((p) => p.replace(/\s*\r?\n\s*/g, ' ').replace(/[ \t]{2,}/g, ' ').trim()).filter(Boolean).join('\n\n');
  const removed = (text.match(/\r?\n/g) || []).length - (out.match(/\n/g) || []).length;
  return {
    values: [
      { label: 'Line breaks removed', value: fmt(Math.max(0, removed), 0), primary: true },
      { label: 'Characters after', value: fmt(out.length, 0) },
    ],
    text: out,
    textLabel: 'Result',
    download: { filename: 'clean-text.txt', content: out, mime: 'text/plain' },
  };
};

/* ---------------- Fancy text ---------------- */

const SCRIPT_EXCEPTIONS: Record<string, string> = { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ' };
const FRAKTUR_EXCEPTIONS: Record<string, string> = { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' };
const DOUBLE_EXCEPTIONS: Record<string, string> = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' };
const SMALL_CAPS: Record<string, string> = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
};

function mapMath(text: string, upperStart: number, lowerStart: number, digitStart?: number, exceptions: Record<string, string> = {}): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch >= 'A' && ch <= 'Z') {
      out += exceptions[ch] || String.fromCodePoint(upperStart + (ch.charCodeAt(0) - 65));
    } else if (ch >= 'a' && ch <= 'z') {
      out += String.fromCodePoint(lowerStart + (ch.charCodeAt(0) - 97));
    } else if (digitStart !== undefined && ch >= '0' && ch <= '9') {
      out += String.fromCodePoint(digitStart + (ch.charCodeAt(0) - 48));
    } else out += ch;
  }
  return out;
}

function mapOffset(text: string, upperStart: number, lowerStart: number, digitStart?: number): string {
  let out = '';
  for (const ch of text) {
    if (ch >= 'A' && ch <= 'Z') out += String.fromCodePoint(upperStart + (ch.charCodeAt(0) - 65));
    else if (ch >= 'a' && ch <= 'z') out += String.fromCodePoint(lowerStart + (ch.charCodeAt(0) - 97));
    else if (digitStart !== undefined && ch >= '0' && ch <= '9') out += String.fromCodePoint(digitStart + (ch.charCodeAt(0) - 48));
    else out += ch;
  }
  return out;
}

export function fancyStyles(text: string): { name: string; value: string }[] {
  const styles: { name: string; value: string }[] = [
    { name: 'Bold', value: mapMath(text, 0x1d400, 0x1d41a, 0x1d7ce) },
    { name: 'Italic', value: mapMath(text, 0x1d434, 0x1d44e, undefined, { h: 'ℎ' }) },
    { name: 'Bold Italic', value: mapMath(text, 0x1d468, 0x1d482) },
    { name: 'Script', value: mapMath(text, 0x1d49c, 0x1d4b6, undefined, SCRIPT_EXCEPTIONS) },
    { name: 'Bold Script', value: mapMath(text, 0x1d4d0, 0x1d4ea) },
    { name: 'Gothic', value: mapMath(text, 0x1d504, 0x1d51e, undefined, FRAKTUR_EXCEPTIONS) },
    { name: 'Double Struck', value: mapMath(text, 0x1d538, 0x1d552, 0x1d7d8, DOUBLE_EXCEPTIONS) },
    { name: 'Monospace', value: mapMath(text, 0x1d670, 0x1d68a, 0x1d7f6) },
    { name: 'Sans Bold', value: mapOffset(text, 0x1d5d4, 0x1d5ee, 0x1d7ec) },
    { name: 'Circled', value: mapOffset(text, 0x24b6, 0x24d0, 0x2460) },
    { name: 'Fullwidth', value: mapOffset(text, 0xff21, 0xff41, 0xff10).replace(/ /g, '　') },
    { name: 'Small Caps', value: Array.from(text, (c) => SMALL_CAPS[c.toLowerCase()] || c).join('') },
  ];
  return styles;
}

const fancyText: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  if (!text.trim()) return { error: 'Type some text to style.' };
  const styles = fancyStyles(text);
  const output = styles.map((s) => `${s.name}:\n${s.value}`).join('\n\n');
  return {
    values: [
      { label: 'Styles generated', value: fmt(styles.length, 0), primary: true },
      { label: 'Tip', value: 'Copy any style below' },
    ],
    text: output,
    textLabel: 'Fancy text styles',
    download: { filename: 'fancy-text.txt', content: output, mime: 'text/plain' },
  };
};

/* ---------------- Lorem Ipsum ---------------- */

const LOREM_WORDS = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');

const loremIpsum: (input: FormInput) => ToolResult = (input) => {
  const unit = str(input, 'unit', 'paragraphs');
  const count = Math.min(100, Math.max(1, Math.round(num(input, 'count', 3))));
  const classic = bool(input, 'startClassic', true);
  const sentence = () => {
    const len = 8 + Math.floor(Math.random() * 10);
    const ws: string[] = [];
    for (let i = 0; i < len; i++) ws.push(LOREM_WORDS[Math.floor(Math.random() * LOREM_WORDS.length)]);
    ws[0] = ws[0].charAt(0).toUpperCase() + ws[0].slice(1);
    return ws.join(' ') + (Math.random() > 0.85 ? '?' : '.');
  };
  const paragraph = () => {
    const n = 4 + Math.floor(Math.random() * 3);
    return Array.from({ length: n }, sentence).join(' ');
  };
  let out: string;
  if (unit === 'words') {
    const ws: string[] = [];
    for (let i = 0; i < count; i++) ws.push(LOREM_WORDS[Math.floor(Math.random() * LOREM_WORDS.length)]);
    out = ws.join(' ');
  } else if (unit === 'sentences') {
    out = Array.from({ length: count }, sentence).join(' ');
  } else {
    out = Array.from({ length: count }, paragraph).join('\n\n');
  }
  if (classic) {
    const classicStart = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
    if (/^lorem ipsum/i.test(out)) out = out; // already starts with lorem
    else out = classicStart + ' ' + out.charAt(0).toLowerCase() + out.slice(1);
  }
  return {
    values: [
      { label: 'Generated', value: `${fmt(count, 0)} ${unit}`, primary: true },
      { label: 'Words', value: fmt(words(out).length, 0) },
    ],
    text: out,
    textLabel: 'Placeholder text',
    download: { filename: 'lorem-ipsum.txt', content: out, mime: 'text/plain' },
  };
};

/* ---------------- Diff ---------------- */

function diffLines(a: string[], b: string[]): { type: 'same' | 'add' | 'del'; value: string }[] {
  const n = a.length;
  const m = b.length;
  if (n * m > 4_000_000) {
    // Fallback for very large inputs: simple prefix/suffix comparison.
    const out: { type: 'same' | 'add' | 'del'; value: string }[] = [];
    let i = 0;
    while (i < n && i < m && a[i] === b[i]) {
      out.push({ type: 'same', value: a[i] });
      i++;
    }
    for (let x = i; x < n; x++) out.push({ type: 'del', value: a[x] });
    for (let y = i; y < m; y++) out.push({ type: 'add', value: b[y] });
    return out;
  }
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: { type: 'same' | 'add' | 'del'; value: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', value: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', value: a[i] });
      i++;
    } else {
      out.push({ type: 'add', value: b[j] });
      j++;
    }
  }
  while (i < n) out.push({ type: 'del', value: a[i++] });
  while (j < m) out.push({ type: 'add', value: b[j++] });
  return out;
}

const textComparison: (input: FormInput) => ToolResult = (input) => {
  const left = str(input, 'left');
  const right = str(input, 'right');
  if (!left && !right) return { error: 'Paste text in both boxes to compare.' };
  const mode = str(input, 'mode', 'line');
  if (mode === 'word') {
    const a = left.split(/(\s+)/);
    const b = right.split(/(\s+)/);
    const diff = diffLines(a, b);
    let inlineText = '';
    let added = 0;
    let removed = 0;
    for (const d of diff) {
      if (d.type === 'same') inlineText += d.value;
      else if (d.type === 'add') {
        if (!/^\s+$/.test(d.value)) added++;
        inlineText += `⟦+${d.value}+⟧`;
      } else {
        if (!/^\s+$/.test(d.value)) removed++;
        inlineText += `⟦-${d.value}-⟧`;
      }
    }
    return {
      values: [
        { label: 'Words added', value: fmt(added, 0), primary: true, hint: 'Shown as ⟦+word+⟧' },
        { label: 'Words removed', value: fmt(removed, 0), hint: 'Shown as ⟦-word-⟧' },
        { label: 'Identical', value: added === 0 && removed === 0 ? 'Yes' : 'No' },
      ],
      text: inlineText,
      textLabel: 'Inline word comparison',
      download: { filename: 'diff.txt', content: inlineText, mime: 'text/plain' },
    };
  }
  const diff = diffLines(left.split(/\r?\n/), right.split(/\r?\n/));
  const added = diff.filter((d) => d.type === 'add').length;
  const removed = diff.filter((d) => d.type === 'del').length;
  const text = diff.map((d) => `${d.type === 'add' ? '+' : d.type === 'del' ? '-' : ' '} ${d.value}`).join('\n');
  const tableRows = diff.filter((d) => d.type !== 'same').map((d, i) => [i + 1, d.type === 'add' ? 'Added' : 'Removed', d.value]).slice(0, 200);
  return {
    values: [
      { label: 'Lines added', value: fmt(added, 0), primary: true },
      { label: 'Lines removed', value: fmt(removed, 0) },
      { label: 'Lines unchanged', value: fmt(diff.filter((d) => d.type === 'same').length, 0) },
      { label: 'Identical', value: added === 0 && removed === 0 ? 'Yes' : 'No' },
    ],
    text,
    textLabel: 'Line comparison (+ added, - removed)',
    download: { filename: 'diff.txt', content: text, mime: 'text/plain' },
    table: tableRows.length ? { columns: ['#', 'Change', 'Line'], rows: tableRows } : undefined,
  };
};

export const TEXT_OPS: Record<string, (input: FormInput) => ToolResult> = {
  'case-converter': caseConverter,
  'word-counter': wordCounter,
  'character-counter': characterCounter,
  'duplicate-line-remover': duplicateLines,
  'line-break-remover': lineBreakRemover,
  'fancy-text': fancyText,
  'lorem-ipsum': loremIpsum,
  compare: textComparison,
};

export { splitSentences };
