import { describe, expect, it } from 'vitest';
import { CATEGORIES, TOOLS, countTools, getTool, searchTools } from '@/lib/tools/registry';
import { FORM_COMPUTE } from '@/lib/tools/compute';
import { TEXT_OPS } from '@/lib/tools/textops';
import { WRITING_FNS } from '@/lib/tools/writing';

const ENGINES = [
  'form', 'text', 'writing', 'server', 'image', 'code',
  'password-generator', 'password-checker', 'hash-generator', 'qr-generator', 'qr-scanner', 'metadata', 'checksum', 'file-encryptor',
  'clock', 'countdown', 'stopwatch', 'alarm', 'calendar', 'timezone-converter',
  'timetable', 'flashcards', 'quiz-maker', 'notes',
  'invoice', 'receipt', 'expense-tracker',
  'test-data', 'barcode', 'color-palette', 'gradient', 'wheel', 'unit-converter',
  'speed-test', 'packing-checklist', 'todo-list',
  'audio-recorder', 'tts', 'speech-to-text', 'video-thumbnail',
  'chatbot', 'translator', 'image-generator', 'presentation-maker',
];

describe('tool registry', () => {
  it('contains at least 150 tools', () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(150);
  });

  it('has unique ids and slugs', () => {
    const ids = TOOLS.map((t) => t.id);
    const slugs = TOOLS.map((t) => t.slug);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('has 15 categories with at least 8 tools each', () => {
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(15);
    const counts = countTools();
    for (const c of CATEGORIES) {
      expect(counts[c.id], `category ${c.id}`).toBeGreaterThanOrEqual(8);
    }
    expect(CATEGORIES.reduce((sum, c) => sum + (counts[c.id] || 0), 0)).toBe(TOOLS.length);
    expect(counts.all).toBe(TOOLS.length);
  });

  it('every tool has complete metadata', () => {
    for (const t of TOOLS) {
      expect(t.name.length, t.id).toBeGreaterThan(2);
      expect(t.description.length, t.id).toBeGreaterThan(10);
      expect(['published', 'beta', 'requires_key'], t.id).toContain(t.status);
      expect(['client', 'server'], t.id).toContain(t.runtime);
      expect(ENGINES, `engine of ${t.id}`).toContain(t.engine);
      expect(t.keywords.length, t.id).toBeGreaterThan(0);
    }
  });

  it('every tool resolves to a registered implementation', () => {
    const maps: Record<string, Record<string, unknown>> = { form: FORM_COMPUTE, text: TEXT_OPS, writing: WRITING_FNS };
    for (const t of TOOLS) {
      const key = t.op || t.id;
      if (maps[t.engine]) {
        expect(typeof maps[t.engine][key], `${t.id} uses ${t.engine}:${key}`).toBe('function');
      }
    }
  });

  it('all server tools have a uniform safe shape', () => {
    for (const t of TOOLS.filter((x) => x.runtime === 'server')) {
      if (t.id === 'ai-presentation-maker' || t.id === 'ai-chatbot' || t.id === 'ai-translator') continue;
      expect(t.maxFiles ?? 1, t.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('searchTools finds tools by keyword and category', () => {
    expect(searchTools('pdf').length).toBeGreaterThan(5);
    expect(searchTools('', 'pdf').every((t) => t.category === 'pdf')).toBe(true);
    expect(getTool('pdf-merge')?.category).toBe('pdf');
    expect(getTool('does-not-exist')).toBeUndefined();
  });

  it('only the chatbot requires an external API key', () => {
    const keyed = TOOLS.filter((t) => t.status === 'requires_key');
    expect(keyed.map((t) => t.id)).toEqual(['ai-chatbot']);
  });
});
