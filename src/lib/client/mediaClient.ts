import type { FieldValues } from '@/components/tools/Fields';
import type { ClientProcessResult } from './pdfClient';

const MEDIA_OPS = new Set([
  'media:video-compress',
  'media:video-trim',
  'media:video-to-mp3',
  'media:video-to-gif',
  'media:audio-convert',
  'media:audio-trim',
  'media:audio-merge',
]);

export function canRunMediaInBrowser(op: string): boolean {
  return MEDIA_OPS.has(op);
}

function baseName(name: string): string {
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name).replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'media';
}

function extOf(name: string, fallback = 'mp4'): string {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  return ext || fallback;
}

function parseTimeToSeconds(raw: string, label: string): number | null {
  const s = (raw || '').trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const parts = s.split(':').map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) {
    throw new Error(`Invalid ${label} "${raw}". Use seconds (e.g. 12.5) or MM:SS.`);
  }
  if (parts.length === 2) return Number(parts[0]) * 60 + Number(parts[1]);
  return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let ffmpegInstance: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let ffmpegLoadPromise: Promise<any> | null = null;

async function getBrowserFfmpeg(onStage?: (s: string) => void) {
  if (ffmpegInstance) return ffmpegInstance;
  if (!ffmpegLoadPromise) {
    ffmpegLoadPromise = (async () => {
      onStage?.('Loading FFmpeg WebAssembly engine (first run may take ~15s)…');
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const { toBlobURL } = await import('@ffmpeg/util');
      const ffmpeg = new FFmpeg();
      const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      ffmpegInstance = ffmpeg;
      return ffmpeg;
    })().catch((err) => {
      ffmpegLoadPromise = null;
      throw err;
    });
  }
  return ffmpegLoadPromise;
}

const AUDIO_FORMATS: Record<string, { ext: string; mime: string; args: (bitrate: string) => string[] }> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', args: (b) => ['-c:a', 'libmp3lame', '-b:a', `${b}k`] },
  wav: { ext: 'wav', mime: 'audio/wav', args: () => ['-c:a', 'pcm_s16le'] },
  ogg: { ext: 'ogg', mime: 'audio/ogg', args: (b) => ['-c:a', 'libvorbis', '-b:a', `${b}k`] },
  m4a: { ext: 'm4a', mime: 'audio/mp4', args: (b) => ['-c:a', 'aac', '-b:a', `${b}k`] },
  flac: { ext: 'flac', mime: 'audio/flac', args: () => ['-c:a', 'flac'] },
};

