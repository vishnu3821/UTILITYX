'use client';

import { createContext, useContext } from 'react';
import type { ToolDef } from '@/lib/tools/types';
import type { AuthUser } from '@/lib/server/auth';

export interface ToolRuntime {
  tool: ToolDef;
  user: AuthUser;
  record: (summary: string, status?: 'success' | 'failed', durationMs?: number) => void;
  saveResult: (title: string, content: string) => Promise<boolean>;
}

export const ToolRuntimeContext = createContext<ToolRuntime | null>(null);

export function useToolRuntime(): ToolRuntime {
  const ctx = useContext(ToolRuntimeContext);
  if (!ctx) throw new Error('Tool runtime is not available.');
  return ctx;
}
