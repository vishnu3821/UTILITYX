'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ToolDef, ToolResult } from '@/lib/tools/types';
import { FORM_COMPUTE } from '@/lib/tools/compute';
import { FieldsForm, initialValues, toInput, type FieldValues } from './Fields';
import { Alert, ProcessingPanel, ResultView, Spinner, useElapsed } from './ui';
import { useToolRuntime } from './runtime';

export default function FormTool({ tool }: { tool: ToolDef }) {
  const fields = tool.fields || [];
  const [values, setValues] = useState<FieldValues>(() => initialValues(fields));
  const [result, setResult] = useState<ToolResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('Calculating…');
  const elapsed = useElapsed(busy);
  const { record } = useToolRuntime();
  const op = tool.op || tool.id;
  const compute = FORM_COMPUTE[op];
  const runIdRef = useRef(0);

  const run = useCallback(
    async (vals: FieldValues, announce = true) => {
      if (!compute) {
        setResult({ error: 'This tool is not available yet.' });
        return;
      }
      const id = ++runIdRef.current;
      if (announce) setBusy(true);
      const started = Date.now();
      try {
        const res = await compute(toInput(vals));
        if (id !== runIdRef.current) return;
        setResult(res);
        const ok = !res.error;
        record(
          ok ? (res.values?.[0]?.value || res.note || 'Completed').toString().slice(0, 120) : (res.error || 'Failed').slice(0, 120),
          ok ? 'success' : 'failed',
          Date.now() - started
        );
      } catch (e) {
        if (id !== runIdRef.current) return;
        setResult({ error: `Something went wrong: ${(e as Error).message}` });
      } finally {
        if (id === runIdRef.current) setBusy(false);
      }
    },
    [compute, record]
  );

  // Auto-calculate once with the default values so the page is immediately useful.
  useEffect(() => {
    if (op === 'currency') return;
    void run(values, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (key: string, value: string | number | boolean) => {
    setValues((v) => ({ ...v, [key]: value }));
  };

  const reset = () => {
    const init = initialValues(fields);
    setValues(init);
    setResult(null);
    runIdRef.current++;
    setBusy(false);
    if (op !== 'currency') void run(init, false);
  };

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setStage(op === 'currency' ? 'Fetching live exchange rates…' : 'Calculating…');
          void run(values);
        }}
        className="card p-5 sm:p-6"
      >
        <FieldsForm fields={fields} values={values} onChange={update} disabled={busy} />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner /> : <Icon name={op === 'currency' ? 'RefreshCw' : 'Calculator'} size={16} />}
            {busy ? 'Working…' : op === 'currency' ? 'Convert' : 'Calculate'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            <Icon name="RotateCcw" size={15} /> Reset
          </button>
          {op === 'currency' && <span className="text-xs text-muted">Live rates from the European Central Bank (via Frankfurter), cached for 1 hour.</span>}
        </div>
      </form>

      {busy && <ProcessingPanel stage={stage} elapsedMs={elapsed} />}
      {!busy && result && <ResultView result={result} outputLabel={tool.name} />}
      {!compute && <div className="mt-4"><Alert type="error">This calculator is not available.</Alert></div>}
    </div>
  );
}
