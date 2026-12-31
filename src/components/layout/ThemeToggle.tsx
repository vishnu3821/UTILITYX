'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggle = () => {
    const next = !dark;
    const apply = () => {
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('utilityx_theme', next ? 'dark' : 'light');
      } catch {
        /* ignore */
      }
      setDark(next);
    };

    const rect = btnRef.current?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const y = rect ? rect.top + rect.height / 2 : 0;
    const maxRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply();
      return;
    }

    const transition = doc.startViewTransition(apply);
    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxRadius}px at ${x}px ${y}px)`],
          },
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {});
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`relative inline-flex h-9 w-16 shrink-0 items-center overflow-hidden rounded-full border p-1 transition-colors duration-300 ${
        dark
          ? 'border-slate-700 bg-slate-900 hover:border-sky-400/60'
          : 'border-blue-200 bg-blue-50 hover:border-blue-300'
      }`}
    >
      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-amber-500/80">
        <Icon name="Sun" size={13} />
      </span>
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400">
        <Icon name="Moon" size={13} />
      </span>
      <span
        className={`relative z-10 grid h-7 w-7 place-items-center rounded-full shadow-sm transition-transform duration-300 ${
          dark
            ? 'translate-x-7 bg-slate-800 text-sky-300 ring-1 ring-slate-600'
            : 'translate-x-0 bg-white text-amber-500 ring-1 ring-blue-100'
        }`}
      >
        <Icon name={dark ? 'Moon' : 'Sun'} size={14} />
      </span>
    </button>
  );
}
