'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ToolDef, ToolResult } from '@/lib/tools/types';
import { TEXT_OPS } from '@/lib/tools/textops';
import { FieldsForm, initialValues, toInput, type FieldValues } from './Fields';
import { ResultView, useDebounced } from './ui';
import { useToolRuntime } from './runtime';

export default function TextTool({ tool }: { tool: ToolDef }) {
  const fields = tool.fields || [];
  const op = tool.op || tool.id;
  const compute = TEXT_OPS[op];
  const [values, setValues] = useState<FieldValues>(() => initialValues(fields));
  const [result, setResult] = useState<ToolResult | null>(null);
  const debounced = useDebounced(values, 160);
  const { record } = useToolRuntime();
  const lastRecorded = useRef('');

  const textValue = String(values.text ?? '');
  const isEmpty = useMemo(() => {
    if (op === 'compare') return !String(values.left ?? '').trim() && !String(values.right ?? '').trim();
    return !textValue.trim();
  }, [op, textValue, values.left, values.right]);

  const run = useCallback(
    (vals: FieldValues) => {
      if (!compute) return;
      const started = Date.now();
      try {
        const res = compute(toInput(vals));
        setResult(res);
        if (!res.error) {
          const signature = `${res.text?.length || 0}:${res.values?.map((v) => v.value).join('|')}`;
          if (signature !== lastRecorded.current) {
            lastRecorded.current = signature;
            record((res.values?.[0]?.value || 'Completed').toString().slice(0, 120), 'success', Date.now() - started);
          }
        }
      } catch (e) {
        setResult({ error: `Something went wrong: ${(e as Error).message}` });
      }
    },
    [compute, record]
  );

  useEffect(() => {
    if (isEmpty) {
      setResult(null);
      return;
    }
    run(debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced, isEmpty]);

  const update = (key: string, value: string | number | boolean) => setValues((v) => ({ ...v, [key]: value }));
  const reset = () => {
    setValues(initialValues(fields));
    setResult(null);
    lastRecorded.current = '';
  };

  if (!compute) return null;

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(values);
        }}
        className="card p-5 sm:p-6"
      >
        <FieldsForm fields={fields} values={values} onChange={update} idPrefix="text" />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={isEmpty}>
            <Icon name="Sparkles" size={16} /> {op === 'compare' ? 'Compare' : op === 'word-counter' || op === 'character-counter' ? 'Count' : 'Convert'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={reset}>
            <Icon name="RotateCcw" size={15} /> Reset
          </button>
          <span className="text-xs text-muted">{op === 'word-counter' || op === 'character-counter' || op === 'case-converter' ? 'Updates live as you type.' : 'Results update automatically.'}</span>
        </div>
      </form>
      {result && <ResultView result={result} outputLabel={tool.name} />}
    </div>
  );
}
