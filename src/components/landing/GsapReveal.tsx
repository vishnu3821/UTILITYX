'use client';

import { useEffect, useRef } from 'react';

/**
 * GSAP ScrollTrigger reveal. Children with [data-reveal] animate in with a stagger the first time
 * the wrapper enters the viewport. Respects prefers-reduced-motion.
 */
export default function GsapReveal({ children, className = '', stagger = 0.08, y = 28 }: { children: React.ReactNode; className?: string; stagger?: number; y?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const targets = el.querySelectorAll<HTMLElement>('[data-reveal]');
    if (reduced || !targets.length) {
      targets.forEach((t) => {
        t.style.opacity = '1';
        t.style.transform = 'none';
      });
      return;
    }
    let ctx: { revert: () => void } | undefined;
    let cancelled = false;
    (async () => {
      try {
        const gsapMod = await import('gsap');
        const stMod = await import('gsap/ScrollTrigger');
        if (cancelled) return;
        const gsap = gsapMod.gsap || gsapMod.default;
        const ScrollTrigger = stMod.ScrollTrigger || (stMod as unknown as { default: { ScrollTrigger: typeof stMod.ScrollTrigger } }).default.ScrollTrigger;
        gsap.registerPlugin(ScrollTrigger);
        ctx = gsap.context(() => {
          gsap.fromTo(
            targets,
            { y, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.75,
              stagger,
              ease: 'power3.out',
              scrollTrigger: { trigger: el, start: 'top 85%', once: true },
            }
          );
        }, el);
      } catch {
        targets.forEach((t) => {
          t.style.opacity = '1';
          t.style.transform = 'none';
        });
      }
    })();
    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, [stagger, y]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
