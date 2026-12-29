import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ApiError } from '../api';
import { type Processor, type ProcessorFile, baseName, runCommand, parseTimeToSeconds } from './pdf';

function ffmpegPath(): string {
  return process.env.FFMPEG_PATH || 'ffmpeg';
}
function ffprobePath(): string {
  return process.env.FFPROBE_PATH || 'ffprobe';
}

const MIME_BY_EXT: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  gif: 'image/gif',
};

function extOf(name: string): string {
  return (name.split('.').pop() || '').toLowerCase();
}

function requireFile(files: ProcessorFile[], index = 0, label = 'a file'): ProcessorFile {
  const f = files[index];
  if (!f) throw new ApiError(`Please upload ${label}.`, 400, 'missing_file');
  return f;
}

async function withWorkDir<T>(files: ProcessorFile[], fn: (dir: string, inputs: string[]) => Promise<T>): Promise<T> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ux-media-'));
  try {
    const inputs = files.map((f, i) => {
      const ext = extOf(f.name) || 'bin';
      const p = path.join(dir, `input-${i}.${ext}`);
      fs.writeFileSync(p, f.buffer);
      return p;
    });
    return await fn(dir, inputs);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function ffmpeg(args: string[], timeoutMs = 240000): Promise<void> {
  const res = await runCommand(ffmpegPath(), ['-hide_banner', '-loglevel', 'error', '-y', ...args], { timeoutMs });
  if (res.code !== 0) {
    const msg = (res.stderr || '').trim().split('\n').slice(-3).join(' ').slice(0, 400) || 'FFmpeg failed';
    throw new ApiError(`Media processing failed: ${msg}`, 422, 'ffmpeg_error');
  }
}

async function probeDuration(filePath: string): Promise<number | null> {
  try {
    const res = await runCommand(ffprobePath(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath], { timeoutMs: 20000 });
    if (res.code === 0) {
      const d = parseFloat(res.stdout.trim());
      return Number.isFinite(d) ? d : null;
    }
  } catch {
    // ignore
  }
  return null;
}

async function probeInfo(filePath: string): Promise<{ duration: number | null; hasVideo: boolean; hasAudio: boolean }> {
  try {
    const res = await runCommand(
      ffprobePath(),
      ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', filePath],
      { timeoutMs: 20000 }
    );
    const data = JSON.parse(res.stdout || '{}');
    const streams: { codec_type?: string }[] = data.streams || [];
    const duration = Number(data.format?.duration);
    return {
      duration: Number.isFinite(duration) ? duration : null,
      hasVideo: streams.some((s) => s.codec_type === 'video'),
      hasAudio: streams.some((s) => s.codec_type === 'audio'),
    };
  } catch {
    return { duration: null, hasVideo: false, hasAudio: false };
  }
}

const videoCompress: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a video file');
  const crf = options.quality === 'high' ? '23' : options.quality === 'small' ? '32' : '28';
  const scale = options.scale || 'original';
  return withWorkDir([file], async (dir, [inp]) => {
    const out = path.join(dir, 'out.mp4');
    const args = ['-i', inp, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', crf, '-pix_fmt', 'yuv420p'];
    if (scale !== 'original') args.push('-vf', `scale=-2:min(${Number(scale)},ih)`);
    args.push('-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out);
    await ffmpeg(args);
    const buf = fs.readFileSync(out);
    const info = await probeInfo(inp);
    const saved = file.buffer.length - buf.length;
    return {
      buffer: buf,
      filename: `${baseName(file.name)}-compressed.mp4`,
      mime: 'video/mp4',
      meta: { beforeBytes: file.buffer.length, afterBytes: buf.length, crf: Number(crf), scale, duration: info.duration },
      note: saved > 0 ? `Saved ${(saved / 1024 / 1024).toFixed(2)} MB (${((saved / file.buffer.length) * 100).toFixed(1)}%) with H.264 CRF ${crf}.` : `The compressed file is ${(Math.abs(saved) / 1024).toFixed(0)} KB larger than the original because the source was already efficient. Try a lower quality setting.`,
    };
  });
};

const videoTrim: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a video file');
  const start = parseTimeToSeconds(options.start || '0', 'start time') ?? 0;
  const end = parseTimeToSeconds(options.end || '', 'end time');
  if (start < 0) throw new ApiError('Start time cannot be negative.', 400, 'invalid_time');
  return withWorkDir([file], async (dir, [inp]) => {
    const duration = await probeDuration(inp);
    if (duration !== null && start >= duration) throw new ApiError(`Start time (${start}s) is beyond the video length (${duration.toFixed(1)}s).`, 400, 'invalid_time');
    if (end !== null && end <= start) throw new ApiError('End time must be after the start time.', 400, 'invalid_time');
    if (end !== null && duration !== null && end > duration + 0.5) throw new ApiError(`End time (${end}s) is beyond the video length (${duration.toFixed(1)}s).`, 400, 'invalid_time');
    const out = path.join(dir, 'out.mp4');
    const args = ['-i', inp, '-ss', String(start)];
    if (end !== null) args.push('-to', String(end));
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
    await ffmpeg(args);
    const buf = fs.readFileSync(out);
    const newDuration = await probeDuration(out);
    return {
      buffer: buf,
      filename: `${baseName(file.name)}-trimmed.mp4`,
      mime: 'video/mp4',
      meta: { start, end: end ?? duration, duration: newDuration },
      note: `Trimmed from ${start}s to ${end !== null ? end + 's' : 'the end'}${newDuration ? ` (${newDuration.toFixed(1)}s clip)` : ''}.`,
    };
  });
};

const videoToMp3: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a video file');
  const bitrate = ['128', '192', '320'].includes(options.bitrate || '') ? options.bitrate! : '192';
  return withWorkDir([file], async (dir, [inp]) => {
    const info = await probeInfo(inp);
    if (info.hasAudio === false) throw new ApiError('This video has no audio track.', 422, 'no_audio');
    const out = path.join(dir, 'out.mp3');
    await ffmpeg(['-i', inp, '-vn', '-c:a', 'libmp3lame', '-b:a', `${bitrate}k`, out]);
    const buf = fs.readFileSync(out);
    return {
      buffer: buf,
      filename: `${baseName(file.name)}.mp3`,
      mime: 'audio/mpeg',
      meta: { bitrate: Number(bitrate), duration: info.duration },
      note: `Extracted audio as MP3 at ${bitrate} kbps${info.duration ? ` (${info.duration.toFixed(1)} seconds)` : ''}.`,
    };
  });
};

