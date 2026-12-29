'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import Counter from './Counter';

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
};

export default function HeroContent({ toolCount, categoryCount, isLoggedIn }: { toolCount: number; categoryCount: number; isLoggedIn: boolean }) {
  const [q, setQ] = useState('');
  const router = useRouter();
  const reduced = useReducedMotion();
  const motionProps = reduced ? {} : { initial: 'hidden', animate: 'show', variants: container };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(q.trim() ? `/tools?q=${encodeURIComponent(q.trim())}` : '/tools');
  };

  return (
    <motion.div {...motionProps} className="relative z-10 max-w-2xl text-center lg:text-left">
      <motion.div variants={item} className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-brand shadow-[0_8px_20px_-14px_rgba(37,99,235,0.7)] backdrop-blur">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full rounded-full bg-brand opacity-60 animate-pulse-ring" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
        </span>
        {toolCount}+ tools · {categoryCount} categories · 100% free
      </motion.div>

      <motion.h1 variants={item} className="mt-6 text-[2.35rem] font-extrabold leading-[1.05] tracking-[-0.03em] text-ink sm:text-5xl lg:text-[3.7rem]">
        One Platform.
        <br />
        <span className="text-gradient">Every Tool.</span> Zero Cost.
      </motion.h1>

      <motion.p variants={item} className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg lg:mx-0">
        Merge PDFs, edit images, convert video, count words, calculate loans, generate QR codes and {toolCount - 7}+ more real tools.
        No watermarks. No hidden limits. No credit card.
      </motion.p>

      <motion.form variants={item} onSubmit={submit} className="mx-auto mt-8 flex max-w-xl items-center gap-2 rounded-2xl border border-blue-100 bg-white p-2 shadow-[0_24px_50px_-24px_rgba(37,99,235,0.55)] lg:mx-0" role="search">
        <Icon name="Search" size={19} className="ml-2.5 shrink-0 text-brand" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="What do you want to do today?"
          className="w-full bg-transparent py-2 text-[15px] text-ink outline-none placeholder:text-slate-400"
          aria-label="Search tools"
        />
        <button type="submit" className="btn btn-primary shrink-0">
          Search <Icon name="ArrowRight" size={16} />
        </button>
      </motion.form>

      <motion.div variants={item} className="mt-4 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
        <span className="text-xs font-medium text-slate-400">Popular:</span>
        {[
          { label: 'Merge PDF', slug: 'pdf-merge' },
          { label: 'Compress Image', slug: 'image-compress' },
          { label: 'JSON Formatter', slug: 'json-formatter' },
          { label: 'EMI Calculator', slug: 'emi-calculator' },
          { label: 'QR Generator', slug: 'qr-code-generator' },
        ].map((t) => (
          <Link key={t.slug} href={`/tools/${t.slug}`} className="rounded-full border border-slate-200 bg-white/80 px-3 py-1 text-xs font-medium text-slate-600 transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:text-brand">
            {t.label}
          </Link>
        ))}
      </motion.div>

      <motion.div variants={item} className="mt-8 flex flex-col items-center gap-3 sm:flex-row lg:justify-start">
        <Link href={isLoggedIn ? '/tools' : '/signup'} className="btn btn-primary btn-lg w-full sm:w-auto">
          {isLoggedIn ? 'Browse all tools' : 'Start free — it takes 20 seconds'} <Icon name="ArrowRight" size={18} />
        </Link>
        <Link href="#how-it-works" className="btn btn-secondary btn-lg w-full sm:w-auto">
          <Icon name="Play" size={16} /> How it works
        </Link>
      </motion.div>

      <motion.dl variants={item} className="mt-10 grid max-w-lg grid-cols-3 gap-4 lg:mx-0">
        {[
          { label: 'Real tools', value: toolCount, suffix: '+' },
          { label: 'Categories', value: categoryCount, suffix: '' },
          { label: 'Price, forever', value: 0, prefix: '$', suffix: '' },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-white/80 bg-white/70 px-3 py-3.5 text-center shadow-[0_10px_30px_-20px_rgba(37,99,235,0.55)] backdrop-blur lg:text-left">
            <dt className="order-2 mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{s.label}</dt>
            <dd className="text-2xl font-extrabold tracking-tight text-ink">
              <Counter to={s.value} prefix={s.prefix} suffix={s.suffix} />
            </dd>
          </div>
        ))}
      </motion.dl>
    </motion.div>
  );
}
