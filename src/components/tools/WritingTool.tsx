'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ToolDef, ToolResult } from '@/lib/tools/types';
import { WRITING_FNS } from '@/lib/tools/writing';
import { FieldsForm, initialValues, toInput, type FieldValues } from './Fields';
import { ProcessingPanel, ResultView, Spinner, useElapsed } from './ui';
import { useToolRuntime } from './runtime';

const ACTION_LABEL: Record<string, string> = {
  summarize: 'Summarize',
  'essay-summary': 'Summarize essay',
  paraphrase: 'Rewrite text',
  grammar: 'Check grammar',
  email: 'Write email',
  'cover-letter': 'Write cover letter',
  resume: 'Analyze resume',
  study: 'Build study guide',
  meeting: 'Summarize meeting',
  questions: 'Generate questions',
  caption: 'Generate captions',
  bio: 'Generate bios',
  hashtags: 'Generate hashtags',
  username: 'Generate usernames',
  description: 'Write description',
  'business-name': 'Generate names',
  names: 'Generate names',
  'presentation-outline': 'Build outline',
};

export default function WritingTool({ tool }: { tool: ToolDef }) {
  const fields = tool.fields || [];
  const op = tool.op || tool.id;
  const fn = WRITING_FNS[op];
  const [values, setValues] = useState<FieldValues>(() => initialValues(fields));
  const [result, setResult] = useState<ToolResult | null>(null);
  const [busy, setBusy] = useState(false);
  const elapsed = useElapsed(busy);
  const { record } = useToolRuntime();

  const update = (key: string, value: string | number | boolean) => setValues((v) => ({ ...v, [key]: value }));

  const run = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!fn) {
      setResult({ error: 'This tool is not available.' });
      return;
    }
    setBusy(true);
    const started = Date.now();
    // Defer one frame so the busy state paints before the synchronous text processing runs.
    setTimeout(() => {
      try {
        const res = fn(toInput(values));
        setResult(res);
        record(res.error ? res.error.slice(0, 120) : (res.values?.[0]?.value || 'Completed').toString().slice(0, 120), res.error ? 'failed' : 'success', Date.now() - started);
      } catch (err) {
        setResult({ error: `Something went wrong: ${(err as Error).message}` });
      } finally {
        setBusy(false);
      }
    }, 30);
  };

  const reset = () => {
    setValues(initialValues(fields));
    setResult(null);
  };

  return (
    <div>
      <form onSubmit={run} className="card p-5 sm:p-6">
        <FieldsForm fields={fields} values={values} onChange={update} disabled={busy} idPrefix="wr" />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner /> : <Icon name="Sparkles" size={16} />}
            {busy ? 'Working…' : ACTION_LABEL[op] || 'Generate'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            <Icon name="RotateCcw" size={15} /> Reset
          </button>
          <span className="text-xs text-muted">Runs locally in your browser — no API key needed.</span>
        </div>
      </form>
      {busy && <ProcessingPanel stage="Writing your result…" elapsedMs={elapsed} />}
      {!busy && result && <ResultView result={result} outputLabel={tool.name} />}
    </div>
  );
}