const videoToGif: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'a video file');
  const start = parseTimeToSeconds(options.start || '0', 'start time') ?? 0;
  const duration = Math.min(15, Math.max(0.5, Number(options.duration) || 5));
  const fps = [10, 12, 15, 24].includes(Number(options.fps)) ? Number(options.fps) : 12;
  const width = [320, 480, 640].includes(Number(options.width)) ? Number(options.width) : 480;
  return withWorkDir([file], async (dir, [inp]) => {
    const total = await probeDuration(inp);
    if (total !== null && start >= total) throw new ApiError(`Start time (${start}s) is beyond the video length (${total.toFixed(1)}s).`, 400, 'invalid_time');
    const out = path.join(dir, 'out.gif');
    const filter = `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=192[p];[s1][p]paletteuse=dither=bayer`;
    await ffmpeg(['-ss', String(start), '-t', String(duration), '-i', inp, '-vf', filter, '-loop', '0', out], 180000);
    const buf = fs.readFileSync(out);
    return {
      buffer: buf,
      filename: `${baseName(file.name)}.gif`,
      mime: 'image/gif',
      meta: { start, duration, fps, width, bytes: buf.length },
      note: `Created a ${duration}s GIF at ${fps} fps, ${width}px wide (${(buf.length / 1024).toFixed(0)} KB).`,
    };
  });
};

const AUDIO_FORMATS: Record<string, { ext: string; mime: string; args: (bitrate: string) => string[] }> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', args: (b) => ['-c:a', 'libmp3lame', '-b:a', `${b}k`] },
  wav: { ext: 'wav', mime: 'audio/wav', args: () => ['-c:a', 'pcm_s16le'] },
  ogg: { ext: 'ogg', mime: 'audio/ogg', args: (b) => ['-c:a', 'libvorbis', '-b:a', `${Math.min(320, Number(b) + 0)}k`] },
  m4a: { ext: 'm4a', mime: 'audio/mp4', args: (b) => ['-c:a', 'aac', '-b:a', `${b}k`] },
  flac: { ext: 'flac', mime: 'audio/flac', args: () => ['-c:a', 'flac'] },
};

