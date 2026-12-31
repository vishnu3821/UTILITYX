'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';

export default function AnnouncementBanner({ text }: { text: string }) {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem('utilityx_dismissed_banner') === text);
    } catch {
      setDismissed(false);
    }
  }, [text]);

  if (!text || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem('utilityx_dismissed_banner', text);
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 right-4 left-4 z-50 ml-auto max-w-sm animate-fade-up md:bottom-5 md:left-auto md:right-5"
    >
      <div className="card flex items-start gap-3 border-brand/25 bg-white/95 p-3.5 shadow-xl backdrop-blur-xl">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand to-sky-500 text-white shadow-xs">
          <Icon name="Megaphone" size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brand">Announcement</p>
          <p className="mt-0.5 text-xs font-medium leading-relaxed text-ink">{text}</p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss announcement"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-ink"
        >
          <Icon name="X" size={14} />
        </button>
      </div>
    </div>
  );
}
