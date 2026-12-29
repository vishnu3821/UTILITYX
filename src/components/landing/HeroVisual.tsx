'use client';

import { Component, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Icon } from '@/components/ui/Icon';

const HeroScene = dynamic(() => import('./HeroScene'), { ssr: false, loading: () => <FallbackVisual /> });

class SceneErrorBoundary extends Component<{ children: React.ReactNode; fallback: React.ReactNode }, { failed: boolean }> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    // WebGL context errors end up here; the CSS fallback takes over.
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function FallbackVisual() {
  return (
    <div className="relative flex h-full w-full items-center justify-center" aria-hidden="true">
      <div className="absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-300/30 blur-3xl" />
      <div className="absolute left-[18%] top-[20%] h-36 w-36 rounded-full bg-sky-200/50 blur-2xl animate-blob" />
      <div className="absolute right-[12%] bottom-[16%] h-40 w-40 rounded-full bg-violet-200/50 blur-2xl animate-blob [animation-delay:-6s]" />
      <div className="relative h-44 w-44 rotate-[-6deg] rounded-[2rem] bg-gradient-to-br from-brand to-brand-dark shadow-[0_30px_60px_-20px_rgba(37,99,235,0.7)] animate-float">
        <div className="absolute inset-5 grid grid-cols-2 gap-2.5 rounded-2xl bg-white/95 p-3">
          <span className="rounded-lg bg-sky-400" />
          <span className="rounded-lg bg-brand" />
          <span className="rounded-lg bg-blue-300" />
          <span className="rounded-lg bg-blue-700" />
        </div>
      </div>
      <div className="absolute left-[8%] top-[16%] grid h-24 w-20 rotate-[-10deg] place-items-center rounded-2xl bg-white shadow-card animate-float-slow">
        <Icon name="FileText" size={34} className="text-rose-500" />
      </div>
      <div className="absolute right-[6%] top-[24%] grid h-24 w-28 rotate-[8deg] place-items-center rounded-2xl bg-white shadow-card animate-float [animation-delay:-2s]">
        <Icon name="Image" size={34} className="text-violet-500" />
      </div>
      <div className="absolute left-[14%] bottom-[16%] grid h-20 w-20 place-items-center rounded-full bg-white shadow-card animate-float [animation-delay:-3.5s]">
        <Icon name="Play" size={30} className="translate-x-0.5 text-sky-500" />
      </div>
      <div className="absolute right-[14%] bottom-[18%] grid h-20 w-24 place-items-center rounded-2xl bg-white shadow-card animate-float-slow [animation-delay:-1s]">
        <Icon name="Calculator" size={30} className="text-emerald-500" />
      </div>
    </div>
  );
}

export default function HeroVisual() {
  const [mode, setMode] = useState<'loading' | '3d' | 'fallback'>('loading');

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const detect = () => {
      if (mq.matches) return 'fallback';
      try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
        return gl ? '3d' : 'fallback';
      } catch {
        return 'fallback';
      }
    };
    setMode(detect());
    const onChange = () => setMode(detect());
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <div className="relative h-[360px] w-full sm:h-[430px] lg:h-[560px]">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-blue-200/60 via-sky-100/40 to-transparent blur-2xl" />
      </div>
      {mode === '3d' ? (
        <SceneErrorBoundary fallback={<FallbackVisual />}>
          <div className="h-full w-full cursor-grab active:cursor-grabbing" role="img" aria-label="Interactive 3D illustration of UTILITYX tool objects">
            <HeroScene />
          </div>
        </SceneErrorBoundary>
      ) : mode === 'loading' ? (
        <FallbackVisual />
      ) : (
        <FallbackVisual />
      )}
      <span className="pointer-events-none absolute bottom-1 right-2 rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-semibold text-slate-500 backdrop-blur">
        {mode === '3d' ? 'Move your mouse to tilt' : 'Lite visual mode'}
      </span>
    </div>
  );
}
