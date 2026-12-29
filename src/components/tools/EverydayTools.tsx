'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, Spinner } from './ui';
import { downloadBlob } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

/* ============================ Internet Speed Test ============================ */

type Phase = 'idle' | 'latency' | 'download' | 'upload' | 'done';
interface Results { pingMs: number; jitterMs: number; downMbps: number; upMbps: number; downMb: number; upMb: number }

function fmtMbps(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(2)} Gbps`;
  if (n >= 100) return `${n.toFixed(0)} Mbps`;
  return `${n.toFixed(1)} Mbps`;
}

export function SpeedTest() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [live, setLive] = useState(0);
  const [res, setRes] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [served, setServed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const { record } = useToolRuntime();
  const active = phase === 'latency' || phase === 'download' || phase === 'upload';

  const run = async () => {
    setError(null);
    setRes(null);
    setLive(0);
    setServed(0);
    const controller = new AbortController();
    abortRef.current = controller;
    const started = Date.now();
    try {
      // 1) Latency + jitter from 6 small requests.
      setPhase('latency');
      const pings: number[] = [];
      for (let i = 0; i < 6; i++) {
        const t0 = performance.now();
        const r = await fetch('/api/v1/health', { cache: 'no-store', signal: controller.signal });
        if (!r.ok) throw new Error(`The server answered with HTTP ${r.status}.`);
        await r.arrayBuffer();
        pings.push(performance.now() - t0);
      }
      const pingMs = Math.min(...pings);
      const avg = pings.reduce((s, p) => s + p, 0) / pings.length;
      const jitterMs = pings.slice(1).reduce((s, p, i) => s + Math.abs(p - pings[i]), 0) / (pings.length - 1);

      // 2) Download: 8 MB of random incompressible bytes, streamed so we can show live speed.
      setPhase('download');
      const DL_MB = 8;
      const tD0 = performance.now();
      const dres = await fetch(`/api/v1/speedtest/download?mb=${DL_MB}`, { cache: 'no-store', signal: controller.signal });
      if (!dres.ok || !dres.body) throw new Error(`Download test failed (HTTP ${dres.status}).`);
      const reader = dres.body.getReader();
      let received = 0;
      let lastTick = performance.now();
      let lastBytes = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        const now = performance.now();
        if (now - lastTick > 120) {
          setLive(((received - lastBytes) * 8) / ((now - lastTick) / 1000) / 1e6);
          lastBytes = received;
          lastTick = now;
        }
      }
      const dSec = (performance.now() - tD0) / 1000;
      const downMbps = (received * 8) / dSec / 1e6;

      // 3) Upload: 4 MB of random bytes.
      setPhase('upload');
      const UP_BYTES = 4 * 1024 * 1024;
      const chunk = new Uint8Array(256 * 1024);
      const blobParts: BlobPart[] = [];
      for (let i = 0; i < UP_BYTES / chunk.length; i++) {
        crypto.getRandomValues(chunk);
        blobParts.push(chunk.slice());
      }
      const body = new Blob(blobParts, { type: 'application/octet-stream' });
      const tU0 = performance.now();
      const ures = await fetch('/api/v1/speedtest/upload', { method: 'POST', body, signal: controller.signal, headers: { 'Content-Type': 'application/octet-stream' } });
      if (!ures.ok) throw new Error(`Upload test failed (HTTP ${ures.status}).`);
      const ujson = await ures.json();
      const uSec = (performance.now() - tU0) / 1000;
      const gotBytes: number = ujson?.data?.receivedBytes || UP_BYTES;
      const upMbps = (gotBytes * 8) / uSec / 1e6;
      setServed(gotBytes);

      const out: Results = { pingMs, jitterMs, downMbps, upMbps, downMb: received / (1024 * 1024), upMb: gotBytes / (1024 * 1024) };
      void avg;
      setRes(out);
      setPhase('done');
      setLive(0);
      record(`Speed test: ${fmtMbps(downMbps)} down, ${fmtMbps(upMbps)} up, ${Math.round(pingMs)} ms ping`, 'success', Date.now() - started);
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        setError('Test cancelled.');
      } else {
        setError((e as Error).message || 'The speed test could not finish. Check your connection and try again.');
        record('Speed test failed', 'failed', Date.now() - started);
      }
      setPhase('idle');
    } finally {
      abortRef.current = null;
    }
  };

  const phaseLabel = phase === 'latency' ? 'Measuring latency…' : phase === 'download' ? 'Testing download speed…' : phase === 'upload' ? 'Testing upload speed…' : phase === 'done' ? 'Test complete' : 'Ready to test';

  return (
    <div className="card overflow-hidden p-0">
      <div className="relative bg-gradient-to-br from-brand via-brand-dark to-[#1e3a8a] px-6 py-8 text-center text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.16),transparent_45%)]" />
        <p className="relative text-xs font-semibold uppercase tracking-widest text-blue-200">{phaseLabel}</p>
        <div className="relative mt-2 font-mono text-6xl font-extrabold tracking-tight sm:text-7xl" aria-live="polite">
          {phase === 'download' || phase === 'upload' ? live.toFixed(1) : phase === 'latency' ? '···' : phase === 'done' && res ? res.downMbps.toFixed(1) : '0.0'}
          <span className="ml-2 text-xl font-bold text-blue-200">Mbps</span>
        </div>
        <div className="relative mx-auto mt-4 h-2 max-w-md overflow-hidden rounded-full bg-white/20">
          <div className={`h-full rounded-full bg-gradient-to-r from-sky-300 to-white transition-all duration-200 ${active ? 'progress-indeterminate' : ''}`} style={{ width: active ? '100%' : phase === 'done' ? '100%' : '0%' }} />
        </div>
        <div className="relative mt-5 flex flex-wrap justify-center gap-2">
          {!active ? (
            <button type="button" className="btn !bg-white !text-brand-dark hover:!bg-blue-50" onClick={run}><Icon name="Gauge" size={17} /> {phase === 'done' ? 'Test again' : 'Start speed test'}</button>
          ) : (
            <button type="button" className="btn !border-white/40 !bg-white/10 !text-white hover:!bg-white/20" onClick={() => abortRef.current?.abort()}><Icon name="X" size={16} /> Cancel test</button>
          )}
        </div>
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-4 sm:p-6">
        {[
          { label: 'Ping', value: res ? `${Math.round(res.pingMs)} ms` : '—', icon: 'Zap', hint: res ? `Jitter ${res.jitterMs.toFixed(1)} ms` : 'Lowest of 6 requests' },
          { label: 'Download', value: res ? fmtMbps(res.downMbps) : phase === 'download' ? fmtMbps(live) : '—', icon: 'ArrowDown', hint: res ? `${res.downMb.toFixed(1)} MB received` : '8 MB test file' },
          { label: 'Upload', value: res ? fmtMbps(res.upMbps) : '—', icon: 'Upload', hint: res ? `${(served / 1048576).toFixed(1)} MB sent to server` : '4 MB random data' },
          { label: 'Server', value: 'UTILITYX', icon: 'Globe', hint: 'Speed measured to this server' },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500"><Icon name={s.icon} size={13} className="text-brand" /> {s.label}</p>
            <p className="mt-1 text-xl font-extrabold tracking-tight text-ink">{s.value}</p>
            <p className="mt-0.5 text-[11px] text-muted">{s.hint}</p>
          </div>
        ))}
      </div>
      {error && <div className="px-5 pb-5 sm:px-6 sm:pb-6"><Alert type="error">{error}</Alert></div>}
      <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 text-xs leading-relaxed text-slate-500 sm:px-6">
        <strong className="text-slate-700">How this works:</strong> speed is measured between your browser and the UTILITYX server using real random data (not cached). Your result is limited by your connection, Wi-Fi, and the distance to this server, so it can differ from tests that use a nearby server. Upload speed is measured from the whole request time. A gigabit connection can be limited by the browser and server.
      </div>
    </div>
  );
}

/* ============================ Packing Checklist ============================ */

const PACKING_TEMPLATES: Record<string, { label: string; items: string[] }> = {
  weekend: { label: 'Weekend trip (2–3 days)', items: ['Underwear & socks (3 days)', 'T-shirts / tops', 'One pair of trousers / jeans', 'Sleepwear', 'Toothbrush & toothpaste', 'Deodorant', 'Phone charger', 'Power bank', 'Reusable water bottle', 'Light jacket'] },
  beach: { label: 'Beach holiday', items: ['Swimsuit', 'Beach towel', 'Sunscreen SPF 50', 'Sunglasses & hat', 'Flip-flops', 'Quick-dry shorts / cover-up', 'Waterproof phone pouch', 'Snorkel or goggles', 'Beach bag', 'After-sun lotion', 'Reading book', 'Reusable bottle'] },
  business: { label: 'Business trip', items: ['Laptop & charger', 'Notebook & pens', 'Business cards', 'Formal shirts', 'Suit / blazer', 'Dress shoes', 'Belt & socks', 'Toiletry kit', 'Passport / ID', 'Travel adapter', 'Presentation clicker', 'Expense receipts folder'] },
  camping: { label: 'Camping / hiking', items: ['Tent & pegs', 'Sleeping bag', 'Sleeping mat', 'Headlamp & spare batteries', 'First-aid kit', 'Multi-tool', 'Water filter or purification tablets', 'Map & compass', 'Rain jacket', 'Hiking boots', 'Energy snacks', 'Fire starter & matches', 'Trash bags', 'Insect repellent'] },
  winter: { label: 'Winter trip', items: ['Thermal base layers', 'Insulated jacket', 'Gloves & beanie', 'Scarf', 'Wool socks', 'Waterproof boots', 'Lip balm & moisturizer', 'Hand warmers', 'Sunglasses (snow glare)', 'Swimsuit (for hot springs)', 'Thermos flask'] },
  international: { label: 'International travel', items: ['Passport (valid 6+ months)', 'Visa / entry documents', 'Travel insurance details', 'Flight & hotel confirmations', 'Local currency & cards', 'Universal travel adapter', 'eSIM or roaming plan', 'Medicines & prescriptions', 'Copies of documents (cloud + paper)', 'Neck pillow & eye mask', 'Padlock for luggage', 'Emergency contact list'] },
};

const PACK_KEY = 'utilityx:packing';

export function PackingChecklist() {
  const [template, setTemplate] = useState('weekend');
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [custom, setCustom] = useState<string[]>([]);
  const [newItem, setNewItem] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const { saveResult, record } = useToolRuntime();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PACK_KEY) || 'null');
      if (saved) {
        if (typeof saved.template === 'string' && PACKING_TEMPLATES[saved.template]) setTemplate(saved.template);
        if (saved.checked && typeof saved.checked === 'object') setChecked(saved.checked);
        if (Array.isArray(saved.custom)) setCustom(saved.custom.filter((x: unknown) => typeof x === 'string'));
      }
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) { try { localStorage.setItem(PACK_KEY, JSON.stringify({ template, checked, custom })); } catch { /* ignore */ } }
  }, [template, checked, custom, loaded]);

  const items = useMemo(() => [...PACKING_TEMPLATES[template].items.map((label) => ({ key: `t:${template}:${label}`, label, custom: false })), ...custom.map((label) => ({ key: `c:${label}`, label, custom: true }))], [template, custom]);
  const done = items.filter((it) => checked[it.key]).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  const addCustom = () => {
    const v = newItem.trim();
    if (!v) return;
    if (items.some((it) => it.label.toLowerCase() === v.toLowerCase())) {
      setMsg('That item is already on the list.');
      return;
    }
    setCustom((c) => [...c, v]);
    setNewItem('');
    setMsg(null);
  };

  const listText = `Packing list — ${PACKING_TEMPLATES[template].label}\n\n${items.map((it) => `[${checked[it.key] ? 'x' : ' '}] ${it.label}`).join('\n')}\n\n${done}/${items.length} packed`;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="label" htmlFor="pk-tpl">Trip template</label>
            <select id="pk-tpl" className="input" value={template} onChange={(e) => { setTemplate(e.target.value); setMsg(null); if (e.target.value !== template) record(`Packing list: ${PACKING_TEMPLATES[e.target.value].label}`, 'success'); }}>
              {Object.entries(PACKING_TEMPLATES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
            </select>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setChecked({})} disabled={done === 0}><Icon name="RotateCcw" size={14} /> Uncheck all</button>
        </div>

        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {items.map((it) => {
            const on = !!checked[it.key];
            return (
              <li key={it.key}>
                <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-sm transition-all ${on ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-white hover:border-blue-200'}`}>
                  <input type="checkbox" className="h-4 w-4 accent-brand" checked={on} onChange={(e) => setChecked((c) => ({ ...c, [it.key]: e.target.checked }))} />
                  <span className={`flex-1 ${on ? 'text-slate-400 line-through' : 'font-medium text-slate-700'}`}>{it.label}</span>
                  {it.custom && (
                    <button type="button" className="grid h-6 w-6 place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label={`Remove ${it.label}`} onClick={(e) => { e.preventDefault(); setCustom((c) => c.filter((x) => x !== it.label)); setChecked((c) => { const n = { ...c }; delete n[it.key]; return n; }); }}><Icon name="X" size={13} /></button>
                  )}
                </label>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex flex-wrap gap-2">
          <input className="input max-w-xs" placeholder="Add your own item…" value={newItem} onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} aria-label="Custom item" />
          <button type="button" className="btn btn-primary" onClick={addCustom}><Icon name="Plus" size={15} /> Add item</button>
        </div>
        {msg && <div className="mt-3"><Alert type="warning">{msg}</Alert></div>}
      </div>

      <div className="space-y-4">
        <div className="card bg-gradient-to-br from-brand to-brand-dark p-5 text-white">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-200">Packing progress</p>
          <p className="mt-1 text-4xl font-extrabold">{pct}%</p>
          <p className="text-sm text-blue-100">{done} of {items.length} items packed</p>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${pct}%` }} /></div>
          {pct === 100 && items.length > 0 && <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold"><Icon name="CircleCheck" size={15} /> Everything is packed. Have a great trip!</p>}
        </div>
        <div className="card space-y-2 p-5">
          <button type="button" className="btn btn-primary w-full" onClick={() => { window.print(); }}><Icon name="FileDown" size={15} /> Print checklist</button>
          <button type="button" className="btn btn-secondary w-full" onClick={() => downloadBlob('packing-list.txt', new Blob([listText], { type: 'text/plain' }))}><Icon name="Download" size={15} /> Download list (.txt)</button>
          <button type="button" className="btn btn-secondary w-full" onClick={async () => { const ok = await saveResult(`Packing list — ${PACKING_TEMPLATES[template].label}`, listText); setMsg(ok ? 'Checklist saved to your account.' : 'Could not save. Try again.'); }}><Icon name="Star" size={15} /> Save to account</button>
          <p className="pt-1 text-xs text-muted">Your checks and custom items are saved in this browser.</p>
        </div>
      </div>
    </div>
  );
}

/* ============================ To-Do List ============================ */

interface Task { id: string; text: string; done: boolean; priority: 'high' | 'medium' | 'low'; due: string }
const TODO_KEY = 'utilityx:todos';
const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };
const PRIORITY_STYLE: Record<string, string> = { high: 'bg-rose-100 text-rose-700', medium: 'bg-amber-100 text-amber-700', low: 'bg-sky-100 text-sky-700' };

export function TodoList() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [due, setDue] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const [sort, setSort] = useState<'priority' | 'due' | 'added'>('priority');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { record } = useToolRuntime();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TODO_KEY) || '[]');
      if (Array.isArray(saved)) setTasks(saved.filter((t) => t && typeof t.text === 'string'));
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) { try { localStorage.setItem(TODO_KEY, JSON.stringify(tasks)); } catch { /* ignore */ } }
  }, [tasks, loaded]);

  const add = () => {
    const v = text.trim();
    if (!v) {
      setError('Type a task first.');
      return;
    }
    setTasks((prev) => [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: v, done: false, priority, due }, ...prev]);
    setText('');
    setDue('');
    setError(null);
    inputRef.current?.focus();
  };

  const toggle = (id: string) => setTasks((prev) => prev.map((t) => {
    if (t.id !== id) return t;
    const next = { ...t, done: !t.done };
    if (next.done) record(`Completed task: ${t.text.slice(0, 60)}`, 'success');
    return next;
  }));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const visible = useMemo(() => {
    const list = tasks.filter((t) => (filter === 'all' ? true : filter === 'done' ? t.done : !t.done));
    return [...list].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (sort === 'priority') return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (sort === 'due') {
        if (!a.due && !b.due) return 0;
        if (!a.due) return 1;
        if (!b.due) return -1;
        return a.due.localeCompare(b.due);
      }
      return 0;
    });
  }, [tasks, filter, sort]);

  const doneCount = tasks.filter((t) => t.done).length;
  const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
  const overdue = (t: Task) => !t.done && t.due && new Date(`${t.due}T00:00:00`).getTime() < today.getTime();

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-3 sm:grid-cols-[1fr_130px_160px_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="td-text">New task</label>
          <input id="td-text" ref={inputRef} className="input" placeholder="What needs to be done?" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
        </div>
        <div>
          <label className="label" htmlFor="td-prio">Priority</label>
          <select id="td-prio" className="input" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="td-due">Due date (optional)</label>
          <input id="td-due" type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
        <button type="button" className="btn btn-primary" onClick={add}><Icon name="Plus" size={15} /> Add task</button>
      </div>
      {error && <div className="mt-3"><Alert type="error">{error}</Alert></div>}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
          {(['all', 'active', 'done'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${filter === f ? 'bg-white text-brand shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              {f === 'all' ? `All (${tasks.length})` : f === 'active' ? `Active (${tasks.length - doneCount})` : `Done (${doneCount})`}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-muted" htmlFor="td-sort">Sort by</label>
          <select id="td-sort" className="input !w-auto !py-1.5 text-xs" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="priority">Priority</option>
            <option value="due">Due date</option>
            <option value="added">Date added</option>
          </select>
        </div>
      </div>

      {tasks.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-slate-500"><span>{doneCount} of {tasks.length} completed</span><span className="font-semibold text-brand">{pct}%</span></div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-brand to-sky-400 transition-all duration-500" style={{ width: `${pct}%` }} /></div>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="mt-5"><Alert type="info">{tasks.length === 0 ? 'No tasks yet. Add your first task above — everything is saved in this browser.' : filter === 'active' ? 'Nothing left to do. Great job!' : filter === 'done' ? 'No completed tasks yet.' : 'No tasks match.'}</Alert></div>
      ) : (
        <ul className="mt-4 space-y-2">
          {visible.map((t) => (
            <li key={t.id} className={`flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 transition-all ${t.done ? 'border-slate-200 bg-slate-50/70' : overdue(t) ? 'border-rose-200 bg-rose-50/50' : 'border-blue-100 bg-white hover:border-blue-200'}`}>
              <input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} className="h-5 w-5 shrink-0 accent-brand" aria-label={`Mark "${t.text}" as ${t.done ? 'not done' : 'done'}`} />
              <span className={`min-w-0 flex-1 text-sm [overflow-wrap:anywhere] ${t.done ? 'text-slate-400 line-through' : 'font-medium text-ink'}`}>{t.text}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${PRIORITY_STYLE[t.priority]}`}>{t.priority}</span>
              {t.due && <span className={`flex items-center gap-1 text-[11px] font-semibold ${overdue(t) ? 'text-rose-600' : 'text-slate-500'}`}><Icon name="CalendarDays" size={12} /> {new Date(`${t.due}T00:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}{overdue(t) ? ' · overdue' : ''}</span>}
              <button type="button" className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label={`Delete "${t.text}"`} onClick={() => setTasks((prev) => prev.filter((x) => x.id !== t.id))}><Icon name="Trash2" size={14} /></button>
            </li>
          ))}
        </ul>
      )}

      {tasks.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-secondary btn-sm" disabled={doneCount === 0} onClick={() => setTasks((prev) => prev.filter((t) => !t.done))}><Icon name="Check" size={14} /> Clear completed</button>
          <button type="button" className="btn btn-secondary btn-sm !text-rose-600" onClick={() => { if (confirm('Delete all tasks?')) setTasks([]); }}><Icon name="Trash2" size={14} /> Delete all</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadBlob('todo-list.txt', new Blob([tasks.map((t) => `[${t.done ? 'x' : ' '}] (${t.priority}) ${t.text}${t.due ? ` — due ${t.due}` : ''}`).join('\n')], { type: 'text/plain' }))}><Icon name="Download" size={14} /> Export .txt</button>
        </div>
      )}
    </div>
  );
}
