import { describe, expect, it } from 'vitest';
import { convertCase, fancyStyles, TEXT_OPS } from '@/lib/tools/textops';
import { buildOutline, summarizeText, WRITING_FNS, words } from '@/lib/tools/writing';
import type { ToolResult } from '@/lib/tools/types';

function allText(r: ToolResult): string {
  return [r.error || '', r.text || '', r.note || '', ...(r.values || []).map((v) => `${v.label} ${v.value}`)].join(' ');
}

describe('text tools', () => {
  it('convertCase handles upper, lower and title', () => {
    expect(convertCase('Hello World', 'upper')).toBe('HELLO WORLD');
    expect(convertCase('Hello World', 'lower')).toBe('hello world');
    expect(convertCase('hello world', 'title')).toBe('Hello World');
  });

  it('word counter counts words', () => {
    const r = TEXT_OPS['word-counter']({ text: 'one two three four' });
    expect(allText(r)).toMatch(/\b4\b/);
  });

  it('duplicate line remover removes repeated lines', () => {
    const r = TEXT_OPS['duplicate-line-remover']({ text: 'apple\nbanana\napple\ncherry', sort: false, caseSensitive: true, trim: true, ignoreEmpty: true });
    const lines = (r.text || '').split('\n').map((l) => l.trim()).filter(Boolean);
    expect(lines).toEqual(['apple', 'banana', 'cherry']);
  });

  it('text comparison reports a difference', () => {
    const r = TEXT_OPS.compare({ left: 'alpha\nbeta', right: 'alpha\ngamma', mode: 'line' });
    expect(r.error).toBeUndefined();
    expect(allText(r)).toMatch(/gamma/);
  });

  it('fancy text produces multiple styles', () => {
    const styles = fancyStyles('Hello');
    expect(styles.length).toBeGreaterThanOrEqual(8);
    expect(styles.some((s) => s.value !== 'Hello')).toBe(true);
  });
});

describe('writing tools', () => {
  const sample = 'Solar energy is clean and renewable. It reduces electricity bills for families. Solar panels need little maintenance. Many countries now install solar farms. Batteries store solar power for the night. Governments offer tax credits for solar roofs. The cost of solar panels has dropped sharply. Solar power creates new jobs in local communities.';

  it('summarizeText keeps the requested number of sentences', () => {
    const out = summarizeText(sample, 3);
    expect(out.summary.length).toBe(3);
    expect(out.originalCount).toBeGreaterThanOrEqual(8);
    expect(out.summary.every((s) => s.length > 5)).toBe(true);
  });

  it('email writer creates a complete email', () => {
    const r = WRITING_FNS.email({ purpose: 'Project update', recipient: 'Sarah', tone: 'professional', length: 'medium', keyPoints: 'Deadline moved to Friday\nNeed feedback on the draft', senderName: 'Alex' });
    expect(r.error).toBeUndefined();
    expect(r.text).toContain('Sarah');
    expect(r.text).toMatch(/Deadline moved to Friday/);
    expect(r.text).toContain('Alex');
  });

  it('buildOutline creates the requested slide count', () => {
    const out = buildOutline({ topic: 'Renewable Energy', slideCount: 6, audience: 'students', keyPoints: 'Solar power\nWind power\nHydropower' });
    expect(out.title).toContain('Renewable Energy');
    expect(out.slides.length).toBe(6);
    for (const s of out.slides) {
      expect(s.title.length).toBeGreaterThan(1);
      expect(Array.isArray(s.bullets)).toBe(true);
      expect(s.bullets.length).toBeGreaterThan(0);
    }
  });

  it('question generator produces questions from text', () => {
    const r = WRITING_FNS.questions({ text: sample, count: 5, type: 'mixed' });
    expect(r.error).toBeUndefined();
    expect(words(r.text || '').length).toBeGreaterThan(30);
  });
});
