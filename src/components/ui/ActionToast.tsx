'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';

interface ToastPayload {
  id: number;
  title: string;
  type: 'success' | 'error';
}

export function showActionToast(_message: string, title = 'Done!', type: 'success' | 'error' = 'success') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('utilityx:toast', { detail: { title, type } }));
}

export default function ActionToast() {
  const [toast, setToast] = useState<ToastPayload | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<{ title?: string; type?: 'success' | 'error' }>).detail;
      const next: ToastPayload = {
        id: Date.now(),
        title: detail?.title || (detail?.type === 'error' ? 'Failed' : 'Done!'),
        type: detail?.type || 'success',
      };
      setToast(next);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 1800);
    };
    window.addEventListener('utilityx:toast', onToast);
    return () => {
      window.removeEventListener('utilityx:toast', onToast);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.85 }}
          transition={{ type: 'spring', stiffness: 460, damping: 24 }}
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-100 flex flex-col items-center justify-center"
        >
          {toast.type === 'success' ? (
            <motion.div
              initial={{ scale: 0, rotate: -18 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 20, delay: 0.04 }}
              className="grid h-20 w-20 place-items-center rounded-full bg-emerald-500 text-white shadow-[0_12px_36px_rgba(16,185,129,0.5)] ring-8 ring-emerald-500/20"
            >
              <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                <motion.path
                  d="M5 13l4 4L19 7"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.36, delay: 0.12, ease: 'easeOut' }}
                />
              </svg>
            </motion.div>
          ) : (
            <div className="grid h-20 w-20 place-items-center rounded-full bg-rose-500 text-white shadow-[0_12px_36px_rgba(244,63,94,0.45)] ring-8 ring-rose-500/20">
              <Icon name="X" size={34} />
            </div>
          )}
          <span className={`mt-3 rounded-full px-4 py-1 text-sm font-extrabold tracking-wide text-white shadow-lg ${toast.type === 'success' ? 'bg-emerald-600/95' : 'bg-rose-600/95'}`}>
            {toast.title}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
