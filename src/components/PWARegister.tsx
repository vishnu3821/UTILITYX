'use client';

import { useEffect } from 'react';

/** Registers the service worker for offline shell caching and install prompts. */
export default function PWARegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') return;
    const timer = setTimeout(() => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* Service worker is optional; ignore registration failures. */
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
