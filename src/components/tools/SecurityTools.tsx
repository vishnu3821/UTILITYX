'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ToolDef } from '@/lib/tools/types';
import { Alert, CopyButton, DropZone, ResultView, Spinner, useDebounced } from './ui';
import { downloadBlob, formatBytes } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

/* ============================ shared helpers ============================ */

function randomInt(max: number): number {
  if (max <= 0) return 0;
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function digest(algo: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512', data: BufferSource): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Secure hashing needs HTTPS (or localhost) so the Web Crypto API is available.');
  const buf = await crypto.subtle.digest(algo, data);
  return toHex(new Uint8Array(buf));
}

function crc32(bytes: Uint8Array): string {
  let table = crcTable;
  if (!table) {
    table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[i] = c >>> 0;
    }
    crcTable = table;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}
let crcTable: Uint32Array | null = null;

/* ============================ Password Generator ============================ */

const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/',
};
const AMBIGUOUS = /[Il1O0o]/g;

export function PasswordGenerator() {
  const [length, setLength] = useState(16);
  const [opts, setOpts] = useState({ lower: true, upper: true, numbers: true, symbols: true, noAmbiguous: false });
  const [count, setCount] = useState(4);
  const [passwords, setPasswords] = useState<string[]>([]);
  const { record } = useToolRuntime();

  const generate = useCallback(
    (len = length, o = opts, n = count) => {
      const active = (['lower', 'upper', 'numbers', 'symbols'] as const).filter((k) => o[k]).map((k) => (o.noAmbiguous ? SETS[k].replace(AMBIGUOUS, '') : SETS[k]));
      if (!active.length) {
        setPasswords([]);
        return;
      }
      const pool = active.join('');
      const out: string[] = [];
      for (let i = 0; i < n; i++) {
        const chars: string[] = [];
        active.forEach((set) => chars.push(set[randomInt(set.length)]));
        while (chars.length < len) chars.push(pool[randomInt(pool.length)]);
        out.push(shuffle(chars).slice(0, len).join(''));
      }
      setPasswords(out);
      record(`${n} password${n > 1 ? 's' : ''} of ${len} characters`, 'success');
    },
    [length, opts, count, record]
  );

  useEffect(() => {
    generate(16, { lower: true, upper: true, numbers: true, symbols: true, noAmbiguous: false }, 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const poolSize = (['lower', 'upper', 'numbers', 'symbols'] as const).filter((k) => opts[k]).reduce((s, k) => s + (opts.noAmbiguous ? SETS[k].replace(AMBIGUOUS, '').length : SETS[k].length), 0);
  const entropy = poolSize > 0 ? Math.round(length * Math.log2(poolSize)) : 0;

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="pg-len">Password length <span className="ml-2 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{length}</span></label>
            <input id="pg-len" type="range" min={6} max={64} value={length} onChange={(e) => setLength(Number(e.target.value))} className="w-full" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['lower', 'Lowercase a–z'],
                ['upper', 'Uppercase A–Z'],
                ['numbers', 'Numbers 0–9'],
                ['symbols', 'Symbols !@#$'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-700 hover:border-blue-200">
                <input type="checkbox" checked={opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} /> {label}
              </label>
            ))}
            <label className="col-span-2 flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-700 hover:border-blue-200">
              <input type="checkbox" checked={opts.noAmbiguous} onChange={(e) => setOpts({ ...opts, noAmbiguous: e.target.checked })} /> Exclude ambiguous characters (I l 1 O 0 o)
            </label>
          </div>
          <div>
            <label className="label" htmlFor="pg-count">How many passwords</label>
            <select id="pg-count" className="input" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" onClick={() => generate()}><Icon name="RefreshCw" size={15} /> Generate</button>
            <span className={`chip ${entropy >= 80 ? 'badge-success' : entropy >= 55 ? '' : 'badge-danger'}`}>{entropy} bits of entropy</span>
          </div>
          {poolSize === 0 && <Alert type="error">Select at least one character set.</Alert>}
        </div>
        <div>
          {passwords.length > 0 ? (
            <ul className="space-y-2.5">
              {passwords.map((p, i) => (
                <li key={i} className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-gradient-to-r from-brand-50/60 to-white px-4 py-3">
                  <code className="min-w-0 flex-1 break-all font-mono text-[15px] font-bold tracking-wide text-ink">{p}</code>
                  <CopyButton text={p} label="" className="btn btn-secondary btn-sm !px-2.5" />
                </li>
              ))}
            </ul>
          ) : (
            <Alert type="warning">Choose at least one character set and press Generate.</Alert>
          )}
          <div className="mt-4">
            <p className="text-xs leading-relaxed text-muted">Generated locally with <code className="rounded bg-slate-100 px-1">crypto.getRandomValues</code> and unbiased rejection sampling. Passwords are never sent to the server.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================ Password Strength Checker ============================ */

const COMMON_PASSWORDS = new Set(['password', '123456', '123456789', 'qwerty', '111111', '12345678', 'abc123', 'password1', 'letmein', 'welcome', 'admin', 'iloveyou', 'monkey', 'dragon', 'football', 'master', 'sunshine', 'princess', 'qwerty123', 'password123', '1234567', '12345', '1234', '000000', '1q2w3e4r', 'zaq12wsx']);

export function PasswordChecker() {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);

  const analysis = useMemo(() => {
    const pools = [
      { re: /[a-z]/, size: 26 },
      { re: /[A-Z]/, size: 26 },
      { re: /[0-9]/, size: 10 },
      { re: /[^A-Za-z0-9]/, size: 33 },
    ];
    const pool = pools.filter((p) => p.re.test(pw)).reduce((s, p) => s + p.size, 0);
    const unique = new Set(pw).size;
    let entropy = pool > 0 ? pw.length * Math.log2(pool) : 0;
    if (pw.length > 0 && unique < pw.length) entropy *= (unique + 1) / (pw.length + 1); // repeated characters add less
    const common = COMMON_PASSWORDS.has(pw.toLowerCase());
    const sequential = /(012|123|234|345|456|567|678|789|abc|bcd|cde|qwe|wer|ert|asd|sdf)/i.test(pw) && pw.length < 20;
    if (common) entropy = Math.min(entropy, 12);
    if (sequential) entropy *= 0.8;
    // Offline attack: 10 billion guesses per second (fast GPU). Average guesses = 2^(entropy-1).
    const seconds = Math.pow(2, Math.max(0, entropy - 1)) / 1e10;
    const time = (s: number): string => {
      if (s < 1) return 'less than a second';
      if (s < 60) return `${Math.round(s)} seconds`;
      if (s < 3600) return `${Math.round(s / 60)} minutes`;
      if (s < 86400) return `${Math.round(s / 3600)} hours`;
      if (s < 31536000) return `${Math.round(s / 86400)} days`;
      const years = s / 31536000;
      if (years < 1e6) return `${Math.round(years).toLocaleString('en-US')} years`;
      if (years < 1e15) return `${(years / 1e6).toFixed(1)} million years`;
      return 'longer than the age of the universe';
    };
    const checks = [
      { label: 'At least 12 characters', ok: pw.length >= 12, hint: 'Longer passwords are much stronger.' },
      { label: 'Upper and lowercase letters', ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
      { label: 'At least one number', ok: /[0-9]/.test(pw) },
      { label: 'At least one symbol', ok: /[^A-Za-z0-9]/.test(pw) },
      { label: 'Not a common password', ok: pw.length > 0 && !common },
      { label: 'No obvious sequences (123, abc, qwe)', ok: !sequential },
      { label: 'No leading/trailing spaces', ok: pw.length > 0 && pw.trim() === pw },
    ];
    let score = 0;
    if (entropy >= 28) score = 1;
    if (entropy >= 45) score = 2;
    if (entropy >= 65) score = 3;
    if (entropy >= 90 && !common) score = 4;
    if (common) score = 0;
    const labels = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
    const colors = ['bg-rose-500', 'bg-orange-500', 'bg-amber-400', 'bg-emerald-500', 'bg-emerald-600'];
    return { entropy: Math.round(entropy), time: pw ? time(seconds) : '—', checks, score, label: labels[score], color: colors[score] };
  }, [pw]);

  return (
    <div className="card p-5 sm:p-6">
      <label className="label" htmlFor="pc-pw">Password to check</label>
      <div className="relative">
        <input id="pc-pw" type={show ? 'text' : 'password'} className="input pr-12 font-mono" placeholder="Type a password (it never leaves your browser)" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" spellCheck={false} />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label={show ? 'Hide password' : 'Show password'}>
          <Icon name={show ? 'EyeOff' : 'Eye'} size={16} />
        </button>
      </div>

      {pw && (
        <>
          <div className="mt-5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold text-ink">{analysis.label}</span>
              <span className="text-muted">{analysis.entropy} bits of entropy</span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className={`h-2 flex-1 rounded-full transition-colors ${i <= analysis.score ? analysis.color : 'bg-slate-200'}`} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Estimated time to crack with a fast offline GPU attack (10 billion guesses/second): <strong className="text-ink">{analysis.time}</strong>.</p>
          </div>
          <ul className="mt-5 grid gap-2 sm:grid-cols-2">
            {analysis.checks.map((c) => (
              <li key={c.label} className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${c.ok ? 'border-emerald-100 bg-emerald-50/60 text-emerald-800' : 'border-slate-200 bg-slate-50/60 text-slate-600'}`}>
                <Icon name={c.ok ? 'CircleCheck' : 'CircleX'} size={15} className={`mt-0.5 shrink-0 ${c.ok ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>{c.label}{c.hint && <span className="block text-xs text-muted">{c.hint}</span>}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 text-xs text-muted">Checked entirely in your browser. Use a unique password for every account and a password manager.</p>
    </div>
  );
}

/* ============================ Hash Generator ============================ */

export function HashGenerator() {
  const [text, setText] = useState('');
  const [algo, setAlgo] = useState<'MD5' | 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512'>('SHA-256');
  const [upper, setUpper] = useState(false);
  const [hash, setHash] = useState('');
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebounced(text, 200);
  const { record } = useToolRuntime();
  const last = useRef('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!debounced) {
        setHash('');
        setError(null);
        return;
      }
      try {
        setError(null);
        let out: string;
        if (algo === 'MD5') {
          const SparkMD5 = (await import('spark-md5')).default;
          out = SparkMD5.hash(debounced);
        } else {
          out = await digest(algo, new TextEncoder().encode(debounced));
        }
        if (cancelled) return;
        setHash(out);
        if (out !== last.current) {
          last.current = out;
          record(`${algo} hash of ${debounced.length} characters`, 'success');
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [debounced, algo, record]);

  const displayed = upper ? hash.toUpperCase() : hash;
  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="hg-text">Text to hash</label>
          <textarea id="hg-text" className="input font-mono text-[13px]" rows={6} placeholder="Type or paste text…" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="hg-algo">Algorithm</label>
          <select id="hg-algo" className="input" value={algo} onChange={(e) => setAlgo(e.target.value as typeof algo)}>
            {['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm text-slate-700">
          <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} /> Uppercase output
        </label>
      </div>
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      {displayed && (
        <div className="mt-4 rounded-2xl border border-blue-100 bg-brand-50/50 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{algo} hash</p>
            <CopyButton text={displayed} />
          </div>
          <code className="mt-2 block break-all font-mono text-[13px] font-semibold text-ink">{displayed}</code>
        </div>
      )}
      <p className="mt-4 text-xs text-muted">MD5 and SHA-1 are not secure for passwords or signatures — use SHA-256 or stronger for security work.</p>
    </div>
  );
}

/* ============================ QR Generator ============================ */

const EC_LEVELS = { L: 'L', M: 'M', Q: 'Q', H: 'H' } as const;

export function QRCodeGenerator() {
  const [text, setText] = useState('https://utilityx.app');
  const [size, setSize] = useState(320);
  const [ec, setEc] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [fg, setFg] = useState('#172554');
  const [bg, setBg] = useState('#ffffff');
  const [error, setError] = useState<string | null>(null);
  const [svg, setSvg] = useState('');
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const debounced = useDebounced(text, 250);
  const { record } = useToolRuntime();
  const last = useRef('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!debounced.trim()) {
        setSvg('');
        setError(null);
        return;
      }
      setBusy(true);
      try {
        const QRCode = (await import('qrcode')).default;
        const svgOut = await QRCode.toString(debounced, { type: 'svg', errorCorrectionLevel: EC_LEVELS[ec], margin: 2, color: { dark: fg, light: bg }, width: size });
        if (cancelled) return;
        setSvg(svgOut);
        setError(null);
        if (canvasRef.current) {
          await QRCode.toCanvas(canvasRef.current, debounced, { errorCorrectionLevel: EC_LEVELS[ec], margin: 2, color: { dark: fg, light: bg }, width: size });
        }
        const sig = `${debounced}|${ec}|${size}|${fg}|${bg}`;
        if (sig !== last.current) {
          last.current = sig;
          record(`QR code for ${debounced.slice(0, 40)}`, 'success');
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message.includes('too long') ? 'The content is too long for a QR code. Use shorter text or a lower error-correction level.' : `Could not create the QR code: ${(e as Error).message}`);
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [debounced, ec, size, fg, bg, record]);

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="qg-text">Content (URL, text, Wi-Fi, contact…)</label>
            <textarea id="qg-text" className="input" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="https://example.com" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="qg-size">Size</label>
              <select id="qg-size" className="input" value={size} onChange={(e) => setSize(Number(e.target.value))}>
                {[160, 256, 320, 512, 768, 1024].map((s) => <option key={s} value={s}>{s} × {s} px</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="qg-ec">Error correction</label>
              <select id="qg-ec" className="input" value={ec} onChange={(e) => setEc(e.target.value as typeof ec)}>
                <option value="L">L — 7% recovery</option>
                <option value="M">M — 15% recovery</option>
                <option value="Q">Q — 25% recovery</option>
                <option value="H">H — 30% recovery</option>
              </select>
            </div>
            <div className="flex gap-3">
              <div>
                <label className="label" htmlFor="qg-fg">Foreground</label>
                <input id="qg-fg" type="color" value={fg} onChange={(e) => setFg(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="qg-bg">Background</label>
                <input id="qg-bg" type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
              </div>
            </div>
          </div>
          <p className="text-xs text-muted">Tip: use a dark foreground and a light background for the best scan reliability. Wi-Fi format: <code className="rounded bg-slate-100 px-1">WIFI:T:WPA;S:NetworkName;P:password;;</code></p>
        </div>
        <div className="flex flex-col items-center gap-3">
          <div className="grid min-h-[220px] min-w-[220px] place-items-center rounded-3xl border border-slate-200 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:18px_18px] p-3">
            {busy && !svg ? <Spinner /> : null}
            <canvas ref={canvasRef} className={`${svg ? 'block' : 'hidden'} h-auto max-w-[280px] rounded-xl`} aria-label="Generated QR code" />
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!svg}
              onClick={() => {
                const canvas = canvasRef.current;
                if (!canvas) return;
                canvas.toBlob((b) => b && downloadBlob(`qr-code-${size}.png`, b), 'image/png');
              }}
            >
              <Icon name="Download" size={14} /> PNG
            </button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={!svg} onClick={() => downloadBlob('qr-code.svg', new Blob([svg], { type: 'image/svg+xml' }))}>
              <Icon name="Download" size={14} /> SVG
            </button>
          </div>
        </div>
      </div>
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
    </div>
  );
}

/* ============================ QR Scanner ============================ */

export function QRCodeScanner() {
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const { record } = useToolRuntime();

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const scanCanvas = async (source: CanvasImageSource, w: number, h: number): Promise<string | null> => {
    const jsQR = (await import('jsqr')).default;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1200 / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' });
    return code?.data ?? null;
  };

  const onFiles = async (incoming: File[]) => {
    const f = incoming[0];
    if (!f) return;
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const url = URL.createObjectURL(f);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not read this image.'));
        el.src = url;
      });
      const data = await scanCanvas(img, img.naturalWidth, img.naturalHeight);
      URL.revokeObjectURL(url);
      if (data) {
        setResult(data);
        record(`QR decoded: ${data.slice(0, 60)}`, 'success');
      } else {
        setError('No QR code was found in this image. Make sure the code is sharp, well lit and not cropped.');
        record('QR scan found no code', 'failed');
      }
    } catch (e) {
      setError((e as Error).message || 'Scan failed.');
    } finally {
      setBusy(false);
    }
  };

  const startCamera = async () => {
    setError(null);
    setResult(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not available in this browser (it needs HTTPS).');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      setCameraOn(true);
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        const v = videoRef.current;
        if (v.readyState >= 2 && v.videoWidth > 0) {
          try {
            const data = await scanCanvas(v, v.videoWidth, v.videoHeight);
            if (data) {
              setResult(data);
              record(`QR decoded from camera: ${data.slice(0, 60)}`, 'success');
              stopCamera();
              return;
            }
          } catch {
            /* keep scanning */
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (e) {
      setError((e as Error).message?.includes('Permission') ? 'Camera permission was denied. Allow camera access or upload an image instead.' : (e as Error).message || 'Could not start the camera.');
      stopCamera();
    }
  };

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <p className="label">Scan from an image</p>
          <DropZone onFiles={onFiles} accept="image/*" title="Drop a QR code image" subtitle="PNG, JPG, WebP · decoded locally" icon="ScanLine" />
          {busy && <p className="mt-3 flex items-center gap-2 text-sm text-muted"><Spinner /> Scanning image…</p>}
        </div>
        <div>
          <p className="label">Or use your camera</p>
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900" style={{ aspectRatio: '4 / 3' }}>
            <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${cameraOn ? 'block' : 'hidden'}`} />
            {!cameraOn && (
              <div className="absolute inset-0 grid place-items-center text-center text-white">
                <div>
                  <Icon name="ScanLine" size={30} className="mx-auto text-blue-300" />
                  <p className="mt-2 text-sm font-semibold">Camera is off</p>
                  <button type="button" className="btn btn-primary btn-sm mt-3" onClick={startCamera}><Icon name="Play" size={14} /> Start camera</button>
                </div>
              </div>
            )}
            {cameraOn && (
              <>
                <span className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(15,23,42,0.35)]" />
                <span className="scan-overlay top-0" />
                <button type="button" className="btn btn-danger btn-sm absolute bottom-3 left-1/2 -translate-x-1/2" onClick={stopCamera}><Icon name="X" size={14} /> Stop camera</button>
              </>
            )}
          </div>
        </div>
      </div>
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      {result && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-bold text-emerald-800"><Icon name="CircleCheck" size={16} /> QR code decoded</p>
            <CopyButton text={result} />
          </div>
          <p className="mt-2 break-all rounded-xl bg-white px-3 py-2 font-mono text-[13px] text-ink">{result}</p>
          {/^https?:\/\//i.test(result) && (
            <a href={result} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-secondary btn-sm mt-3"><Icon name="ExternalLink" size={14} /> Open link in a new tab</a>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================ Metadata Viewer / Remover ============================ */

function flattenMeta(obj: unknown, prefix = '', out: [string, string][] = []): [string, string][] {
  if (obj === null || obj === undefined) return out;
  if (obj instanceof Date) {
    out.push([prefix || 'value', obj.toISOString()]);
  } else if (obj instanceof Uint8Array) {
    out.push([prefix || 'value', `[${obj.length} bytes]`]);
  } else if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) flattenMeta(v, prefix ? `${prefix}.${k}` : k, out);
  } else {
    out.push([prefix || 'value', String(obj)]);
  }
  return out;
}

export function MetadataTool({ tool }: { tool: ToolDef }) {
  const op = tool.op || 'view';
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<[string, string][]>([]);
  const [output, setOutput] = useState<{ blob: Blob; filename: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { record } = useToolRuntime();

  const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

  const onFiles = async (incoming: File[]) => {
    const f = incoming[0];
    if (!f) return;
    setFile(f);
    setRows([]);
    setOutput(null);
    setError(null);
    setNote(null);
    setBusy(true);
    const started = Date.now();
    try {
      if (isPdf(f)) {
        const { PDFDocument } = await import('pdf-lib');
        let doc;
        try {
          doc = await PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false });
        } catch (e) {
          throw new Error(/encrypt/i.test((e as Error).message) ? 'This PDF is password protected. Unlock it first.' : 'Could not read this PDF.');
        }
        const meta: [string, string][] = [
          ['Pages', String(doc.getPageCount())],
          ['Title', doc.getTitle() || '—'],
          ['Author', doc.getAuthor() || '—'],
          ['Subject', doc.getSubject() || '—'],
          ['Keywords', doc.getKeywords() || '—'],
          ['Creator', doc.getCreator() || '—'],
          ['Producer', doc.getProducer() || '—'],
          ['Created', doc.getCreationDate()?.toISOString() || '—'],
          ['Modified', doc.getModificationDate()?.toISOString() || '—'],
        ];
        if (op === 'remove') {
          doc.setTitle('');
          doc.setAuthor('');
          doc.setSubject('');
          doc.setKeywords([]);
          doc.setCreator('');
          doc.setProducer('UTILITYX');
          const bytes = await doc.save();
          const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
          setOutput({ blob, filename: `${f.name.replace(/\.pdf$/i, '')}-clean.pdf` });
          setRows(meta);
          setNote('Document info was cleared and the PDF was re-saved. Embedded XMP metadata streams from third-party tools may remain; check with a dedicated PDF inspector for strict anonymity.');
          record(`Removed PDF metadata (${f.name})`, 'success', Date.now() - started);
        } else {
          setRows(meta);
          setNote('Read with pdf-lib from the document information dictionary.');
        }
      } else {
        const exifr = (await import('exifr')).default;
        const parsed = await exifr.parse(f, { gps: true, tiff: true, exif: true, iptc: false, xmp: false, icc: false, jfif: true, ihdr: true }).catch(() => null);
        const metaRows = parsed ? flattenMeta(parsed).slice(0, 120) : [];
        if (op === 'remove') {
          const url = URL.createObjectURL(f);
          try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('Could not decode this image.'));
              el.src = url;
            });
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext('2d')!;
            const keepPng = f.type === 'image/png' || f.type === 'image/webp';
            if (!keepPng) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
            ctx.drawImage(img, 0, 0);
            const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, keepPng ? f.type : 'image/jpeg', 0.93));
            if (!blob) throw new Error('Could not encode the cleaned image.');
            const ext = keepPng ? (f.type === 'image/webp' ? 'webp' : 'png') : 'jpg';
            setOutput({ blob, filename: `${f.name.replace(/\.[^.]+$/, '')}-clean.${ext}` });
            setRows(metaRows.length ? metaRows : [['Metadata found', 'None — this image has no EXIF/GPS data']]);
            setNote('The image was redrawn pixel by pixel on a canvas and re-encoded, which removes EXIF, GPS, camera and software metadata completely.');
            record(`Removed image metadata (${f.name})`, 'success', Date.now() - started);
          } finally {
            URL.revokeObjectURL(url);
          }
        } else {
          setRows(metaRows.length ? metaRows : [['Result', 'No EXIF, GPS or other metadata was found in this image.']]);
          setNote('Read with exifr in your browser. The file is not uploaded.');
        }
      }
    } catch (e) {
      setError((e as Error).message || 'Could not read metadata.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-5 sm:p-6">
      {!file ? (
        <DropZone onFiles={onFiles} accept="image/*,.pdf,application/pdf" title="Drop a photo or PDF" subtitle={op === 'remove' ? 'EXIF, GPS and document info will be stripped' : 'See camera, date, GPS and document properties'} icon="FileSearch" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-brand-50/40 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{file.name}</p>
              <p className="text-xs text-muted">{formatBytes(file.size)} · {file.type || 'unknown type'}</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setFile(null); setRows([]); setOutput(null); setError(null); setNote(null); }}><Icon name="Trash2" size={14} /> Remove</button>
          </div>
          {busy && <p className="flex items-center gap-2 text-sm text-muted"><Spinner /> Reading metadata…</p>}
          {error && <Alert type="error">{error}</Alert>}
          {output && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-800"><Icon name="CircleCheck" size={16} /> Clean file ready — {formatBytes(output.blob.size)}</p>
              <button type="button" className="btn btn-primary btn-sm mt-3" onClick={() => downloadBlob(output.filename, output.blob)}><Icon name="Download" size={14} /> Download {output.filename}</button>
            </div>
          )}
          {rows.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-100">
              <div className="max-h-96 overflow-auto scrollbar-thin">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-2.5 font-semibold">Property</th><th className="px-4 py-2.5 font-semibold">Value</th></tr></thead>
                  <tbody>
                    {rows.map(([k, v], i) => (
                      <tr key={i} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/40">
                        <td className="whitespace-nowrap px-4 py-2 font-medium text-slate-600">{k}</td>
                        <td className="px-4 py-2 text-slate-800 [overflow-wrap:anywhere]">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {note && <Alert type="info">{note}</Alert>}
        </div>
      )}
    </div>
  );
}

/* ============================ Checksum Verifier ============================ */

export function ChecksumTool() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [expected, setExpected] = useState('');
  const [hashes, setHashes] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { record } = useToolRuntime();

  const compute = async () => {
    setError(null);
    setHashes(null);
    if (!file && !text) {
      setError('Add a file or type some text first.');
      return;
    }
    setBusy(true);
    try {
      let bytes: Uint8Array;
      if (file) bytes = new Uint8Array(await file.arrayBuffer());
      else bytes = new TextEncoder().encode(text);
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const SparkMD5 = (await import('spark-md5')).default;
      const out: Record<string, string> = {
        CRC32: crc32(bytes),
        MD5: SparkMD5.ArrayBuffer.hash(buf),
        'SHA-1': await digest('SHA-1', buf),
        'SHA-256': await digest('SHA-256', buf),
        'SHA-512': await digest('SHA-512', buf),
      };
      setHashes(out);
      record(`Checksums for ${file ? file.name : `${text.length} characters of text`}`, 'success');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const expectedClean = expected.trim().toLowerCase().replace(/^0x/, '');
  const matches = hashes && expectedClean ? Object.entries(hashes).filter(([, v]) => v === expectedClean).map(([k]) => k) : [];
  const anyMatch = !!hashes && !!expectedClean && matches.length > 0;

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <p className="label">File (optional)</p>
          {file ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-brand-50/40 px-4 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{file.name}</p><p className="text-xs text-muted">{formatBytes(file.size)}</p></div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFile(null)}><Icon name="X" size={14} /> Remove</button>
            </div>
          ) : (
            <DropZone onFiles={(fs) => { setFile(fs[0] || null); setHashes(null); }} title="Drop a file to checksum" subtitle="Any type · hashed locally in your browser" icon="BadgeCheck" compact />
          )}
        </div>
        <div>
          <label className="label" htmlFor="cs-text">…or hash text</label>
          <textarea id="cs-text" className="input font-mono text-[13px]" rows={3} placeholder="Text to hash" value={text} onChange={(e) => { setText(e.target.value); setHashes(null); }} />
        </div>
      </div>
      <div className="mt-4">
        <label className="label" htmlFor="cs-exp">Expected checksum (optional)</label>
        <input id="cs-exp" className="input font-mono text-[13px]" placeholder="Paste an MD5 / SHA-1 / SHA-256 / SHA-512 / CRC32 value to compare" value={expected} onChange={(e) => setExpected(e.target.value)} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={compute} disabled={busy}>{busy ? <Spinner /> : <Icon name="Fingerprint" size={16} />} {busy ? 'Hashing…' : 'Compute checksums'}</button>
        {hashes && expectedClean && (
          <span className={`chip ${anyMatch ? 'badge-success' : 'badge-danger'}`}>
            <Icon name={anyMatch ? 'CircleCheck' : 'CircleX'} size={13} /> {anyMatch ? `Match (${matches.join(', ')})` : 'No match with any computed checksum'}
          </span>
        )}
      </div>
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      {hashes && (
        <ul className="mt-4 space-y-2">
          {Object.entries(hashes).map(([algo, value]) => (
            <li key={algo} className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${expectedClean && value === expectedClean ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-100 bg-slate-50/50'}`}>
              <span className="w-20 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500">{algo}</span>
              <code className="min-w-0 flex-1 break-all font-mono text-[12px] text-ink">{value}</code>
              <CopyButton text={value} label="" className="btn btn-secondary btn-sm !px-2.5" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ============================ File Encryptor ============================ */

const MAGIC = 'UXE1';

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export function FileEncryptor() {
  const [mode, setMode] = useState<'encrypt' | 'decrypt'>('encrypt');
  const [password, setPassword] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ blob: Blob; filename: string } | null>(null);
  const { record } = useToolRuntime();

  const run = async () => {
    setError(null);
    setOutput(null);
    if (!file) {
      setError('Add a file first.');
      return;
    }
    if (password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (!globalThis.crypto?.subtle) {
      setError('File encryption needs a secure context (HTTPS or localhost) for the Web Crypto API.');
      return;
    }
    if (file.size > 150 * 1024 * 1024) {
      setError('Files larger than 150 MB are too big to encrypt in the browser.');
      return;
    }
    setBusy(true);
    const started = Date.now();
    try {
      if (mode === 'encrypt') {
        setStage('Deriving key with PBKDF2 (250,000 iterations)…');
        const salt = crypto.getRandomValues(new Uint8Array(16)) as Uint8Array<ArrayBuffer>;
        const iv = crypto.getRandomValues(new Uint8Array(12)) as Uint8Array<ArrayBuffer>;
        const key = await deriveKey(password, salt);
        setStage('Encrypting with AES-256-GCM…');
        const plain = await file.arrayBuffer();
        const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
        const out = new Uint8Array(4 + 16 + 12 + cipher.byteLength);
        out.set(new TextEncoder().encode(MAGIC), 0);
        out.set(salt, 4);
        out.set(iv, 20);
        out.set(new Uint8Array(cipher), 32);
        setOutput({ blob: new Blob([out as unknown as BlobPart], { type: 'application/octet-stream' }), filename: `${file.name}.uxenc` });
        setStage('Encrypted');
        record(`Encrypted ${file.name} (${formatBytes(out.byteLength)})`, 'success', Date.now() - started);
      } else {
        const data = new Uint8Array(await file.arrayBuffer());
        if (data.length < 32 || new TextDecoder().decode(data.slice(0, 4)) !== MAGIC) {
          throw new Error('This is not a UTILITYX encrypted file (.uxenc).');
        }
        const salt = data.slice(4, 20) as Uint8Array<ArrayBuffer>;
        const iv = data.slice(20, 32) as Uint8Array<ArrayBuffer>;
        setStage('Deriving key with PBKDF2 (250,000 iterations)…');
        const key = await deriveKey(password, salt);
        setStage('Decrypting with AES-256-GCM…');
        let plain: ArrayBuffer;
        try {
          plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data.slice(32));
        } catch {
          throw new Error('Decryption failed: the password is wrong or the file is damaged.');
        }
        setOutput({ blob: new Blob([plain]), filename: file.name.replace(/\.uxenc$/i, '') || 'decrypted-file' });
        setStage('Decrypted');
        record(`Decrypted ${file.name} (${formatBytes(plain.byteLength)})`, 'success', Date.now() - started);
      }
    } catch (e) {
      setError((e as Error).message || 'Encryption failed.');
      record('File encryption failed', 'failed', Date.now() - started);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="fe-mode">Operation</label>
          <select id="fe-mode" className="input" value={mode} onChange={(e) => { setMode(e.target.value as 'encrypt' | 'decrypt'); setOutput(null); setError(null); }}>
            <option value="encrypt">Encrypt a file → .uxenc</option>
            <option value="decrypt">Decrypt a .uxenc file</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="fe-pw">Password</label>
          <input id="fe-pw" type="password" className="input" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </div>
      </div>
      <div className="mt-4">
        {file ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-brand-50/40 px-4 py-3">
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{file.name}</p><p className="text-xs text-muted">{formatBytes(file.size)}</p></div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setFile(null); setOutput(null); }}><Icon name="X" size={14} /> Remove</button>
          </div>
        ) : (
          <DropZone onFiles={(fs) => { setFile(fs[0] || null); setOutput(null); setError(null); }} accept={mode === 'decrypt' ? '.uxenc' : undefined} title={mode === 'encrypt' ? 'Drop a file to encrypt' : 'Drop a .uxenc file to decrypt'} subtitle="Any type up to 150 MB · processed only on this device" icon="LockKeyhole" />
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={run} disabled={busy}>
          {busy ? <Spinner /> : <Icon name={mode === 'encrypt' ? 'Lock' : 'LockOpen'} size={16} />} {busy ? 'Working…' : mode === 'encrypt' ? 'Encrypt file' : 'Decrypt file'}
        </button>
        {busy && <span className="text-xs text-muted">{stage}</span>}
        <span className="text-xs text-muted">AES-256-GCM · PBKDF2-SHA256 · the password never leaves your device.</span>
      </div>
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      {output && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-emerald-800"><Icon name="CircleCheck" size={16} /> {mode === 'encrypt' ? 'Encrypted' : 'Decrypted'} — {output.filename} ({formatBytes(output.blob.size)})</p>
          <button type="button" className="btn btn-primary btn-sm mt-3" onClick={() => downloadBlob(output.filename, output.blob)}><Icon name="Download" size={14} /> Download {output.filename}</button>
          <p className="mt-2 text-xs text-emerald-900/80">Keep your password safe. Without it, the encrypted file cannot be recovered.</p>
        </div>
      )}
    </div>
  );
}

export { ResultView };