export async function runMediaBrowserProcessor(
  op: string,
  files: File[],
  values: FieldValues,
  onStage?: (s: string) => void
): Promise<ClientProcessResult> {
  const started = Date.now();
  const inputBytes = files.reduce((s, f) => s + f.size, 0);
  const opt = (k: string, fallback = '') => (values[k] === undefined || values[k] === null ? fallback : String(values[k]));

  const ffmpeg = await getBrowserFfmpeg(onStage);
  const { fetchFile } = await import('@ffmpeg/util');

  const onProgress = ({ progress }: { progress: number }) => {
    if (Number.isFinite(progress) && progress >= 0) {
      const pct = Math.min(100, Math.round(progress * 100));
      onStage?.(`Processing media in browser… ${pct}%`);
    }
  };
  ffmpeg.on('progress', onProgress);

  const written: string[] = [];
  const writeInput = async (f: File, idx: number) => {
    const name = `in_${idx}.${extOf(f.name)}`;
    await ffmpeg.writeFile(name, await fetchFile(f));
    written.push(name);
    return name;
  };
  const cleanup = async (outName: string) => {
    for (const n of [...written, outName]) {
      try {
        await ffmpeg.deleteFile(n);
      } catch {
        // ignore
      }
    }
  };

  try {
    onStage?.('Processing media in browser…');

    if (op === 'media:video-compress') {
      const file = files[0];
      if (!file) throw new Error('Please upload a video file.');
      const inp = await writeInput(file, 0);
      const out = 'out.mp4';
      const crf = opt('quality') === 'high' ? '23' : opt('quality') === 'small' ? '32' : '28';
      const scale = opt('scale', 'original');
      const args = ['-i', inp, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', crf, '-pix_fmt', 'yuv420p'];
      if (scale !== 'original') args.push('-vf', `scale=-2:min(${Number(scale)},ih)`);
      args.push('-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out);
      const code = await ffmpeg.exec(args);
      if (code !== 0) throw new Error('FFmpeg failed to compress this video.');
      const data = await ffmpeg.readFile(out);
      const blob = new Blob([data], { type: 'video/mp4' });
      await cleanup(out);
      const saved = file.size - blob.size;
      return {
        blob,
        filename: `${baseName(file.name)}-compressed.mp4`,
        mime: 'video/mp4',
        size: blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { beforeBytes: file.size, afterBytes: blob.size, crf: Number(crf), scale },
        note: saved > 0 ? `Saved ${(saved / 1024 / 1024).toFixed(2)} MB (${((saved / file.size) * 100).toFixed(1)}%) with H.264 CRF ${crf}.` : `Compressed with H.264 CRF ${crf}.`,
      };
    }

    if (op === 'media:video-trim') {
      const file = files[0];
      if (!file) throw new Error('Please upload a video file.');
      const start = parseTimeToSeconds(opt('start', '0'), 'start time') ?? 0;
      const end = parseTimeToSeconds(opt('end', ''), 'end time');
      if (start < 0) throw new Error('Start time cannot be negative.');
      if (end !== null && end <= start) throw new Error('End time must be after the start time.');
      const inp = await writeInput(file, 0);
      const out = 'out.mp4';
      const args = ['-i', inp, '-ss', String(start)];
      if (end !== null) args.push('-to', String(end));
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
      const code = await ffmpeg.exec(args);
      if (code !== 0) throw new Error('FFmpeg failed to trim this video.');
      const data = await ffmpeg.readFile(out);
      const blob = new Blob([data], { type: 'video/mp4' });
      await cleanup(out);
      return {
        blob,
        filename: `${baseName(file.name)}-trimmed.mp4`,
        mime: 'video/mp4',
        size: blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { start, end: end ?? 'end' },
        note: `Trimmed from ${start}s to ${end !== null ? `${end}s` : 'the end'}.`,
      };
    }

    if (op === 'media:video-to-mp3') {
      const file = files[0];
      if (!file) throw new Error('Please upload a video file.');
      const bitrate = ['128', '192', '320'].includes(opt('bitrate')) ? opt('bitrate') : '192';
      const inp = await writeInput(file, 0);
      const out = 'out.mp3';
      const code = await ffmpeg.exec(['-i', inp, '-vn', '-c:a', 'libmp3lame', '-b:a', `${bitrate}k`, out]);
      if (code !== 0) throw new Error('Could not extract audio from this video.');
      const data = await ffmpeg.readFile(out);
      const blob = new Blob([data], { type: 'audio/mpeg' });
      await cleanup(out);
      return {
        blob,
        filename: `${baseName(file.name)}.mp3`,
        mime: 'audio/mpeg',
        size: blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { bitrate: Number(bitrate) },
        note: `Extracted audio as MP3 at ${bitrate} kbps.`,
      };
    }

    if (op === 'media:video-to-gif') {
      const file = files[0];
      if (!file) throw new Error('Please upload a video file.');
      const start = parseTimeToSeconds(opt('start', '0'), 'start time') ?? 0;
      const duration = Math.min(15, Math.max(0.5, Number(opt('duration', '5')) || 5));
      const fps = [10, 12, 15, 24].includes(Number(opt('fps'))) ? Number(opt('fps')) : 12;
      const width = [320, 480, 640].includes(Number(opt('width'))) ? Number(opt('width')) : 480;
      const inp = await writeInput(file, 0);
      const out = 'out.gif';
      const filter = `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=192[p];[s1][p]paletteuse=dither=bayer`;
      const code = await ffmpeg.exec(['-ss', String(start), '-t', String(duration), '-i', inp, '-vf', filter, '-loop', '0', out]);
      if (code !== 0) throw new Error('Could not create GIF from this video.');
      const data = await ffmpeg.readFile(out);
      const blob = new Blob([data], { type: 'image/gif' });
      await cleanup(out);
      return {
        blob,
        filename: `${baseName(file.name)}.gif`,
        mime: 'image/gif',
        size: blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { start, duration, fps, width },
        note: `Created a ${duration}s GIF at ${fps} fps, ${width}px wide.`,
      };
    }

    if (op === 'media:audio-convert') {
      const file = files[0];
      if (!file) throw new Error('Please upload an audio file.');
      const format = opt('format', 'mp3') in AUDIO_FORMATS ? opt('format', 'mp3') : 'mp3';
      const bitrate = ['128', '192', '320'].includes(opt('bitrate')) ? opt('bitrate') : '192';
      const spec = AUDIO_FORMATS[format];
      const inp = await writeInput(file, 0);
      const out = `out.${spec.ext}`;
      const code = await ffmpeg.exec(['-i', inp, '-vn', ...spec.args(bitrate), out]);
      if (code !== 0) throw new Error(`Could not convert audio to ${format.toUpperCase()}.`);
      const data = await ffmpeg.readFile(out);
      const blob = new Blob([data], { type: spec.mime });
      await cleanup(out);
      return {
        blob,
        filename: `${baseName(file.name)}.${spec.ext}`,
        mime: spec.mime,
        size: blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { format, bitrate: Number(bitrate) },
        note: `Converted to ${format.toUpperCase()}.`,
      };
    }

    if (op === 'media:audio-trim') {
      const file = files[0];
      if (!file) throw new Error('Please upload an audio file.');
      const start = parseTimeToSeconds(opt('start', '0'), 'start time') ?? 0;
      const end = parseTimeToSeconds(opt('end', ''), 'end time');
      const format = opt('format') === 'wav' ? 'wav' : 'mp3';
      if (start < 0) throw new Error('Start time cannot be negative.');
      if (end !== null && end <= start) throw new Error('End time must be after the start time.');
      const inp = await writeInput(file, 0);
      const out = `out.${format}`;
      const args = ['-i', inp, '-ss', String(start)];
      if (end !== null) args.push('-to', String(end));
      args.push('-vn', ...(format === 'wav' ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'libmp3lame', '-b:a', '192k']), out);
      const code = await ffmpeg.exec(args);
      if (code !== 0) throw new Error('Could not trim this audio file.');
      const data = await ffmpeg.readFile(out);
      const blob = new Blob([data], { type: format === 'wav' ? 'audio/wav' : 'audio/mpeg' });
      await cleanup(out);
      return {
        blob,
        filename: `${baseName(file.name)}-clip.${format}`,
        mime: format === 'wav' ? 'audio/wav' : 'audio/mpeg',
        size: blob.size,
        inputBytes,
        durationMs: Date.now() - started,
        meta: { start, end: end ?? 'end' },
        note: `Cut from ${start}s to ${end !== null ? `${end}s` : 'the end'}.`,
      };
    }

    // media:audio-merge
    if (files.length < 2) throw new Error('Upload at least two audio files to merge.');
    const inputs: string[] = [];
    for (let i = 0; i < files.length; i++) inputs.push(await writeInput(files[i], i));
    const args: string[] = [];
    for (const inp of inputs) args.push('-i', inp);
    const filter = `${inputs.map((_, i) => `[${i}:a]`).join('')}concat=n=${inputs.length}:v=0:a=1[out]`;
    const out = 'merged.mp3';
    const bitrate = ['128', '192', '320'].includes(opt('bitrate')) ? opt('bitrate') : '192';
    const code = await ffmpeg.exec([...args, '-filter_complex', filter, '-map', '[out]', '-c:a', 'libmp3lame', '-b:a', `${bitrate}k`, out]);
    if (code !== 0) throw new Error('Could not merge these audio files.');
    const data = await ffmpeg.readFile(out);
    const blob = new Blob([data], { type: 'audio/mpeg' });
    await cleanup(out);
    return {
      blob,
      filename: 'merged-audio.mp3',
      mime: 'audio/mpeg',
      size: blob.size,
      inputBytes,
      durationMs: Date.now() - started,
      meta: { files: files.length },
      note: `Merged ${files.length} audio files in upload order.`,
    };
  } finally {
    ffmpeg.off('progress', onProgress);
  }
}