const audioConvert: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'an audio file');
  const format = options.format && options.format in AUDIO_FORMATS ? options.format : 'mp3';
  const bitrate = ['128', '192', '320'].includes(options.bitrate || '') ? options.bitrate! : '192';
  const spec = AUDIO_FORMATS[format];
  return withWorkDir([file], async (dir, [inp]) => {
    const info = await probeInfo(inp);
    if (info.hasAudio === false && info.hasVideo === false) throw new ApiError('Could not read an audio stream from this file.', 422, 'invalid_audio');
    const out = path.join(dir, `out.${spec.ext}`);
    await ffmpeg(['-i', inp, '-vn', ...spec.args(bitrate), out]);
    const buf = fs.readFileSync(out);
    return {
      buffer: buf,
      filename: `${baseName(file.name)}.${spec.ext}`,
      mime: spec.mime,
      meta: { format, bitrate: Number(bitrate), duration: info.duration, bytes: buf.length },
      note: `Converted to ${format.toUpperCase()}${['mp3', 'ogg', 'm4a'].includes(format) ? ` at ${bitrate} kbps` : ''}${info.duration ? ` (${info.duration.toFixed(1)} seconds)` : ''}.`,
    };
  });
};

const audioTrim: Processor = async (files, options) => {
  const file = requireFile(files, 0, 'an audio file');
  const start = parseTimeToSeconds(options.start || '0', 'start time') ?? 0;
  const end = parseTimeToSeconds(options.end || '', 'end time');
  const format = options.format === 'wav' ? 'wav' : 'mp3';
  if (start < 0) throw new ApiError('Start time cannot be negative.', 400, 'invalid_time');
  return withWorkDir([file], async (dir, [inp]) => {
    const duration = await probeDuration(inp);
    if (duration !== null && start >= duration) throw new ApiError(`Start time (${start}s) is beyond the audio length (${duration.toFixed(1)}s).`, 400, 'invalid_time');
    if (end !== null && end <= start) throw new ApiError('End time must be after the start time.', 400, 'invalid_time');
    if (end !== null && duration !== null && end > duration + 0.5) throw new ApiError(`End time (${end}s) is beyond the audio length (${duration.toFixed(1)}s).`, 400, 'invalid_time');
    const out = path.join(dir, `out.${format}`);
    const args = ['-i', inp, '-ss', String(start)];
    if (end !== null) args.push('-to', String(end));
    args.push('-vn', ...(format === 'wav' ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'libmp3lame', '-b:a', '192k']), out);
    await ffmpeg(args);
    const buf = fs.readFileSync(out);
    const newDuration = await probeDuration(out);
    return {
      buffer: buf,
      filename: `${baseName(file.name)}-clip.${format}`,
      mime: format === 'wav' ? 'audio/wav' : 'audio/mpeg',
      meta: { start, end: end ?? duration, duration: newDuration, bytes: buf.length },
      note: `Cut from ${start}s to ${end !== null ? end + 's' : 'the end'}${newDuration ? ` (${newDuration.toFixed(1)}s clip)` : ''}.`,
    };
  });
};

const audioMerge: Processor = async (files, options) => {
  if (files.length < 2) throw new ApiError('Upload at least two audio files to merge.', 400, 'missing_file');
  return withWorkDir(files, async (dir, inputs) => {
    const args: string[] = [];
    for (const inp of inputs) args.push('-i', inp);
    const filter = `${inputs.map((_, i) => `[${i}:a]`).join('')}concat=n=${inputs.length}:v=0:a=1[out]`;
    const out = path.join(dir, 'merged.mp3');
    const bitrate = ['128', '192', '320'].includes(options.bitrate || '') ? options.bitrate! : '192';
    await ffmpeg([...args, '-filter_complex', filter, '-map', '[out]', '-c:a', 'libmp3lame', '-b:a', `${bitrate}k`, out]);
    const buf = fs.readFileSync(out);
    const duration = await probeDuration(out);
    return {
      buffer: buf,
      filename: 'merged-audio.mp3',
      mime: 'audio/mpeg',
      meta: { files: files.length, duration, bytes: buf.length },
      note: `Merged ${files.length} files in upload order${duration ? ` (${duration.toFixed(1)} seconds total)` : ''}.`,
    };
  });
};

export const MEDIA_OPS: Record<string, Processor> = {
  'media:video-compress': videoCompress,
  'media:video-trim': videoTrim,
  'media:video-to-mp3': videoToMp3,
  'media:video-to-gif': videoToGif,
  'media:audio-convert': audioConvert,
  'media:audio-trim': audioTrim,
  'media:audio-merge': audioMerge,
};
