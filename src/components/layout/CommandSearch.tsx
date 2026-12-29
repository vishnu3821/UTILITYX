'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import { CATEGORY_MAP } from '@/lib/categories';

export interface SearchTool {
  slug: string;
  name: string;
  category: string;
  description: string;
  icon?: string;
}

export default function CommandSearch({ open, onClose, tools }: { open: boolean; onClose: () => void; tools: SearchTool[] }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tools.slice(0, 9);
    const terms = q.split(/\s+/);
    return tools
      .map((t) => {
        const name = t.name.toLowerCase();
        const hay = `${name} ${t.description.toLowerCase()} ${t.category} ${CATEGORY_MAP[t.category]?.name.toLowerCase() || ''}`;
        let score = 0;
        for (const term of terms) {
          if (name.startsWith(term)) score += 6;
          else if (name.includes(term)) score += 4;
          else if (hay.includes(term)) score += 1;
          else return null;
        }
        return { tool: t, score };
      })
      .filter((x): x is { tool: SearchTool; score: number } => x !== null)
      .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
      .slice(0, 14)
      .map((x) => x.tool);
  }, [query, tools]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const go = (slug: string) => {
    onClose();
    router.push(`/tools/${slug}`);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[active]) go(results[active].slug);
      else if (query.trim()) {
        onClose();
        router.push(`/tools?q=${encodeURIComponent(query.trim())}`);
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-900/35 px-4 pt-[10vh] backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="w-full max-w-2xl overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-[0_40px_90px_-25px_rgba(23,37,84,0.5)]"
            role="dialog"
            aria-modal="true"
            aria-label="Search tools"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
              <Icon name="Search" size={19} className="shrink-0 text-brand" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={`Search ${tools.length} tools — try "pdf", "compress", "invoice"…`}
                className="w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-slate-400"
                aria-label="Search tools"
                role="combobox"
                aria-expanded="true"
                aria-controls="search-results"
              />
              <kbd className="hidden rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] font-semibold text-slate-500 sm:block">ESC</kbd>
            </div>
            <div id="search-results" className="max-h-[52vh] overflow-y-auto p-2" role="listbox">
              {results.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm font-semibold text-ink">No tools match “{query}”.</p>
                  <p className="mt-1 text-xs text-muted">Try a different word, or browse all tools.</p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm mt-4"
                    onClick={() => {
                      onClose();
                      router.push(`/tools?q=${encodeURIComponent(query.trim())}`);
                    }}
                  >
                    Search the full directory
                  </button>
                </div>
              ) : (
                results.map((t, i) => {
                  const cat = CATEGORY_MAP[t.category];
                  return (
                    <button
                      key={t.slug}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(t.slug)}
                      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${i === active ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
                    >
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${cat?.gradient || 'from-brand to-brand-dark'} text-white`}>
                        <Icon name={t.icon} size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{t.name}</span>
                        <span className="block truncate text-xs text-muted">{t.description}</span>
                      </span>
                      <span className="hidden shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200 sm:block">{cat?.name}</span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[11px] text-slate-500">
              <span className="flex items-center gap-3">
                <span><kbd className="rounded border border-slate-200 bg-white px-1 font-mono">↑</kbd> <kbd className="rounded border border-slate-200 bg-white px-1 font-mono">↓</kbd> to navigate</span>
                <span><kbd className="rounded border border-slate-200 bg-white px-1 font-mono">↵</kbd> to open</span>
              </span>
              <span>{tools.length} tools · 15 categories</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
