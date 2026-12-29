'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, CopyButton, DropZone, Spinner } from './ui';
import { downloadBlob, formatBytes, formatDuration } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

/* ============================ Audio Recorder ============================ */

interface Recording { id: string; url: string; blob: Blob; seconds: number; ext: string }

export function AudioRecorder() {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Recording[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startRef = useRef(0);
  const accRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const { record } = useToolRuntime();

  const cleanupStream = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    cleanupStream();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
  }, [cleanupStream]);

  useEffect(() => {
    if (!recording || paused) return;
    const tick = () => setElapsed(accRef.current + (performance.now() - startRef.current));
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [recording, paused]);

  const start = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Audio recording is not supported in this browser. Try a recent version of Chrome, Edge, Firefox or Safari.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recorderRef.current = rec;
      chunksRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const type = rec.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const url = URL.createObjectURL(blob);
        const seconds = (accRef.current + (recording ? performance.now() - startRef.current : 0)) / 1000;
        setItems((prev) => [{ id: `${Date.now()}`, url, blob, seconds, ext }, ...prev]);
        setRecording(false);
        setPaused(false);
        cleanupStream();
        record(`Audio recording (${formatDuration(seconds * 1000)})`, 'success');
      };
      rec.start(250);
      accRef.current = 0;
      startRef.current = performance.now();
      setElapsed(0);
      setRecording(true);
      setPaused(false);

      // Live level meter
      try {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const actx = new Ctor();
        audioCtxRef.current = actx;
        const source = actx.createMediaStreamSource(stream);
        const analyser = actx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const draw = () => {
          const canvas = canvasRef.current;
          if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
              const W = canvas.width;
              const H = canvas.height;
              analyser.getByteFrequencyData(data);
              ctx.clearRect(0, 0, W, H);
              const bars = 40;
              const bw = W / bars;
              for (let i = 0; i < bars; i++) {
                const v = data[Math.floor((i / bars) * data.length)] / 255;
                const h = Math.max(3, v * H * 0.92);
                const grad = ctx.createLinearGradient(0, H - h, 0, H);
                grad.addColorStop(0, '#38bdf8');
                grad.addColorStop(1, '#2563eb');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.roundRect(i * bw + 1.5, H - h, bw - 3, h, 3);
                ctx.fill();
              }
            }
          }
          rafRef.current = requestAnimationFrame(draw);
        };
        rafRef.current = requestAnimationFrame(draw);
      } catch {
        /* level meter is optional */
      }
    } catch (e) {
      const name = (e as Error).name;
      setError(name === 'NotAllowedError' || name === 'SecurityError' ? 'Microphone permission was denied. Allow microphone access in your browser and try again.' : name === 'NotFoundError' ? 'No microphone was found. Connect a microphone and try again.' : (e as Error).message || 'Could not start recording.');
      cleanupStream();
    }
  };

  const pauseResume = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      accRef.current += performance.now() - startRef.current;
      rec.pause();
      setPaused(true);
    } else if (rec.state === 'paused') {
      rec.resume();
      startRef.current = performance.now();
      setPaused(false);
    }
  };

  const stop = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') rec.stop();
  };

  return (
    <div className="card p-5 sm:p-6">
      <div className="rounded-3xl border border-blue-100 bg-gradient-to-br from-brand-50 via-white to-white p-5 text-center">
        <div className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
          <span className={`h-2.5 w-2.5 rounded-full ${recording ? (paused ? 'bg-amber-400' : 'animate-pulse bg-rose-500') : 'bg-slate-300'}`} />
          {recording ? (paused ? 'Paused' : 'Recording') : 'Ready'}
        </div>
        <p className="mt-2 font-mono text-5xl font-extrabold tabular-nums tracking-tight text-ink" role="timer">{formatDuration(elapsed)}</p>
        <canvas ref={canvasRef} width={440} height={64} className={`mx-auto mt-4 h-16 w-full max-w-md ${recording ? 'opacity-100' : 'opacity-30'}`} aria-hidden="true" />
        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
          {!recording ? (
            <button type="button" className="btn btn-primary" onClick={start}><Icon name="Mic" size={16} /> Start recording</button>
          ) : (
            <>
              <button type="button" className="btn btn-secondary" onClick={pauseResume}>{paused ? <Icon name="Play" size={15} /> : <Icon name="Pause" size={15} />} {paused ? 'Resume' : 'Pause'}</button>
              <button type="button" className="btn btn-danger" onClick={stop}><Icon name="Square" size={14} /> Stop & save</button>
            </>
          )}
        </div>
        <p className="mt-3 text-xs text-muted">Recorded directly from your microphone in the browser with MediaRecorder. Nothing is uploaded. Browsers usually save WebM/Opus (or M4A on Safari).</p>
      </div>
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      {items.length > 0 && (
        <div className="mt-5">
          <p className="label">Your recordings ({items.length})</p>
          <ul className="space-y-3">
            {items.map((it, i) => (
              <li key={it.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-ink">Recording {items.length - i} · {formatDuration(it.seconds * 1000)} · {formatBytes(it.blob.size)}</p>
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadBlob(`recording-${items.length - i}.${it.ext}`, it.blob)}><Icon name="Download" size={14} /> Download .{it.ext}</button>
                    <button type="button" className="btn btn-secondary btn-sm !text-rose-600" onClick={() => { URL.revokeObjectURL(it.url); setItems((prev) => prev.filter((x) => x.id !== it.id)); }} aria-label="Delete recording"><Icon name="Trash2" size={14} /></button>
                  </div>
                </div>
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <audio controls src={it.url} className="w-full" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ============================ Text to Speech ============================ */

const TTS_LANGS: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', hi: 'Hindi', ur: 'Urdu', ar: 'Arabic', pt: 'Portuguese', ru: 'Russian', ja: 'Japanese', zh: 'Chinese', ko: 'Korean', it: 'Italian', bn: 'Bengali', id: 'Indonesian', tr: 'Turkish', nl: 'Dutch' };

export function TextToSpeech() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const [text, setText] = useState('Hello! Welcome to UTILITYX, one platform for every tool, at zero cost.');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState('');
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { record } = useToolRuntime();

  useEffect(() => {
    if (!supported) return;
    const load = () => {
      const v = window.speechSynthesis.getVoices();
      setVoices(v);
      setVoiceName((cur) => cur || v.find((x) => x.default)?.name || v[0]?.name || '');
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
      window.speechSynthesis.cancel();
    };
  }, [supported]);

  const speak = () => {
    if (!supported) return;
    const value = text.trim();
    if (!value) {
      setError('Type some text to read aloud.');
      return;
    }
    setError(null);
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(value);
    const voice = voices.find((v) => v.name === voiceName);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    }
    u.rate = rate;
    u.pitch = pitch;
    u.onstart = () => { setSpeaking(true); setPaused(false); };
    u.onend = () => { setSpeaking(false); setPaused(false); };
    u.onerror = (ev) => {
      setSpeaking(false);
      setPaused(false);
      if (ev.error !== 'canceled' && ev.error !== 'interrupted') setError(`Speech failed: ${ev.error || 'unknown error'}.`);
    };
    window.speechSynthesis.speak(u);
    record(`Read aloud ${value.length} characters`, 'success');
  };

  if (!supported) {
    return (
      <div className="card p-6">
        <Alert type="warning">Your browser does not support the Web Speech synthesis API, so text-to-speech cannot run here. Try a recent version of Chrome, Edge, Safari or Firefox on desktop or Android.</Alert>
      </div>
    );
  }

  return (
    <div className="card p-5 sm:p-6">
      <label className="label" htmlFor="tts-text">Text to speak</label>
      <textarea id="tts-text" className="input min-h-[140px]" rows={6} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste the text you want read aloud…" />
      <p className="mt-1 text-right text-xs text-muted">{text.length} / 5000 characters</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <label className="label" htmlFor="tts-voice">Voice ({voices.length} available on this device)</label>
          <select id="tts-voice" className="input" value={voiceName} onChange={(e) => setVoiceName(e.target.value)}>
            {voices.length === 0 && <option value="">System default voice</option>}
            {voices.map((v) => <option key={v.name} value={v.name}>{v.name} — {v.lang}{v.localService ? ' (offline)' : ''}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tts-rate">Speed <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{rate.toFixed(2)}×</span></label>
          <input id="tts-rate" type="range" min={0.5} max={2} step={0.05} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full" />
        </div>
        <div>
          <label className="label" htmlFor="tts-pitch">Pitch <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{pitch.toFixed(2)}</span></label>
          <input id="tts-pitch" type="range" min={0} max={2} step={0.05} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} className="w-full" />
        </div>
        <div className="flex items-end gap-2">
          <button type="button" className="btn btn-primary flex-1" onClick={speak} disabled={speaking && !paused}>{speaking ? <Icon name="Volume2" size={16} className="animate-pulse" /> : <Icon name="Volume2" size={16} />} {speaking ? 'Speaking…' : 'Speak'}</button>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-secondary" disabled={!speaking} onClick={() => { if (paused) { window.speechSynthesis.resume(); setPaused(false); } else { window.speechSynthesis.pause(); setPaused(true); } }}><Icon name={paused ? 'Play' : 'Pause'} size={15} /> {paused ? 'Resume' : 'Pause'}</button>
        <button type="button" className="btn btn-secondary" disabled={!speaking && !paused} onClick={() => { window.speechSynthesis.cancel(); setSpeaking(false); setPaused(false); }}><Icon name="Square" size={14} /> Stop</button>
        {speaking && <span className="chip badge-success"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> {paused ? 'Paused' : 'Playing'}</span>}
      </div>
      {error && <div className="mt-3"><Alert type="error">{error}</Alert></div>}
      <p className="mt-4 text-xs leading-relaxed text-muted">Speech is generated by your browser&apos;s or operating system&apos;s speech engine. Available voices depend on your device; some voices download audio from the browser vendor&apos;s online service. Pause/resume works on desktop Chrome, Edge and Firefox; mobile browsers may ignore pause.</p>
    </div>
  );
}

/* ============================ Speech to Text ============================ */

interface SRAlternative { transcript: string }
interface SRResult { isFinal: boolean; length: number; 0: SRAlternative; [i: number]: SRAlternative }
interface SREvent { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SRInstance { lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: SREvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void }
type SRCtor = new () => SRInstance;

const STT_LANGS: [string, string][] = [['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-IN', 'English (India)'], ['es-ES', 'Spanish'], ['fr-FR', 'French'], ['de-DE', 'German'], ['hi-IN', 'Hindi'], ['ur-PK', 'Urdu'], ['ar-SA', 'Arabic'], ['pt-BR', 'Portuguese (Brazil)'], ['ru-RU', 'Russian'], ['ja-JP', 'Japanese'], ['zh-CN', 'Chinese (Mandarin)'], ['bn-IN', 'Bengali'], ['id-ID', 'Indonesian'], ['tr-TR', 'Turkish'], ['it-IT', 'Italian'], ['ko-KR', 'Korean']];

export function SpeechToText() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState('en-US');
  const [finalText, setFinalText] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SRInstance | null>(null);
  const { record } = useToolRuntime();

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    setSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => { try { recRef.current?.abort(); } catch { /* ignore */ } };
  }, []);

  const start = () => {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    setError(null);
    try {
      const rec = new Ctor();
      recRef.current = rec;
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      let finalChunk = '';
      rec.onresult = (e) => {
        let interimText = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          const t = res[0]?.transcript || '';
          if (res.isFinal) finalChunk += t + ' ';
          else interimText += t;
        }
        setInterim(interimText);
        if (finalChunk) setFinalText((prev) => (prev ? `${prev.trimEnd()} ` : '') + finalChunk.trim() + ' ');
      };
      rec.onerror = (e) => {
        const messages: Record<string, string> = {
          'not-allowed': 'Microphone permission was denied. Allow microphone access and try again.',
          'service-not-allowed': 'The browser blocked its speech recognition service (it needs HTTPS and microphone permission).',
          'no-speech': 'No speech was detected. Try again and speak clearly.',
          network: 'The browser\u2019s speech recognition service could not be reached. Check your internet connection.',
          'language-not-supported': 'This language is not supported by your browser\u2019s speech service.',
          aborted: '',
        };
        const msg = messages[e.error] ?? `Speech recognition error: ${e.error}`;
        if (msg) setError(msg);
      };
      rec.onend = () => {
        setListening(false);
        setInterim('');
      };
      rec.start();
      setListening(true);
      record(`Speech recognition started (${lang})`, 'success');
    } catch (e) {
      setError((e as Error).message || 'Could not start speech recognition.');
    }
  };

  const stop = () => {
    try { recRef.current?.stop(); } catch { /* ignore */ }
    setListening(false);
  };

  if (supported === null) return <div className="card p-6"><p className="flex items-center gap-2 text-sm text-muted"><Spinner /> Checking browser support…</p></div>;
  if (!supported) {
    return (
      <div className="card p-6">
        <Alert type="warning">This browser does not support the Web Speech recognition API, so live speech-to-text cannot run here. Use a recent desktop or Android version of Chrome or Edge, or Safari on iOS/macOS.</Alert>
        <p className="mt-3 text-xs leading-relaxed text-muted">Honest note: browser speech recognition usually sends audio to the browser vendor&apos;s speech service (for example Google or Apple). It is not processed on the UTILITYX server, and it does not work offline in most browsers.</p>
      </div>
    );
  }

  return (
    <div className="card p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="stt-lang">Language</label>
          <select id="stt-lang" className="input" value={lang} onChange={(e) => setLang(e.target.value)} disabled={listening}>
            {STT_LANGS.map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}
          </select>
        </div>
        {!listening ? (
          <button type="button" className="btn btn-primary" onClick={start}><Icon name="Mic" size={16} /> Start listening</button>
        ) : (
          <button type="button" className="btn btn-danger" onClick={stop}><Icon name="Square" size={14} /> Stop listening</button>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => { setFinalText(''); setInterim(''); setError(null); }} disabled={listening || (!finalText && !interim)}><Icon name="RotateCcw" size={15} /> Clear</button>
      </div>
      {listening && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50/60 px-4 py-3">
          <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-rose-500" /></span>
          <span className="text-sm font-semibold text-rose-800">Listening… speak now. Pause briefly after each sentence.</span>
        </div>
      )}
      {error && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <label className="label" htmlFor="stt-out">Transcript</label>
          {finalText && <CopyButton text={finalText.trim()} label="Copy transcript" />}
        </div>
        <div className="relative">
          <textarea id="stt-out" className="input min-h-[180px]" rows={8} value={finalText} onChange={(e) => setFinalText(e.target.value)} placeholder="Your spoken words appear here. You can edit the transcript before copying it." />
          {interim && <p className="pointer-events-none absolute bottom-3 left-4 right-4 truncate rounded-lg bg-amber-50 px-2 py-1 text-xs italic text-amber-800">…{interim}</p>}
        </div>
        <p className="mt-1.5 text-xs text-muted">{finalText.trim() ? `${finalText.trim().split(/\s+/).length} words` : 'No speech captured yet'} · The transcript is editable. Recognition accuracy depends on your microphone, accent and background noise.</p>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted">Live recognition uses your browser&apos;s built-in Web Speech API, which usually forwards audio to the browser vendor&apos;s speech service. Audio does not pass through the UTILITYX server.</p>
      {finalText.trim() && (
        <div className="mt-3">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadBlob('transcript.txt', new Blob([finalText.trim() + '\n'], { type: 'text/plain;charset=utf-8' }))}><Icon name="Download" size={14} /> Download transcript</button>
        </div>
      )}
    </div>
  );
}

/* ============================ Video Thumbnail ============================ */

export function VideoThumbnail() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [frameAt, setFrameAt] = useState(0);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number; bytes: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { record } = useToolRuntime();

  const revoke = useCallback(() => {
    setFrameUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return null; });
  }, []);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  useEffect(() => () => { setFrameUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return null; }); }, []);

  const onFiles = (incoming: File[]) => {
    const f = incoming[0];
    if (!f) return;
    setError(null);
    revoke();
    if (url) URL.revokeObjectURL(url);
    setReady(false);
    setFrameSize(null);
    setFile(f);
    setUrl(URL.createObjectURL(f));
    setDuration(0);
    setCurrent(0);
  };

  const capture = (time?: number) => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) {
      setError('The video frame is not ready yet. Wait a moment and try again.');
      return;
    }
    const t = time ?? Math.min(v.duration || 0, current);
    const seekAndCapture = () => {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) {
          setError('Could not capture this frame.');
          return;
        }
        setFrameUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        setFrameAt(t);
        setFrameSize({ w: canvas.width, h: canvas.height, bytes: blob.size });
        record(`Video frame captured at ${formatDuration(t * 1000)} (${canvas.width}×${canvas.height})`, 'success');
      }, 'image/png');
    };
    if (Math.abs((v.currentTime || 0) - t) > 0.05) {
      const done = () => { v.removeEventListener('seeked', done); seekAndCapture(); };
      v.addEventListener('seeked', done);
      try { v.currentTime = t; } catch { seekAndCapture(); }
    } else seekAndCapture();
  };

  const reset = () => {
    if (url) URL.revokeObjectURL(url);
    revoke();
    setUrl(null);
    setFile(null);
    setFrameSize(null);
    setError(null);
    setReady(false);
  };

  return (
    <div className="card p-5 sm:p-6">
      {!file ? (
        <DropZone onFiles={onFiles} accept="video/*" title="Drop a video file" subtitle="MP4, WebM, MOV and other formats your browser can play · nothing is uploaded" icon="Film" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-brand-50/40 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{file.name}</p>
              <p className="text-xs text-muted">{formatBytes(file.size)}{duration ? ` · ${formatDuration(duration * 1000)}` : ''}</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reset}><Icon name="Trash2" size={14} /> Remove</button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="label">Video</p>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                {url && (
                  <video
                    ref={videoRef}
                    src={url}
                    controls
                    playsInline
                    muted
                    preload="metadata"
                    className="block max-h-[320px] w-full"
                    onLoadedMetadata={(e) => { const v = e.currentTarget; setDuration(Number.isFinite(v.duration) ? v.duration : 0); setCurrent(0); setReady(true); if (v.currentTime === 0 && v.duration > 0.1 && !frameUrl) { try { v.currentTime = Math.min(1, v.duration / 10); } catch { /* ignore */ } } }}
                    onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
                    onSeeked={(e) => setCurrent(e.currentTarget.currentTime)}
                    onError={() => setError('This browser cannot play this video format (codec not supported). Try MP4 (H.264) or WebM.')}
                  />
                )}
              </div>
              <div className="mt-3">
                <label className="label" htmlFor="vt-time">Frame position <span className="ml-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-bold text-brand">{formatDuration(current * 1000)}</span></label>
                <input id="vt-time" type="range" min={0} max={Math.max(0.1, duration)} step={0.05} value={current} onChange={(e) => { const t = Number(e.target.value); setCurrent(t); const v = videoRef.current; if (v) { try { v.currentTime = t; } catch { /* ignore */ } } }} className="w-full" disabled={!ready} />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => capture()} disabled={!ready}><Icon name="ImagePlus" size={16} /> Capture this frame</button>
                  <button type="button" className="btn btn-secondary" onClick={() => capture(0)} disabled={!ready}><Icon name="Play" size={15} /> First frame</button>
                  {duration > 1 && <button type="button" className="btn btn-secondary" onClick={() => capture(duration / 2)} disabled={!ready}><Icon name="Image" size={15} /> Middle frame</button>}
                </div>
              </div>
            </div>
            <div>
              <p className="label">Captured frame</p>
              <div className="grid min-h-[220px] place-items-center overflow-hidden rounded-2xl border border-slate-200 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:18px_18px]">
                {frameUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={frameUrl} alt={`Frame captured at ${formatDuration(frameAt * 1000)}`} className="block max-h-[320px] w-full object-contain" />
                ) : (
                  <div className="px-6 text-center">
                    <Icon name="ImageDown" size={28} className="mx-auto text-slate-300" />
                    <p className="mt-2 text-sm text-muted">Move the slider (or play the video) to choose a moment, then press “Capture this frame”.</p>
                  </div>
                )}
              </div>
              {frameUrl && frameSize && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button type="button" className="btn btn-primary" onClick={async () => { const res = await fetch(frameUrl); const blob = await res.blob(); downloadBlob(`${file.name.replace(/\.[^.]+$/, '')}-thumb-${Math.round(frameAt * 10) / 10}s.png`, blob); }}><Icon name="Download" size={15} /> Download PNG · {formatDuration(frameAt * 1000)}</button>
                  <span className="text-xs text-muted">{frameSize.w} × {frameSize.h} px · {formatBytes(frameSize.bytes)}</span>
                </div>
              )}
            </div>
          </div>
          {error && <Alert type="error">{error}</Alert>}
          <p className="text-xs text-muted">Frames are captured on a canvas in your browser at the video&apos;s full resolution. Only formats the browser can decode will play (MP4/H.264, WebM, and sometimes MOV). Nothing is uploaded.</p>
        </div>
      )}
    </div>
  );
}
