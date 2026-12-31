'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';

interface NotifItem {
  id: string;
  title: string;
  body: string;
  type: string;
  read: boolean;
  createdAt: string;
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotifItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/notifications', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.success) {
        setItems((json.data.notifications || []).slice(0, 6));
        setUnread(Number(json.data.unread || 0));
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const markAllRead = async () => {
    try {
      const res = await fetch('/api/v1/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      if (res.ok) {
        setUnread(0);
        setItems((prev) => prev.map((x) => ({ ...x, read: true })));
      }
    } catch {
      /* ignore */
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void load();
        }}
        aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ''}`}
        aria-expanded={open}
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white/80 text-slate-600 transition hover:border-blue-300 hover:text-brand"
      >
        <Icon name="Bell" size={16} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-4.5 h-4.5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="card absolute right-0 z-50 mt-2 w-80 overflow-hidden p-0 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-ink">Notifications</span>
              {unread > 0 && (
                <button type="button" onClick={() => void markAllRead()} className="text-[11px] font-semibold text-brand hover:underline">
                  Mark all read
                </button>
              )}
            </div>

            {loading && items.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted">Loading…</p>
            ) : items.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted">No notifications yet.</p>
            ) : (
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto scrollbar-thin">
                {items.map((n) => (
                  <li key={n.id} className={`px-4 py-3 text-xs ${n.read ? '' : 'bg-brand-50/40'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-ink">{n.title}</p>
                      {!n.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand" />}
                    </div>
                    {n.body && <p className="mt-0.5 line-clamp-2 text-muted">{n.body}</p>}
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-center">
              <Link href="/dashboard/notifications" onClick={() => setOpen(false)} className="text-xs font-semibold text-brand hover:underline">
                View all notifications →
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
