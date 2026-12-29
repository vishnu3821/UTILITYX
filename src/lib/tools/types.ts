export type CategoryId =
  | 'pdf'
  | 'image'
  | 'media'
  | 'text'
  | 'ai'
  | 'calculator'
  | 'developer'
  | 'security'
  | 'education'
  | 'social'
  | 'finance'
  | 'datetime'
  | 'generator'
  | 'convert'
  | 'everyday';

export type ToolStatus = 'published' | 'beta' | 'requires_key' | 'maintenance' | 'coming_soon';

export type FieldType =
  | 'text'
  | 'number'
  | 'textarea'
  | 'select'
  | 'checkbox'
  | 'color'
  | 'date'
  | 'datetime-local'
  | 'time'
  | 'range';

export interface FieldOption {
  label: string;
  value: string | number;
}

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  defaultValue?: string | number | boolean;
  options?: FieldOption[];
  min?: number;
  max?: number;
  step?: number | 'any';
  unit?: string;
  help?: string;
  rows?: number;
  full?: boolean;
}

export interface ToolDef {
  /** Stable unique ID used by APIs and the database. Same as slug. */
  id: string;
  slug: string;
  name: string;
  category: CategoryId;
  description: string;
  longDescription?: string;
  keywords: string[];
  /** Which client/server engine renders the tool. */
  engine: string;
  runtime: 'client' | 'server';
  /** Operation name passed to the engine. Defaults to the tool id. */
  op?: string;
  fields?: FieldDef[];
  config?: Record<string, unknown>;
  icon?: string;
  featured?: boolean;
  trending?: boolean;
  popular?: boolean;
  status: ToolStatus;
  /** Env variable that must be set for this tool to run. */
  requiresKey?: string;
  /** Server tools: accepted file types, max number of files, max size per file in MB. */
  accept?: string;
  maxFiles?: number;
  maxSizeMb?: number;
  outputLabel?: string;
  /** Hint shown under the input. */
  inputHint?: string;
}

export interface CategoryDef {
  id: CategoryId;
  name: string;
  slug: string;
  description: string;
  icon: string;
  gradient: string;
}

export interface ResultValue {
  label: string;
  value: string;
  hint?: string;
  primary?: boolean;
}

export interface ToolResult {
  values?: ResultValue[];
  text?: string;
  textLabel?: string;
  table?: { columns: string[]; rows: (string | number)[][] };
  download?: {
    filename: string;
    content?: string;
    blob?: Blob;
    mime?: string;
  };
  html?: string;
  note?: string;
  error?: string;
}

export type FormInput = Record<string, string | number | boolean>;
export type ComputeFn = (input: FormInput) => ToolResult | Promise<ToolResult>;
