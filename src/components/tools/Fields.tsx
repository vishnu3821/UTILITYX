'use client';

import type { FieldDef } from '@/lib/tools/types';
import type { FormInput } from '@/lib/tools/types';

export type FieldValues = Record<string, string | number | boolean>;

export function initialValues(fields: FieldDef[] | undefined, overrides: Record<string, unknown> = {}): FieldValues {
  const out: FieldValues = {};
  for (const f of fields || []) {
    if (f.key in overrides) {
      out[f.key] = overrides[f.key] as string | number | boolean;
    } else if (f.defaultValue !== undefined) {
      out[f.key] = f.defaultValue;
    } else if (f.type === 'checkbox') {
      out[f.key] = false;
    } else if (f.type === 'number' || f.type === 'range') {
      out[f.key] = '';
    } else {
      out[f.key] = '';
    }
  }
  return out;
}

export function toInput(values: FieldValues): FormInput {
  return values as FormInput;
}

export function FieldsForm({
  fields,
  values,
  onChange,
  disabled = false,
  idPrefix = 'f',
}: {
  fields: FieldDef[];
  values: FieldValues;
  onChange: (key: string, value: string | number | boolean) => void;
  disabled?: boolean;
  idPrefix?: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => {
        const id = `${idPrefix}-${f.key}`;
        const value = values[f.key];
        if (f.type === 'checkbox') {
          return (
            <label key={f.key} htmlFor={id} className={`flex cursor-pointer select-none items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm font-medium text-slate-700 transition-colors hover:border-blue-200 ${f.full ? 'sm:col-span-2' : ''}`}>
              <input id={id} type="checkbox" checked={!!value} disabled={disabled} onChange={(e) => onChange(f.key, e.target.checked)} />
              <span>
                {f.label}
                {f.help && <span className="block text-xs font-normal text-muted">{f.help}</span>}
              </span>
            </label>
          );
        }
        return (
          <div key={f.key} className={f.full || f.type === 'textarea' ? 'sm:col-span-2' : ''}>
            <label htmlFor={id} className="label">
              {f.label}
              {f.type === 'range' && <span className="ml-2 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{String(value || f.min || 0)}{f.unit || ''}</span>}
            </label>
            {f.type === 'textarea' && (
              <textarea
                id={id}
                className="input font-mono text-[13px]"
                rows={f.rows || 6}
                placeholder={f.placeholder}
                value={String(value ?? '')}
                disabled={disabled}
                onChange={(e) => onChange(f.key, e.target.value)}
              />
            )}
            {f.type === 'select' && (
              <select id={id} className="input" value={String(value ?? '')} disabled={disabled} onChange={(e) => onChange(f.key, e.target.value)}>
                {f.options?.map((o) => (
                  <option key={String(o.value)} value={o.value}>{o.label}</option>
                ))}
              </select>
            )}
            {f.type === 'range' && (
              <input
                id={id}
                type="range"
                className="mt-2 w-full"
                min={f.min ?? 0}
                max={f.max ?? 100}
                step={f.step === 'any' ? 0.01 : f.step ?? 1}
                value={Number(value ?? f.min ?? 0)}
                disabled={disabled}
                onChange={(e) => onChange(f.key, Number(e.target.value))}
              />
            )}
            {(f.type === 'text' || f.type === 'number' || f.type === 'date' || f.type === 'datetime-local' || f.type === 'time' || f.type === 'color') && (
              <div className="relative">
                <input
                  id={id}
                  type={f.type}
                  className={`input ${f.type === 'color' ? '!w-20 !p-0' : ''}`}
                  placeholder={f.placeholder}
                  value={String(value ?? '')}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  disabled={disabled}
                  onChange={(e) => onChange(f.key, f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
                />
                {f.unit && f.type === 'number' && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">{f.unit}</span>}
              </div>
            )}
            {f.help && <p className="mt-1.5 text-xs leading-relaxed text-muted">{f.help}</p>}
          </div>
        );
      })}
    </div>
  );
}
