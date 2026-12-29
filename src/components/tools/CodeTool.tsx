'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ToolDef, ToolResult } from '@/lib/tools/types';
import { FieldsForm, initialValues, type FieldValues } from './Fields';
import { Alert, ProcessingPanel, ResultView, Spinner, useElapsed } from './ui';
import { useToolRuntime } from './runtime';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = sortDeep((value as Record<string, unknown>)[k]);
        return acc;
      }, {});
  }
  return value;
}

function jsonStructure(value: unknown, depth = 0): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return depth > 2 ? 'array' : `array[${value.length}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>);
    if (depth >= 2) return `object{${keys.length}}`;
    return `{\n${keys.map((k) => `${'  '.repeat(depth + 1)}${k}: ${jsonStructure((value as Record<string, unknown>)[k], depth + 1)}`).join('\n')}\n${'  '.repeat(depth)}}`;
  }
  return typeof value;
}

function positionToLineCol(text: string, pos: number): { line: number; col: number } {
  const before = text.slice(0, pos);
  const lines = before.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

const ACTION_LABEL: Record<string, string> = {
  'json-format': 'Format JSON',
  'json-validate': 'Validate JSON',
  base64: 'Convert',
  url: 'Convert',
  'html-format': 'Format HTML',
  regex: 'Test regex',
  uuid: 'Generate UUIDs',
  markdown: 'Render preview',
  jwt: 'Decode token',
  'minify-css': 'Minify CSS',
  'minify-js': 'Minify JavaScript',
};

export default function CodeTool({ tool }: { tool: ToolDef }) {
  const fields = tool.fields || [];
  const op = tool.op || tool.id;
  const [values, setValues] = useState<FieldValues>(() => initialValues(fields));
  const [result, setResult] = useState<ToolResult | null>(null);
  const [busy, setBusy] = useState(false);
  const elapsed = useElapsed(busy);
  const { record } = useToolRuntime();
  const ranOnce = useRef(false);

  const update = (key: string, value: string | number | boolean) => setValues((v) => ({ ...v, [key]: value }));
  const text = String(values.text ?? '');
  const isServer = op === 'minify-css' || op === 'minify-js';

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setResult(null);
    if (op === 'json-format') {
      try {
        const parsed = JSON.parse(text);
        const data = values.sortKeys ? sortDeep(parsed) : parsed;
        const indent = values.indent === 'tab' ? '\t' : Number(values.indent) || 2;
        const out = JSON.stringify(data, null, indent);
        const size = new Blob([text]).size;
        const outSize = new Blob([out]).size;
        setResult({
          values: [
            { label: 'Valid JSON', value: 'Yes', primary: true },
            { label: 'Input size', value: `${size} bytes` },
            { label: 'Formatted size', value: `${outSize} bytes` },
            { label: 'Top-level type', value: Array.isArray(parsed) ? `array (${parsed.length} items)` : parsed === null ? 'null' : typeof parsed },
          ],
          text: out,
          textLabel: 'Formatted JSON',
          download: { filename: 'formatted.json', content: out, mime: 'application/json' },
          note: 'Formatted with JSON.stringify. Keys keep their order unless "Sort keys" is checked.',
        });
      } catch (err) {
        const msg = (err as Error).message;
        const posMatch = /position (\d+)/.exec(msg);
        let extra = '';
        if (posMatch) {
          const { line, col } = positionToLineCol(text, Number(posMatch[1]));
          extra = ` (line ${line}, column ${col})`;
        }
        setResult({ error: `Invalid JSON${extra}: ${msg.replace(/ in JSON at position \d+.*$/, '')}` });
      }
      return;
    }
    if (op === 'json-validate') {
      if (!text.trim()) {
        setResult({ error: 'Paste JSON to validate.' });
        return;
      }
      try {
        const parsed = JSON.parse(text);
        setResult({
          values: [
            { label: 'Result', value: 'Valid JSON ✓', primary: true },
            { label: 'Top-level type', value: Array.isArray(parsed) ? `array (${parsed.length} items)` : parsed === null ? 'null' : typeof parsed },
            { label: 'Size', value: `${new Blob([text]).size} bytes` },
          ],
          text: jsonStructure(parsed),
          textLabel: 'Structure',
          note: 'Parsed with the browser JSON parser. No data leaves your device.',
        });
      } catch (err) {
        const msg = (err as Error).message;
        const posMatch = /position (\d+)/.exec(msg);
        const extra = posMatch ? (() => {
          const { line, col } = positionToLineCol(text, Number(posMatch[1]));
          return ` Line ${line}, column ${col}.`;
        })() : '';
        setResult({ error: `Invalid JSON.${extra} ${msg.replace(/ in JSON at position \d+.*$/, '')}` });
      }
      return;
    }
    if (op === 'base64') {
      if (!text) {
        setResult({ error: 'Enter some text first.' });
        return;
      }
      try {
        if (values.mode === 'encode') {
          const bytes = new TextEncoder().encode(text);
          let bin = '';
          bytes.forEach((b) => (bin += String.fromCharCode(b)));
          let out = btoa(bin);
          if (values.urlSafe) out = out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
          setResult({
            values: [{ label: 'Encoded', value: `${out.length} characters`, primary: true }, { label: 'Input', value: `${bytes.length} bytes` }],
            text: out,
            textLabel: 'Base64',
            download: { filename: 'encoded.txt', content: out, mime: 'text/plain' },
          });
        } else {
          let normalized = text.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
          while (normalized.length % 4) normalized += '=';
          const bin = atob(normalized);
          const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
          const out = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
          setResult({
            values: [{ label: 'Decoded', value: `${bytes.length} bytes`, primary: true }, { label: 'Characters', value: `${out.length}` }],
            text: out,
            textLabel: 'Decoded text',
            download: { filename: 'decoded.txt', content: out, mime: 'text/plain;charset=utf-8' },
          });
        }
      } catch {
        setResult({ error: 'That is not valid Base64 (or the decoded bytes are not UTF-8 text).' });
      }
      return;
    }
    if (op === 'url') {
      if (!text) {
        setResult({ error: 'Enter a URL or text first.' });
        return;
      }
      try {
        let out: string;
        if (values.mode === 'encode') out = values.scope === 'uri' ? encodeURI(text) : encodeURIComponent(text);
        else out = decodeURIComponent(text.replace(/\+/g, ' '));
        setResult({
          values: [{ label: values.mode === 'encode' ? 'Encoded' : 'Decoded', value: `${out.length} characters`, primary: true }],
          text: out,
          textLabel: values.mode === 'encode' ? 'Encoded output' : 'Decoded output',
          download: { filename: 'url-output.txt', content: out, mime: 'text/plain' },
        });
      } catch {
        setResult({ error: 'Could not decode: the input contains invalid percent-encoding (for example "%E0%A4").' });
      }
      return;
    }
    if (op === 'html-format') {
      if (!text.trim()) {
        setResult({ error: 'Paste some HTML first.' });
        return;
      }
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mod: any = await import('js-beautify');
        const beautify = mod.default || mod;
        const out: string = beautify.html(text, { indent_size: values.indent === 'tab' ? 1 : Number(values.indent) || 2, indent_char: values.indent === 'tab' ? '\t' : ' ', wrap_line_length: 0, preserve_newlines: true });
        setResult({
          values: [{ label: 'Formatted', value: `${out.split('\n').length} lines`, primary: true }, { label: 'Size', value: `${new Blob([out]).size} bytes` }],
          text: out,
          textLabel: 'Formatted HTML',
          download: { filename: 'formatted.html', content: out, mime: 'text/html' },
        });
      } catch (err) {
        setResult({ error: `Could not format HTML: ${(err as Error).message}` });
      }
      return;
    }
    if (op === 'regex') {
      const pattern = String(values.pattern ?? '');
      const flags = String(values.flags ?? '').replace(/[^gimsuy]/g, '');
      const testText = String(values.text ?? '');
      if (!pattern) {
        setResult({ error: 'Enter a regular expression pattern.' });
        return;
      }
      let re: RegExp;
      try {
        re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
      } catch (err) {
        setResult({ error: `Invalid regular expression: ${(err as Error).message}` });
        return;
      }
      const matches: { index: number; text: string; groups: string[] }[] = [];
      let html = '';
      let last = 0;
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = re.exec(testText)) !== null && guard++ < 5000) {
        matches.push({ index: m.index, text: m[0], groups: m.slice(1).map((g) => g ?? '') });
        html += escapeHtml(testText.slice(last, m.index)) + `<mark class="rounded bg-amber-200 px-0.5 text-slate-900">${escapeHtml(m[0] || '(empty match)')}</mark>`;
        last = m.index + m[0].length;
        if (m[0].length === 0) re.lastIndex++;
      }
      html += escapeHtml(testText.slice(last));
      setResult({
        values: [
          { label: 'Matches', value: String(matches.length), primary: true },
          { label: 'Pattern', value: `/${pattern}/${flags}`, hint: 'Global flag always enabled for highlighting' },
        ],
        html: `<div class="whitespace-pre-wrap font-mono text-[13px]">${html}</div>`,
        textLabel: 'Highlighted matches',
        table: matches.length
          ? { columns: ['#', 'Position', 'Match', 'Groups'], rows: matches.slice(0, 100).map((mm, i) => [i + 1, mm.index, mm.text || '(empty)', mm.groups.join(' | ') || '—']) }
          : undefined,
        note: matches.length ? 'Highlighted preview and capture groups are shown above.' : 'No matches found.',
      });
      return;
    }
    if (op === 'uuid') {
      const count = Math.min(200, Math.max(1, Number(values.count) || 1));
      const list: string[] = [];
      for (let i = 0; i < count; i++) {
        let id = crypto.randomUUID();
        if (values.uppercase) id = id.toUpperCase();
        if (values.noHyphens) id = id.replace(/-/g, '');
        list.push(id);
      }
      const out = list.join('\n');
      setResult({
        values: [{ label: 'UUIDs generated', value: `${count} × version 4`, primary: true }, { label: 'Randomness', value: 'Cryptographically secure', hint: 'crypto.randomUUID()' }],
        text: out,
        textLabel: 'UUIDs',
        download: { filename: 'uuids.txt', content: out, mime: 'text/plain' },
      });
      return;
    }
    if (op === 'markdown') {
      if (!text.trim()) {
        setResult({ error: 'Write some Markdown first.' });
        return;
      }
      try {
        const { marked } = await import('marked');
        const DOMPurify = (await import('dompurify')).default;
        const raw = await marked.parse(text, { gfm: true, breaks: true });
        const clean = DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
        setResult({
          values: [
            { label: 'Rendered', value: 'HTML preview ready', primary: true },
            { label: 'HTML size', value: `${new Blob([clean]).size} bytes` },
            { label: 'Markdown size', value: `${new Blob([text]).size} bytes` },
          ],
          html: clean,
          textLabel: 'Live preview',
          download: { filename: 'preview.html', content: `<!doctype html><html><head><meta charset="utf-8"><title>Markdown preview</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.6;color:#1e293b}pre{background:#0f172a;color:#e2e8f0;padding:14px;border-radius:10px;overflow:auto}code{background:#eff6ff;padding:2px 5px;border-radius:4px}pre code{background:transparent}</style></head><body>${clean}</body></html>`, mime: 'text/html' },
          note: 'The preview is sanitized with DOMPurify, so scripts and event handlers in the Markdown are removed.',
        });
      } catch (err) {
        setResult({ error: `Could not render Markdown: ${(err as Error).message}` });
      }
      return;
    }
    if (op === 'jwt') {
      const token = text.trim().replace(/^Bearer\s+/i, '');
      if (!token) {
        setResult({ error: 'Paste a JSON Web Token first.' });
        return;
      }
      const parts = token.split('.');
      if (parts.length !== 3) {
        setResult({ error: 'A JWT must have three parts separated by dots (header.payload.signature).' });
        return;
      }
      const decode = (part: string): unknown => {
        const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
        const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
        const bin = atob(padded);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        return JSON.parse(new TextDecoder().decode(bytes));
      };
      try {
        const header = decode(parts[0]) as Record<string, unknown>;
        const payload = decode(parts[1]) as Record<string, unknown>;
        const out = `HEADER\n${JSON.stringify(header, null, 2)}\n\nPAYLOAD\n${JSON.stringify(payload, null, 2)}`;
        const exp = typeof payload.exp === 'number' ? new Date(payload.exp * 1000) : null;
        const values: NonNullable<ToolResult['values']> = [
          { label: 'Algorithm', value: String(header.alg ?? 'unknown'), primary: true },
          { label: 'Signature', value: 'Not verified', hint: 'Decoding does not prove the token is genuine.' },
        ];
        if (exp) values.push({ label: 'Expires', value: exp.toLocaleString(), hint: exp.getTime() < Date.now() ? 'This token has expired.' : 'Still valid by time.' });
        if (typeof payload.iat === 'number') values.push({ label: 'Issued at', value: new Date(payload.iat * 1000).toLocaleString() });
        setResult({ values, text: out, textLabel: 'Decoded token', download: { filename: 'decoded-jwt.txt', content: out, mime: 'text/plain' }, note: 'Never paste production tokens into sites you do not trust. Signatures are not verified here.' });
      } catch {
        setResult({ error: 'Could not decode the token. The header or payload is not valid Base64URL JSON.' });
      }
      return;
    }
    if (isServer) {
      if (!text.trim()) {
        setResult({ error: 'Paste some code first.' });
        return;
      }
      setBusy(true);
      const started = Date.now();
      try {
        const res = await fetch('/api/v1/dev/minify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: op === 'minify-css' ? 'css' : 'js', code: text, mangle: !!values.mangle }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setResult({ error: json.error || `Minify failed (HTTP ${res.status}).` });
        } else {
          const d = json.data;
          const saved = d.beforeBytes > 0 ? ((d.beforeBytes - d.afterBytes) / d.beforeBytes) * 100 : 0;
          setResult({
            values: [
              { label: 'Size saved', value: `${saved.toFixed(1)}%`, primary: true, hint: `${d.beforeBytes} → ${d.afterBytes} bytes` },
              { label: 'Minified size', value: `${d.afterBytes} bytes` },
              { label: 'Original size', value: `${d.beforeBytes} bytes` },
            ],
            text: d.output,
            textLabel: 'Minified output',
            download: { filename: op === 'minify-css' ? 'style.min.css' : 'script.min.js', content: d.output, mime: op === 'minify-css' ? 'text/css' : 'text/javascript' },
            note: d.note,
          });
          record(`Saved ${saved.toFixed(1)}% (${d.afterBytes} bytes)`, 'success', Date.now() - started);
        }
      } catch {
        setResult({ error: 'Network error while minifying. Please try again.' });
      } finally {
        setBusy(false);
      }
    }
  };

  useEffect(() => {
    if (op === 'uuid' && !ranOnce.current) {
      ranOnce.current = true;
      void run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endpointNote = useMemo(() => {
    if (op === 'minify-css') return 'Minified on the server with clean-css.';
    if (op === 'minify-js') return 'Minified on the server with Terser.';
    return null;
  }, [op]);

  return (
    <div>
      <form onSubmit={run} className="card p-5 sm:p-6">
        <FieldsForm fields={fields} values={values} onChange={update} disabled={busy} idPrefix="code" />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner /> : <Icon name={op === 'uuid' ? 'RefreshCw' : op === 'markdown' ? 'Eye' : 'Play'} size={16} />}
            {busy ? 'Working…' : ACTION_LABEL[op] || 'Run'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => { setValues(initialValues(fields)); setResult(null); }} disabled={busy}>
            <Icon name="RotateCcw" size={15} /> Reset
          </button>
          {endpointNote && <span className="text-xs text-muted">{endpointNote}</span>}
        </div>
      </form>
      {busy && <ProcessingPanel stage="Minifying your code…" elapsedMs={elapsed} />}
      {!busy && result && <ResultView result={result} outputLabel={tool.name} />}
      {!busy && !result && op === 'regex' && (
        <div className="mt-5"><Alert type="info">Press “Test regex” to see matches highlighted and capture groups listed.</Alert></div>
      )}
    </div>
  );
}
