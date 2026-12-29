'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, Spinner } from './ui';
import { useToolRuntime } from './runtime';

/* ============================ Zones ============================ */

const ZONES: { city: string; zone: string }[] = [
  { city: 'UTC', zone: 'UTC' },
  { city: 'New York', zone: 'America/New_York' },
  { city: 'Los Angeles', zone: 'America/Los_Angeles' },
  { city: 'Chicago', zone: 'America/Chicago' },
  { city: 'Toronto', zone: 'America/Toronto' },
  { city: 'Mexico City', zone: 'America/Mexico_City' },
  { city: 'São Paulo', zone: 'America/Sao_Paulo' },
  { city: 'Buenos Aires', zone: 'America/Argentina/Buenos_Aires' },
  { city: 'London', zone: 'Europe/London' },
  { city: 'Paris', zone: 'Europe/Paris' },
  { city: 'Berlin', zone: 'Europe/Berlin' },
  { city: 'Madrid', zone: 'Europe/Madrid' },
  { city: 'Rome', zone: 'Europe/Rome' },
  { city: 'Amsterdam', zone: 'Europe/Amsterdam' },
  { city: 'Stockholm', zone: 'Europe/Stockholm' },
  { city: 'Warsaw', zone: 'Europe/Warsaw' },
  { city: 'Istanbul', zone: 'Europe/Istanbul' },
  { city: 'Moscow', zone: 'Europe/Moscow' },
  { city: 'Cairo', zone: 'Africa/Cairo' },
  { city: 'Lagos', zone: 'Africa/Lagos' },
  { city: 'Nairobi', zone: 'Africa/Nairobi' },
  { city: 'Johannesburg', zone: 'Africa/Johannesburg' },
  { city: 'Dubai', zone: 'Asia/Dubai' },
  { city: 'Karachi', zone: 'Asia/Karachi' },
  { city: 'Mumbai', zone: 'Asia/Kolkata' },
  { city: 'Delhi', zone: 'Asia/Kolkata' },
  { city: 'Dhaka', zone: 'Asia/Dhaka' },
  { city: 'Bangkok', zone: 'Asia/Bangkok' },
  { city: 'Singapore', zone: 'Asia/Singapore' },
  { city: 'Hong Kong', zone: 'Asia/Hong_Kong' },
  { city: 'Shanghai', zone: 'Asia/Shanghai' },
  { city: 'Tokyo', zone: 'Asia/Tokyo' },
  { city: 'Seoul', zone: 'Asia/Seoul' },
  { city: 'Sydney', zone: 'Australia/Sydney' },
  { city: 'Auckland', zone: 'Pacific/Auckland' },
  { city: 'Honolulu', zone: 'Pacific/Honolulu' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const localZone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC';

function zoneOffsetMs(ts: number, zone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const parts = dtf.formatToParts(new Date(ts));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return asUtc - Math.floor(ts / 1000) * 1000;
}

function offsetLabel(ms: number): string {
  const sign = ms < 0 ? '−' : '+';
  const mins = Math.round(Math.abs(ms) / 60000);
  return `UTC${sign}${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
}

function zonedParts(ts: number, zone: string) {
  const dtf = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const parts = dtf.formatToParts(new Date(ts));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') % 24, minute: get('minute'), second: get('second') };
}

function zonedWallToUtc(dateStr: string, timeStr: string, zone: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const target = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0);
  let ts = target;
  for (let i = 0; i < 4; i++) {
    const next = target - zoneOffsetMs(ts, zone);
    if (next === ts) break;
    ts = next;
  }
  return ts;
}

/* ============================ World Clock ============================ */

export function WorldClock() {
  const [now, setNow] = useState(() => Date.now());
  const [zone, setZone] = useState(localZone);
  const [extra, setExtra] = useState<string[]>(() => {
    const defaults = ['Europe/London', 'America/New_York', 'Asia/Tokyo', 'Asia/Dubai'];
    return defaults.filter((z) => z !== localZone);
  });

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const local = zonedParts(now, zone);
  const localOffset = zoneOffsetMs(now, zone);
  const sec = local.second;
  const min = local.minute;
  const hr = local.hour % 12;
  const timeFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  const dateFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const available = ZONES.filter((z) => !extra.includes(z.zone));

  return (
    <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
      <div className="card bg-gradient-to-br from-brand to-brand-dark p-6 text-white">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-200">Selected clock</p>
        <p className="mt-1 text-sm font-semibold text-blue-100">{ZONES.find((z) => z.zone === zone)?.city || zone}{zone === localZone ? ' · your time zone' : ''}</p>
        <div className="mx-auto my-4 grid h-40 w-40 place-items-center rounded-full bg-white/10">
          <svg viewBox="0 0 100 100" className="h-36 w-36" role="img" aria-label="Analog clock">
            <circle cx="50" cy="50" r="47" fill="white" />
            {Array.from({ length: 12 }).map((_, i) => (
              <line key={i} x1="50" y1="7" x2="50" y2={i % 3 === 0 ? 13 : 10.5} stroke="#93c5fd" strokeWidth={i % 3 === 0 ? 2.2 : 1.2} strokeLinecap="round" transform={`rotate(${i * 30} 50 50)`} />
            ))}
            <line x1="50" y1="50" x2="50" y2="27" stroke="#172554" strokeWidth="3.6" strokeLinecap="round" transform={`rotate(${(hr + min / 60) * 30} 50 50)`} />
            <line x1="50" y1="50" x2="50" y2="17" stroke="#172554" strokeWidth="2.4" strokeLinecap="round" transform={`rotate(${(min + sec / 60) * 6} 50 50)`} />
            <line x1="50" y1="56" x2="50" y2="15" stroke="#2563eb" strokeWidth="1.3" strokeLinecap="round" transform={`rotate(${sec * 6} 50 50)`} />
            <circle cx="50" cy="50" r="2.6" fill="#2563eb" />
          </svg>
        </div>
        <p className="text-center font-mono text-3xl font-extrabold tracking-tight" suppressHydrationWarning>
          {pad(local.hour)}:{pad(local.minute)}:<span className="text-blue-200">{pad(local.second)}</span>
        </p>
        <p className="mt-1 text-center text-xs text-blue-100" suppressHydrationWarning>{dateFmt.format(new Date(now))} · {offsetLabel(localOffset)}</p>
        <div className="mt-4">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-blue-200" htmlFor="wc-zone">Change clock</label>
          <select id="wc-zone" className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white [&>option]:text-slate-900" value={zone} onChange={(e) => setZone(e.target.value)}>
            {[{ city: 'My time zone', zone: localZone }, ...ZONES.filter((z) => z.zone !== localZone)].map((z) => <option key={z.zone} value={z.zone}>{z.city} ({z.zone})</option>)}
          </select>
        </div>
      </div>

      <div>
        <div className="grid gap-3 sm:grid-cols-2">
          {extra.map((z) => {
            const p = zonedParts(now, z);
            const date = new Date(now).toLocaleDateString('en-US', { timeZone: z, weekday: 'short', day: 'numeric', month: 'short' });
            const off = zoneOffsetMs(now, z);
            return (
              <div key={z} className="card flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{ZONES.find((x) => x.zone === z)?.city || z}</p>
                  <p className="text-[11px] text-muted" suppressHydrationWarning>{date} · {offsetLabel(off)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <p className="font-mono text-xl font-bold tabular-nums text-ink" suppressHydrationWarning>{pad(p.hour)}:{pad(p.minute)}</p>
                  <button type="button" onClick={() => setExtra((prev) => prev.filter((x) => x !== z))} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label={`Remove ${z}`}><Icon name="X" size={14} /></button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            className="input max-w-xs"
            value=""
            aria-label="Add a city"
            onChange={(e) => {
              if (e.target.value) setExtra((prev) => (prev.includes(e.target.value) ? prev : [...prev, e.target.value]));
            }}
          >
            <option value="">+ Add a city…</option>
            {available.map((z) => <option key={z.zone} value={z.zone}>{z.city}</option>)}
          </select>
          <span className="text-xs text-muted">Clocks tick live in your browser using the built-in IANA time zone database.</span>
        </div>
      </div>
    </div>
  );
}

/* ============================ Countdown ============================ */

const COUNTDOWN_KEY = 'utilityx:countdown-target';

export function CountdownTimer() {
  const [target, setTarget] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [input, setInput] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const { record } = useToolRuntime();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(COUNTDOWN_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { target: number; label: string };
        if (parsed.target > Date.now()) {
          setTarget(parsed.target);
          setLabel(parsed.label || '');
        }
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (target === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [target]);

  useEffect(() => {
    if (target !== null && now >= target) {
      record(`Countdown finished${label ? `: ${label}` : ''}`, 'success');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target !== null && now >= target]);

  const start = (ts: number, name: string) => {
    setTarget(ts);
    setLabel(name);
    setNow(Date.now());
    try {
      localStorage.setItem(COUNTDOWN_KEY, JSON.stringify({ target: ts, label: name }));
    } catch { /* ignore */ }
  };

  const remaining = target !== null ? Math.max(0, target - now) : 0;
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const mins = Math.floor((remaining % 3600000) / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  const done = target !== null && remaining === 0;

  const units = [
    { label: 'Days', value: days },
    { label: 'Hours', value: hours },
    { label: 'Minutes', value: mins },
    { label: 'Seconds', value: secs },
  ];

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="cd-date">Target date & time</label>
          <input id="cd-date" type="datetime-local" className="input" value={input} onChange={(e) => setInput(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="cd-label">Event name (optional)</label>
          <input id="cd-label" type="text" className="input" placeholder="New Year, launch day…" value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            if (!input) return;
            const ts = new Date(input).getTime();
            if (!Number.isFinite(ts)) return;
            start(ts, label);
            record(`Countdown started${label ? `: ${label}` : ''}`, 'success');
          }}
        >
          <Icon name="Hourglass" size={16} /> Start countdown
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          { label: '+1 hour', ms: 3600000 },
          { label: '+1 day', ms: 86400000 },
          { label: '+1 week', ms: 7 * 86400000 },
          { label: 'Next New Year', ms: new Date(new Date().getFullYear() + 1, 0, 1).getTime() - Date.now() },
        ].map((p) => (
          <button key={p.label} type="button" className="chip hover:border-brand hover:text-brand" onClick={() => start(Date.now() + p.ms, p.label === 'Next New Year' ? 'New Year' : label)}>
            {p.label}
          </button>
        ))}
        {target !== null && (
          <button type="button" className="chip border-rose-200 text-rose-600 hover:bg-rose-50" onClick={() => { setTarget(null); setLabel(''); setInput(''); try { localStorage.removeItem(COUNTDOWN_KEY); } catch { /* ignore */ } }}>
            <Icon name="X" size={12} /> Clear
          </button>
        )}
      </div>

      {target === null ? (
        <div className="mt-5"><Alert type="info">Pick a date and time (or use a quick preset) to start a live countdown. It keeps running if you reload this page.</Alert></div>
      ) : (
        <div className="mt-6">
          {label && <p className="mb-3 text-center text-sm font-bold uppercase tracking-widest text-brand">{label}</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {units.map((u) => (
              <div key={u.label} className="rounded-2xl border border-blue-100 bg-gradient-to-b from-brand-50/70 to-white px-3 py-5 text-center">
                <p className="font-mono text-4xl font-extrabold tabular-nums tracking-tight text-ink" suppressHydrationWarning>{u.label === 'Days' ? u.value : pad(u.value)}</p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-widest text-slate-500">{u.label}</p>
              </div>
            ))}
          </div>
          {done ? (
            <div className="mt-5"><Alert type="success">Time is up! {label ? `“${label}” has arrived.` : 'The countdown has finished.'}</Alert></div>
          ) : (
            <p className="mt-4 text-center text-xs text-muted" suppressHydrationWarning>Ends on {new Date(target).toLocaleString()}</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================ Stopwatch ============================ */

interface Lap { n: number; total: number; split: number }

export function Stopwatch() {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [laps, setLaps] = useState<Lap[]>([]);
  const startRef = useRef(0);
  const accRef = useRef(0);
  const rafRef = useRef(0);
  const { record } = useToolRuntime();

  useEffect(() => {
    if (!running) return;
    startRef.current = performance.now();
    const tick = () => {
      setElapsed(accRef.current + (performance.now() - startRef.current));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [running]);

  const toggle = () => {
    if (running) {
      accRef.current += performance.now() - startRef.current;
      setElapsed(accRef.current);
      setRunning(false);
    } else {
      setRunning(true);
    }
  };
  const lap = () => {
    const total = accRef.current + (running ? performance.now() - startRef.current : 0);
    setLaps((prev) => [...prev, { n: prev.length + 1, total, split: total - (prev[prev.length - 1]?.total || 0) }].slice(0, 200));
  };
  const reset = () => {
    setRunning(false);
    accRef.current = 0;
    setElapsed(0);
    setLaps([]);
  };

  const fmt = (ms: number) => {
    const cs = Math.floor((ms % 1000) / 10);
    const s = Math.floor(ms / 1000) % 60;
    const m = Math.floor(ms / 60000) % 60;
    const h = Math.floor(ms / 3600000);
    return `${h > 0 ? `${pad(h)}:` : ''}${pad(m)}:${pad(s)}.${pad(cs)}`;
  };

  const best = laps.length > 1 ? Math.min(...laps.map((l) => l.split)) : null;
  const worst = laps.length > 1 ? Math.max(...laps.map((l) => l.split)) : null;

  return (
    <div className="card p-5 sm:p-6">
      <div className="text-center">
        <p className="font-mono text-5xl font-extrabold tabular-nums tracking-tight text-ink sm:text-6xl" role="timer" aria-live="off">{fmt(elapsed)}</p>
        <p className="mt-2 text-xs font-semibold uppercase tracking-widest text-muted">{running ? 'Running' : elapsed > 0 ? 'Paused' : 'Ready'}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button type="button" className={`btn ${running ? 'btn-secondary' : 'btn-primary'}`} onClick={toggle}>
            <Icon name={running ? 'Pause' : 'Play'} size={16} /> {running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={lap} disabled={!running && elapsed === 0}>
            <Icon name="Flag" size={15} /> Lap
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => { if (elapsed > 0) record(`Stopwatch: ${fmt(elapsed)}${laps.length ? `, ${laps.length} laps` : ''}`, 'success'); reset(); }} disabled={elapsed === 0 && laps.length === 0}>
            <Icon name="RotateCcw" size={15} /> Reset
          </button>
        </div>
      </div>
      {laps.length > 0 && (
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-100">
          <div className="max-h-72 overflow-auto scrollbar-thin">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr><th className="px-4 py-2.5 font-semibold">Lap</th><th className="px-4 py-2.5 font-semibold">Split</th><th className="px-4 py-2.5 font-semibold">Total</th></tr>
              </thead>
              <tbody>
                {[...laps].reverse().map((l) => (
                  <tr key={l.n} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">
                    <td className="px-4 py-2 font-semibold text-ink">#{l.n}{best !== null && l.split === best && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Best</span>}{worst !== null && l.split === worst && l.n !== laps.length && <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">Slowest</span>}</td>
                    <td className="px-4 py-2 font-mono tabular-nums text-slate-700">{fmt(l.split)}</td>
                    <td className="px-4 py-2 font-mono tabular-nums text-slate-700">{fmt(l.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================ Alarm ============================ */

interface AlarmItem { id: string; time: string; label: string; days: number[]; enabled: boolean }
const ALARM_KEY = 'utilityx:alarms';
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function Alarm() {
  const [alarms, setAlarms] = useState<AlarmItem[]>([]);
  const [time, setTime] = useState('');
  const [label, setLabel] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [ringing, setRinging] = useState<AlarmItem | null>(null);
  const audioRef = useRef<{ ctx: AudioContext; timer: number } | null>(null);
  const { record } = useToolRuntime();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(ALARM_KEY) || '[]') as AlarmItem[];
      if (Array.isArray(saved)) setAlarms(saved.filter((a) => a && typeof a.time === 'string'));
    } catch { /* ignore */ }
  }, []);

  const persist = (next: AlarmItem[]) => {
    setAlarms(next);
    try {
      localStorage.setItem(ALARM_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
  };

  const stopSound = useCallback(() => {
    if (audioRef.current) {
      clearInterval(audioRef.current.timer);
      audioRef.current.ctx.close().catch(() => {});
      audioRef.current = null;
    }
  }, []);

  const startSound = useCallback(() => {
    stopSound();
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor();
      audioRef.current = { ctx, timer: window.setInterval(() => {}, 1000) };
      clearInterval(audioRef.current.timer);
      const beep = () => {
        [880, 1100, 880, 1100].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.22);
          gain.gain.exponentialRampToValueAtTime(0.28, ctx.currentTime + i * 0.22 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.22 + 0.2);
          osc.connect(gain).connect(ctx.destination);
          osc.start(ctx.currentTime + i * 0.22);
          osc.stop(ctx.currentTime + i * 0.22 + 0.21);
        });
      };
      beep();
      audioRef.current.timer = window.setInterval(beep, 1600);
    } catch { /* audio not available */ }
  }, [stopSound]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Check alarms once per second.
  const firedRef = useRef('');
  useEffect(() => {
    if (ringing) return;
    const stamp = `${now.getHours()}:${now.getMinutes()}|${now.toDateString()}`;
    for (const a of alarms) {
      if (!a.enabled) continue;
      const [h, m] = a.time.split(':').map(Number);
      if (now.getHours() !== h || now.getMinutes() !== m) continue;
      if (a.days.length > 0 && !a.days.includes(now.getDay())) continue;
      const key = `${a.id}|${stamp}`;
      if (firedRef.current === key) continue;
      firedRef.current = key;
      setRinging(a);
      startSound();
      record(`Alarm rang: ${a.label || a.time}`, 'success');
      break;
    }
  }, [now, alarms, ringing, startSound, record]);

  useEffect(() => () => stopSound(), [stopSound]);

  const dismiss = () => {
    stopSound();
    setRinging(null);
  };

  const nextOccurrence = (a: AlarmItem): Date | null => {
    if (!a.enabled) return null;
    const [h, m] = a.time.split(':').map(Number);
    for (let i = 0; i < 8; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m, 0, 0);
      if (d.getTime() <= now.getTime()) continue;
      if (a.days.length > 0 && !a.days.includes(d.getDay())) continue;
      return d;
    }
    return null;
  };

  return (
    <div className="card p-5 sm:p-6">
      {ringing && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-brand bg-gradient-to-r from-brand to-brand-dark px-5 py-4 text-white shadow-lg" role="alert">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 animate-bounce place-items-center rounded-2xl bg-white/20"><Icon name="AlarmClock" size={22} /></span>
            <div>
              <p className="text-lg font-extrabold">Alarm ringing!</p>
              <p className="text-sm text-blue-100">{ringing.label || 'Alarm'} · {ringing.time}</p>
            </div>
          </div>
          <button type="button" className="btn bg-white text-brand hover:bg-blue-50" onClick={dismiss}><Icon name="Square" size={15} /> Stop alarm</button>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-[auto_1fr_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="al-time">Time</label>
          <input id="al-time" type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="al-label">Label (optional)</label>
          <input id="al-label" type="text" className="input" placeholder="Wake up, meeting…" value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!time}
          onClick={() => {
            const item: AlarmItem = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, time, label: label.trim(), days: [...days].sort(), enabled: true };
            persist([...alarms, item]);
            record(`Alarm set for ${time}${item.label ? ` (${item.label})` : ''}`, 'success');
            setTime('');
            setLabel('');
            setDays([]);
          }}
        >
          <Icon name="AlarmClock" size={16} /> Set alarm
        </button>
      </div>
      <div className="mt-4">
        <p className="label">Repeat</p>
        <div className="flex flex-wrap gap-2">
          {DAY_NAMES.map((d, i) => (
            <button key={d} type="button" onClick={() => setDays((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]))} className={`h-9 w-12 rounded-xl border text-xs font-bold transition-colors ${days.includes(i) ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-200'}`} aria-pressed={days.includes(i)}>
              {d}
            </button>
          ))}
          <span className="self-center text-xs text-muted">Nothing selected = rings once at the next matching time.</span>
        </div>
      </div>

      <div className="mt-5">
        {alarms.length === 0 ? (
          <Alert type="info">No alarms yet. Alarms ring while this page stays open in a tab (with sound on).</Alert>
        ) : (
          <ul className="space-y-2.5">
            {[...alarms].sort((a, b) => a.time.localeCompare(b.time)).map((a) => {
              const next = nextOccurrence(a);
              return (
                <li key={a.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${a.enabled ? 'border-blue-100 bg-brand-50/40' : 'border-slate-200 bg-slate-50/60 opacity-70'}`}>
                  <div className="flex items-center gap-3">
                    <button type="button" role="switch" aria-checked={a.enabled} aria-label={`Toggle alarm ${a.time}`} onClick={() => persist(alarms.map((x) => (x.id === a.id ? { ...x, enabled: !x.enabled } : x)))} className={`relative h-6 w-11 rounded-full transition-colors ${a.enabled ? 'bg-brand' : 'bg-slate-300'}`}>
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${a.enabled ? 'left-[22px]' : 'left-0.5'}`} />
                    </button>
                    <div>
                      <p className="font-mono text-xl font-bold text-ink">{a.time}</p>
                      <p className="text-xs text-muted">{a.label || 'Alarm'}{a.days.length > 0 ? ` · ${a.days.map((d) => DAY_NAMES[d]).join(', ')}` : ' · once'}{next ? ` · next: ${next.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</p>
                    </div>
                  </div>
                  <button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-500" aria-label={`Delete alarm ${a.time}`} onClick={() => { if (ringing?.id === a.id) dismiss(); persist(alarms.filter((x) => x.id !== a.id)); }}>
                    <Icon name="Trash2" size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ============================ Calendar ============================ */

export function MonthlyCalendar() {
  const today = useMemo(() => new Date(), []);
  const [view, setView] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selected, setSelected] = useState<Date>(today);
  const monthLabel = new Date(view.year, view.month, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const first = new Date(view.year, view.month, 1);
  const startDay = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(view.year, view.month, d));
  while (cells.length % 7 !== 0) cells.push(null);

  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const dayOfYear = Math.floor((selected.getTime() - new Date(selected.getFullYear(), 0, 0).getTime()) / 86400000);
  const daysInYear = (selected.getFullYear() % 4 === 0 && selected.getFullYear() % 100 !== 0) || selected.getFullYear() % 400 === 0 ? 366 : 365;
  const isoWeek = (() => {
    const d = new Date(Date.UTC(selected.getFullYear(), selected.getMonth(), selected.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  })();

  const move = (delta: number) => setView((v) => {
    const d = new Date(v.year, v.month + delta, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <button type="button" className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:border-blue-200 hover:text-brand" onClick={() => move(-1)} aria-label="Previous month"><Icon name="ChevronLeft" size={17} /></button>
          <div className="text-center">
            <h3 className="text-lg font-extrabold text-ink">{monthLabel}</h3>
            <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => { setView({ year: today.getFullYear(), month: today.getMonth() }); setSelected(today); }}>Today</button>
          </div>
          <button type="button" className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:border-blue-200 hover:text-brand" onClick={() => move(1)} aria-label="Next month"><Icon name="ChevronRight" size={17} /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
            <span key={d} className={`py-1.5 text-[11px] font-bold uppercase tracking-wider ${i >= 5 ? 'text-brand/70' : 'text-slate-400'}`}>{d}</span>
          ))}
          {cells.map((d, i) => {
            if (!d) return <span key={`e${i}`} className="aspect-square" />;
            const isToday = sameDay(d, today);
            const isSel = sameDay(d, selected);
            const weekend = d.getDay() === 0 || d.getDay() === 6;
            return (
              <button
                key={d.toISOString()}
                type="button"
                onClick={() => setSelected(d)}
                aria-pressed={isSel}
                aria-label={d.toDateString()}
                className={`aspect-square rounded-xl text-sm font-semibold transition-all ${isSel ? 'bg-gradient-to-br from-brand to-brand-dark text-white shadow-md' : isToday ? 'bg-brand-50 text-brand ring-1 ring-brand/40' : weekend ? 'text-brand/80 hover:bg-blue-50' : 'text-slate-700 hover:bg-blue-50'}`}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </div>
      <div className="space-y-3">
        <div className="card bg-gradient-to-br from-brand to-brand-dark p-5 text-white">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-200">Selected date</p>
          <p className="mt-1 text-2xl font-extrabold">{selected.toLocaleDateString('en-US', { weekday: 'long' })}</p>
          <p className="text-sm text-blue-100">{selected.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        {[
          ['Day of the year', `${dayOfYear} of ${daysInYear}`],
          ['ISO week', `Week ${isoWeek}`],
          ['Days remaining in year', String(daysInYear - dayOfYear)],
          ['Days until this date', selected >= today ? `${Math.ceil((new Date(selected.getFullYear(), selected.getMonth(), selected.getDate()).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86400000)} days` : `${Math.ceil((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(selected.getFullYear(), selected.getMonth(), selected.getDate()).getTime()) / 86400000)} days ago`],
        ].map(([k, v]) => (
          <div key={k} className="card flex items-center justify-between gap-3 p-4">
            <span className="text-sm text-muted">{k}</span>
            <span className="text-sm font-bold text-ink">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================ Timezone Converter ============================ */

export function TimezoneConverter() {
  const now = useMemo(() => new Date(), []);
  const [date, setDate] = useState(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
  const [time, setTime] = useState(`${pad(now.getHours())}:${pad(now.getMinutes())}`);
  const [from, setFrom] = useState(localZone);
  const [to, setTo] = useState(localZone === 'Europe/London' ? 'America/New_York' : 'Europe/London');
  const zoneOptions = useMemo(() => {
    const list = [{ city: 'UTC', zone: 'UTC' }, { city: `My time zone`, zone: localZone }, ...ZONES.filter((z) => z.zone !== 'UTC' && z.zone !== localZone)];
    return list;
  }, []);

  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time);
  const instant = valid ? zonedWallToUtc(date, time, from) : null;
  const fromP = instant !== null ? zonedParts(instant, from) : null;
  const toP = instant !== null ? zonedParts(instant, to) : null;
  const diff = instant !== null ? zoneOffsetMs(instant, to) - zoneOffsetMs(instant, from) : 0;

  const fmtFull = (ts: number, zone: string) =>
    new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZoneName: 'short' }).format(new Date(ts));

  const toDate = (p: { year: number; month: number; day: number }) => new Date(Date.UTC(p.year, p.month - 1, p.day)).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="tz-date">Date</label>
          <input id="tz-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="tz-time">Time</label>
          <input id="tz-time" type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="tz-from">From time zone</label>
          <select id="tz-from" className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
            {zoneOptions.map((z) => <option key={`f-${z.zone}`} value={z.zone}>{z.city}{z.zone === localZone ? ' (yours)' : ''} — {z.zone}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tz-to">To time zone</label>
          <select id="tz-to" className="input" value={to} onChange={(e) => setTo(e.target.value)}>
            {zoneOptions.map((z) => <option key={`t-${z.zone}`} value={z.zone}>{z.city}{z.zone === localZone ? ' (yours)' : ''} — {z.zone}</option>)}
          </select>
        </div>
      </div>

      {instant === null ? (
        <div className="mt-5"><Alert type="error">Enter a valid date and time.</Alert></div>
      ) : (
        <>
          <div className="mt-5 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{ZONES.find((z) => z.zone === from)?.city || from}{from === localZone ? ' · your time zone' : ''}</p>
              <p className="mt-2 font-mono text-3xl font-extrabold tabular-nums tracking-tight text-ink">{fromP && `${pad(fromP.hour)}:${pad(fromP.minute)}`}</p>
              <p className="mt-1 text-sm text-slate-600">{fromP && toDate(fromP)}</p>
              <p className="mt-1 text-xs text-muted">{fromP && offsetLabel(zoneOffsetMs(instant, from))} · {instant !== null && fmtFull(instant, from).split(', ').slice(-2).join(', ')}</p>
            </div>
            <div className="grid place-items-center">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand"><Icon name="ArrowRightLeft" size={18} className="hidden md:block" /><Icon name="ArrowRightLeft" size={18} className="rotate-90 md:hidden" /></span>
            </div>
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-brand-50 to-white p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">{ZONES.find((z) => z.zone === to)?.city || to}{to === localZone ? ' · your time zone' : ''}</p>
              <p className="mt-2 font-mono text-3xl font-extrabold tabular-nums tracking-tight text-brand-dark">{toP && `${pad(toP.hour)}:${pad(toP.minute)}`}</p>
              <p className="mt-1 text-sm text-slate-700">{toP && toDate(toP)}</p>
              <p className="mt-1 text-xs text-muted">{toP && offsetLabel(zoneOffsetMs(instant, to))} · {instant !== null && fmtFull(instant, to).split(', ').slice(-2).join(', ')}</p>
            </div>
          </div>
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-600">
            <Icon name="Globe" size={15} className="text-brand" />
            {diff === 0 ? 'Both zones are on the same clock time.' : `${ZONES.find((z) => z.zone === to)?.city || to} is ${Math.abs(diff) / 3600000 >= 1 ? `${Math.abs(diff) / 3600000} hour${Math.abs(diff) === 3600000 ? '' : 's'}` : `${Math.abs(diff) / 60000} minutes`} ${diff > 0 ? 'ahead of' : 'behind'} ${ZONES.find((z) => z.zone === from)?.city || from}.`}
            <span className="text-xs text-muted">· Daylight saving is applied automatically.</span>
          </p>
        </>
      )}
    </div>
  );
}

export { Spinner };
