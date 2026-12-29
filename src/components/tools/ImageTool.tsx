'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ToolDef, ToolResult } from '@/lib/tools/types';
import { FieldsForm, initialValues, type FieldValues } from './Fields';
import { Alert, CopyButton, DropZone, ResultView, Spinner } from './ui';
import { downloadBlob, formatBytes } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

type OutFormat = 'image/jpeg' | 'image/png' | 'image/webp';

interface OutImage {
  blob: Blob;
  url: string;
  filename: string;
  width: number;
  height: number;
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser could not encode this image.'))), type, quality);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file could not be read as an image.'));
    img.src = url;
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [255, 255, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

function outMimeFrom(format: string, originalType: string): OutFormat {
  if (format === 'jpeg' || format === 'jpg') return 'image/jpeg';
  if (format === 'png') return 'image/png';
  if (format === 'webp') return 'image/webp';
  if (originalType === 'image/png') return 'image/png';
  if (originalType === 'image/webp') return 'image/webp';
  return 'image/jpeg';
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxWidth: number,
  fontWeight: number,
  fontFamily: string,
  fill: string,
  stroke?: string,
  strokeWidth = 0,
  align: CanvasTextAlign = 'center',
  maxLines = 4
): number {
  let size = 200;
  let lines: string[] = [];
  // Find the largest font size that fits in maxLines.
  for (; size >= 18; size -= 4) {
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    lines = wrapLines(ctx, text, maxWidth);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxWidth)) break;
  }
  ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  lines = lines.slice(0, maxLines);
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  lines.forEach((l, i) => {
    const ly = y + i * size * 1.12;
    if (stroke && strokeWidth > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(l, cx, ly);
    }
    ctx.fillStyle = fill;
    ctx.fillText(l, cx, ly);
  });
  return lines.length * size * 1.12;
}

const GRADIENTS: Record<string, [string, string, string]> = {
  blue: ['#1d4ed8', '#2563eb', '#38bdf8'],
  sunset: ['#f97316', '#ec4899', '#7c3aed'],
  neon: ['#0f172a', '#312e81', '#06b6d4'],
  light: ['#ffffff', '#eff6ff', '#dbeafe'],
  forest: ['#064e3b', '#059669', '#84cc16'],
  fresh: ['#0ea5e9', '#22d3ee', '#a7f3d0'],
};

export default function ImageTool({ tool }: { tool: ToolDef }) {
  const op = tool.op || tool.id;
  const fields = tool.fields || [];
  const [values, setValues] = useState<FieldValues>(() => initialValues(fields, tool.config?.format ? { format: tool.config.format } : {}));
  const [file, setFile] = useState<File | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [out, setOut] = useState<OutImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ToolResult | null>(null);
  const [picked, setPicked] = useState<{ hex: string; rgb: [number, number, number]; x: number; y: number } | null>(null);
  const [palette, setPalette] = useState<{ hex: string; pct: number }[]>([]);
  const pickCanvasRef = useRef<HTMLCanvasElement>(null);
  const { record } = useToolRuntime();

  const update = (key: string, value: string | number | boolean) => setValues((v) => ({ ...v, [key]: value }));

  const revokeOut = useCallback(() => {
    setOut((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    };
  }, [originalUrl]);

  const process = useCallback(
    async (source: HTMLImageElement, sourceFile: File, vals: FieldValues) => {
      const started = Date.now();
      setBusy(true);
      setError(null);
      setResult(null);
      try {
        setStage('Preparing image…');
        const iw = source.naturalWidth;
        const ih = source.naturalHeight;
        if (!iw || !ih) throw new Error('The image has no size.');
        const quality = clamp(Number(vals.quality ?? 90), 10, 100) / 100;
        let blob: Blob;
        let width = iw;
        let height = ih;
        let mime: OutFormat = 'image/png';
        let filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-${op}.png`;

        const drawBase = (w: number, h: number, bg?: string) => {
          const c = makeCanvas(w, h);
          const ctx = c.getContext('2d')!;
          if (bg) {
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, c.width, c.height);
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(source, 0, 0, c.width, c.height);
          return { c, ctx };
        };

        if (op === 'compress' || op === 'convert') {
          mime = outMimeFrom(op === 'convert' ? String(vals.format) : String(vals.format), sourceFile.type);
          const { c } = drawBase(iw, ih, mime === 'image/jpeg' ? '#ffffff' : undefined);
          setStage('Encoding image…');
          blob = await canvasToBlob(c, mime, quality);
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}.${EXT[mime]}`;
        } else if (op === 'resize') {
          let w = Math.round(Number(vals.width) || iw);
          let h = Math.round(Number(vals.height) || ih);
          if (vals.lock) h = Math.round(w / (iw / ih));
          w = clamp(w, 1, 12000);
          h = clamp(h, 1, 12000);
          mime = outMimeFrom(String(vals.format), sourceFile.type);
          const { c } = drawBase(w, h, mime === 'image/jpeg' ? '#ffffff' : undefined);
          setStage('Encoding resized image…');
          blob = await canvasToBlob(c, mime, quality);
          width = c.width;
          height = c.height;
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-${w}x${h}.${EXT[mime]}`;
        } else if (op === 'crop') {
          const [ra, rb] = String(vals.ratio || '1:1').split(':').map(Number);
          const aspect = ra && rb ? ra / rb : 1;
          const imgAspect = iw / ih;
          let cw: number;
          let ch: number;
          if (imgAspect > aspect) {
            ch = ih;
            cw = ch * aspect;
          } else {
            cw = iw;
            ch = cw / aspect;
          }
          const zoom = clamp(Number(vals.zoom ?? 100), 100, 300) / 100;
          cw /= zoom;
          ch /= zoom;
          const slackX = iw - cw;
          const slackY = ih - ch;
          const sx = clamp((slackX / 2) * (1 + clamp(Number(vals.offsetX ?? 0), -50, 50) / 50), 0, slackX);
          const sy = clamp((slackY / 2) * (1 + clamp(Number(vals.offsetY ?? 0), -50, 50) / 50), 0, slackY);
          const c = makeCanvas(cw, ch);
          const ctx = c.getContext('2d')!;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(source, sx, sy, cw, ch, 0, 0, c.width, c.height);
          blob = await canvasToBlob(c, 'image/png');
          width = c.width;
          height = c.height;
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-cropped.png`;
        } else if (op === 'remove-bg') {
          mime = 'image/png';
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-transparent.png`;
          const mode = String(vals.mode || 'ai');
          if (mode === 'ai') {
            setStage('Loading AI background model (first run may take a moment)…');
            const { removeBackground } = await import('@imgly/background-removal');
            blob = await removeBackground(sourceFile, {
              progress: (key: string, current: number, total: number) => {
                if (total > 0) {
                  const pct = Math.min(100, Math.round((current / total) * 100));
                  setStage(key.includes('fetch') ? `Downloading AI model… ${pct}%` : `Removing background… ${pct}%`);
                }
              },
            });
          } else {
            setStage('Detecting background…');
            const { c, ctx } = drawBase(iw, ih);
          // Limit analysis size for very large images to keep the browser responsive.
          const scale = Math.min(1, 1800 / Math.max(iw, ih));
          const aw = Math.round(iw * scale);
          const ah = Math.round(ih * scale);
          const work = makeCanvas(aw, ah);
          const wctx = work.getContext('2d', { willReadFrequently: true })!;
          wctx.drawImage(source, 0, 0, aw, ah);
          const imgData = wctx.getImageData(0, 0, aw, ah);
          const d = imgData.data;
          const tolerance = clamp(Number(vals.tolerance ?? 36), 2, 140);
          const samples: [number, number, number][] = [];
          const addSample = (x: number, y: number) => {
            const i = (y * aw + x) * 4;
            samples.push([d[i], d[i + 1], d[i + 2]]);
          };
          if (vals.from === 'top-left') addSample(0, 0);
          else {
            addSample(0, 0);
            addSample(aw - 1, 0);
            addSample(0, ah - 1);
            addSample(aw - 1, ah - 1);
          }
          const dist = (i: number, s: [number, number, number]) => {
            const dr = d[i] - s[0];
            const dg = d[i + 1] - s[1];
            const db = d[i + 2] - s[2];
            return Math.sqrt(dr * dr + dg * dg + db * db);
          };
          const near = (i: number) => samples.some((s) => dist(i, s) <= tolerance);
          const visited = new Uint8Array(aw * ah);
          const queue: number[] = [];
          const push = (x: number, y: number) => {
            const p = y * aw + x;
            if (visited[p]) return;
            if (near(p * 4)) {
              visited[p] = 1;
              queue.push(p);
            }
          };
          for (let x = 0; x < aw; x++) {
            push(x, 0);
            push(x, ah - 1);
          }
          for (let y = 0; y < ah; y++) {
            push(0, y);
            push(aw - 1, y);
          }
          let head = 0;
          while (head < queue.length) {
            const p = queue[head++];
            const x = p % aw;
            const y = (p - x) / aw;
            if (x > 0) push(x - 1, y);
            if (x < aw - 1) push(x + 1, y);
            if (y > 0) push(x, y - 1);
            if (y < ah - 1) push(x, y + 1);
          }
          for (let p = 0; p < aw * ah; p++) {
            if (visited[p]) d[p * 4 + 3] = 0;
          }
          if (vals.softEdge) {
            const toSoften: number[] = [];
            for (let y = 1; y < ah - 1; y++) {
              for (let x = 1; x < aw - 1; x++) {
                const p = y * aw + x;
                if (visited[p]) continue;
                if (visited[p - 1] || visited[p + 1] || visited[p - aw] || visited[p + aw]) {
                  if (near(p * 4 + 1)) toSoften.push(p);
                }
              }
            }
            for (const p of toSoften) d[p * 4 + 3] = 96;
          }
            wctx.putImageData(imgData, 0, 0);
            ctx.clearRect(0, 0, c.width, c.height);
            ctx.drawImage(work, 0, 0, c.width, c.height);
            blob = await canvasToBlob(c, 'image/png');
          }
        } else if (op === 'enhance') {
          const b = 1 + clamp(Number(vals.brightness ?? 0), -100, 100) / 100;
          const con = 1 + clamp(Number(vals.contrast ?? 0), -100, 100) / 100;
          const sat = 1 + clamp(Number(vals.saturation ?? 0), -100, 100) / 100;
          const scale = Math.min(1, 3000 / Math.max(iw, ih));
          const w = Math.round(iw * scale);
          const h = Math.round(ih * scale);
          const c = makeCanvas(w, h);
          const ctx = c.getContext('2d', { willReadFrequently: true })!;
          ctx.filter = `brightness(${b}) contrast(${con}) saturate(${sat})`;
          ctx.drawImage(source, 0, 0, w, h);
          ctx.filter = 'none';
          const amount = clamp(Number(vals.sharpen ?? 0), 0, 100) / 100;
          if (amount > 0) {
            setStage('Sharpening details…');
            const src = ctx.getImageData(0, 0, w, h);
            const data = src.data;
            const copy = new Uint8ClampedArray(data);
            const a = amount * 1.2;
            for (let y = 1; y < h - 1; y++) {
              for (let x = 1; x < w - 1; x++) {
                const i = (y * w + x) * 4;
                for (let ch = 0; ch < 3; ch++) {
                  const center = copy[i + ch];
                  const nb = (copy[i - 4 + ch] + copy[i + 4 + ch] + copy[i - w * 4 + ch] + copy[i + w * 4 + ch]) / 4;
                  data[i + ch] = clamp(center + a * (center - nb), 0, 255);
                }
              }
            }
            ctx.putImageData(src, 0, 0);
          }
          mime = 'image/jpeg';
          blob = await canvasToBlob(c, mime, 0.92);
          width = w;
          height = h;
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-enhanced.jpg`;
        } else if (op === 'blur') {
          const radius = clamp(Number(vals.radius ?? 8), 1, 50);
          const c = makeCanvas(iw, ih);
          const ctx = c.getContext('2d')!;
          ctx.filter = `blur(${radius}px)`;
          ctx.drawImage(source, -radius * 2, -radius * 2, iw + radius * 4, ih + radius * 4);
          ctx.filter = 'none';
          mime = 'image/png';
          blob = await canvasToBlob(c, mime);
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-blurred.png`;
        } else if (op === 'watermark') {
          const wmText = String(vals.text || '').trim();
          if (!wmText) throw new Error('Enter watermark text first.');
          const { c, ctx } = drawBase(iw, ih);
          const size = clamp(Number(vals.fontSize ?? 36), 10, 160) * Math.max(1, Math.min(iw, ih) / 900);
          const opacity = clamp(Number(vals.opacity ?? 55), 5, 100) / 100;
          const color = String(vals.color || '#ffffff');
          const rotation = (Number(vals.rotation ?? 0) * Math.PI) / 180;
          const pos = String(vals.position || 'bottom-right');
          ctx.font = `700 ${size}px system-ui, sans-serif`;
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          const draw = (x: number, y: number, alpha: number) => {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rotation);
            ctx.globalAlpha = alpha;
            ctx.shadowColor = 'rgba(0,0,0,0.35)';
            ctx.shadowBlur = size * 0.15;
            ctx.fillStyle = color;
            ctx.fillText(wmText, 0, 0);
            ctx.restore();
          };
          if (pos === 'tile') {
            ctx.save();
            ctx.rotate((-20 * Math.PI) / 180);
            const stepX = Math.max(ctx.measureText(wmText).width + size * 2, iw / 3);
            const stepY = size * 3.2;
            for (let y = -ih; y < ih * 1.6; y += stepY) {
              for (let x = -iw * 0.3; x < iw * 1.4; x += stepX) draw(x, y, opacity * 0.75);
            }
            ctx.restore();
          } else {
            const pad = size * 0.8;
            const tw = ctx.measureText(wmText).width;
            let x = iw - tw / 2 - pad;
            let y = ih - size - pad;
            if (pos.endsWith('left')) x = tw / 2 + pad;
            if (pos === 'center') {
              x = iw / 2;
              y = ih / 2;
            }
            if (pos.startsWith('top')) y = size + pad;
            draw(x, y, opacity);
          }
          mime = 'image/png';
          blob = await canvasToBlob(c, mime);
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-watermarked.png`;
        } else if (op === 'meme') {
          const { c, ctx } = drawBase(iw, ih);
          const fontSize = clamp(Number(vals.fontSize ?? 48), 16, 120) * Math.max(1, Math.min(iw, ih) / 800);
          const font = String(vals.font || 'Impact');
          const color = String(vals.color || '#ffffff');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.font = `${fontSize}px ${font}`;
          ctx.lineJoin = 'round';
          const pad = fontSize * 0.35;
          const drawMeme = (text: string, top: boolean) => {
            if (!text.trim()) return;
            const lines = wrapLines(ctx, text.toUpperCase(), iw - pad * 2).slice(0, 4);
            const lh = fontSize * 1.05;
            lines.forEach((line, i) => {
              const y = top ? pad + i * lh : ih - pad - (lines.length - i) * lh;
              ctx.strokeStyle = '#000000';
              ctx.lineWidth = Math.max(3, fontSize / 7);
              ctx.strokeText(line, iw / 2, y);
              ctx.fillStyle = color;
              ctx.fillText(line, iw / 2, y);
            });
          };
          drawMeme(String(vals.topText || ''), true);
          drawMeme(String(vals.bottomText || ''), false);
          mime = 'image/jpeg';
          blob = await canvasToBlob(c, mime, 0.92);
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-meme.jpg`;
        } else if (op === 'editor') {
          const rotate = ((Number(vals.rotate ?? 0) % 360) + 360) % 360;
          const swap = rotate === 90 || rotate === 270;
          const w = swap ? ih : iw;
          const h = swap ? iw : ih;
          const c = makeCanvas(w, h);
          const ctx = c.getContext('2d')!;
          const b = 1 + clamp(Number(vals.brightness ?? 0), -100, 100) / 100;
          const con = 1 + clamp(Number(vals.contrast ?? 0), -100, 100) / 100;
          const f = String(vals.filter || 'none');
          const filters: Record<string, string> = {
            none: '',
            grayscale: 'grayscale(1)',
            sepia: 'sepia(0.9)',
            invert: 'invert(1)',
            vintage: 'sepia(0.45) contrast(0.92) saturate(0.8) brightness(0.96)',
            cool: 'hue-rotate(190deg) saturate(0.85) brightness(1.03)',
            warm: 'sepia(0.25) saturate(1.25)',
          };
          ctx.filter = `brightness(${b}) contrast(${con}) ${filters[f] ?? ''}`.trim();
          ctx.translate(w / 2, h / 2);
          ctx.rotate((rotate * Math.PI) / 180);
          ctx.scale(vals.flipH ? -1 : 1, vals.flipV ? -1 : 1);
          ctx.drawImage(source, -iw / 2, -ih / 2);
          ctx.filter = 'none';
          mime = sourceFile.type === 'image/png' ? 'image/png' : 'image/jpeg';
          blob = await canvasToBlob(c, mime, 0.92);
          width = w;
          height = h;
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-edited.${EXT[mime]}`;
        } else if (op === 'pfp') {
          const size = clamp(Number(vals.size ?? 512), 64, 2048);
          const c = makeCanvas(size, size);
          const ctx = c.getContext('2d')!;
          ctx.fillStyle = String(vals.bgColor || '#ffffff');
          ctx.fillRect(0, 0, size, size);
          const border = clamp(Number(vals.borderWidth ?? 0), 0, 60) * (size / 512);
          const shape = String(vals.shape || 'circle');
          const inset = border;
          const dim = size - inset * 2;
          ctx.save();
          ctx.beginPath();
          if (shape === 'circle') ctx.arc(size / 2, size / 2, dim / 2, 0, Math.PI * 2);
          else if (shape === 'rounded') {
            const r = dim * 0.18;
            const x = inset;
            ctx.moveTo(x + r, inset);
            ctx.arcTo(x + dim, inset, x + dim, inset + dim, r);
            ctx.arcTo(x + dim, inset + dim, x, inset + dim, r);
            ctx.arcTo(x, inset + dim, x, inset, r);
            ctx.arcTo(x, inset, x + dim, inset, r);
            ctx.closePath();
          } else ctx.rect(inset, inset, dim, dim);
          ctx.clip();
          const s = Math.min(iw, ih);
          const sx = (iw - s) / 2;
          const sy = (ih - s) / 2;
          const br = 1 + clamp(Number(vals.brightness ?? 0), -60, 60) / 100;
          ctx.filter = `brightness(${br})`;
          ctx.drawImage(source, sx, sy, s, s, inset, inset, dim, dim);
          ctx.filter = 'none';
          ctx.restore();
          if (border > 0) {
            ctx.lineWidth = border;
            ctx.strokeStyle = String(vals.borderColor || '#2563EB');
            if (shape === 'circle') {
              ctx.beginPath();
              ctx.arc(size / 2, size / 2, (size - border) / 2, 0, Math.PI * 2);
              ctx.stroke();
            } else if (shape === 'rounded') {
              const r = (size - border) * 0.18;
              const x = border / 2;
              const d = size - border;
              ctx.beginPath();
              ctx.moveTo(x + r, x);
              ctx.arcTo(x + d, x, x + d, x + d, r);
              ctx.arcTo(x + d, x + d, x, x + d, r);
              ctx.arcTo(x, x + d, x, x, r);
              ctx.arcTo(x, x, x + d, x, r);
              ctx.closePath();
              ctx.stroke();
            } else ctx.strokeRect(border / 2, border / 2, size - border, size - border);
          }
          mime = 'image/png';
          blob = await canvasToBlob(c, mime);
          width = size;
          height = size;
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}-avatar.png`;
        } else if (op === 'post' || op === 'youtube-thumbnail') {
          const isThumb = op === 'youtube-thumbnail';
          let w = 1280;
          let h = 720;
          if (!isThumb) {
            const [fw, fh] = String(vals.format || '1080x1080').split('x').map(Number);
            w = fw || 1080;
            h = fh || 1080;
          }
          const template = String(vals.template || 'blue');
          const c = makeCanvas(w, h);
          const ctx = c.getContext('2d')!;
          const accent = String(vals.accent || '#ffffff');
          const title = String(vals.title || '').trim();
          const subtitle = String(vals.subtitle || '').trim();
          const lightText = template !== 'light';
          if ((template === 'photo') && img) {
            // photo background with dark overlay
            const s = Math.max(w / iw, h / ih);
            const dw = iw * s;
            const dh = ih * s;
            ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
            const grad = ctx.createLinearGradient(0, 0, w, h);
            grad.addColorStop(0, 'rgba(8,15,40,0.78)');
            grad.addColorStop(1, 'rgba(8,15,40,0.35)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
          } else {
            const [g1, g2, g3] = GRADIENTS[template] || GRADIENTS.blue;
            const grad = ctx.createLinearGradient(0, 0, w, h);
            grad.addColorStop(0, g1);
            grad.addColorStop(0.55, g2);
            grad.addColorStop(1, g3);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
            // Decorative shapes
            ctx.globalAlpha = template === 'light' ? 0.5 : 0.18;
            ctx.fillStyle = accent;
            ctx.beginPath();
            ctx.arc(w * 0.86, h * 0.16, Math.min(w, h) * 0.22, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(w * 0.08, h * 0.9, Math.min(w, h) * 0.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            // grid lines
            ctx.strokeStyle = lightText ? 'rgba(255,255,255,0.08)' : 'rgba(37,99,235,0.08)';
            ctx.lineWidth = 2;
            const step = Math.round(w / 16);
            for (let x = step; x < w; x += step) {
              ctx.beginPath();
              ctx.moveTo(x, 0);
              ctx.lineTo(x, h);
              ctx.stroke();
            }
            for (let y = step; y < h; y += step) {
              ctx.beginPath();
              ctx.moveTo(0, y);
              ctx.lineTo(w, y);
              ctx.stroke();
            }
          }
          const textColor = template === 'light' ? '#172554' : template === 'photo' ? '#ffffff' : accent;
          const subColor = template === 'light' ? '#475569' : 'rgba(255,255,255,0.85)';
          ctx.textAlign = isThumb ? 'left' : 'center';
          ctx.textBaseline = 'middle';
          const marginX = isThumb ? w * 0.07 : w * 0.1;
          const maxW = isThumb ? w * 0.72 : w - marginX * 2;
          if (isThumb) {
            // Accent bar on the left
            ctx.fillStyle = accent;
            ctx.fillRect(w * 0.035, h * 0.2, w * 0.012, h * 0.6);
            const bigSize = clamp(Number(vals.fontSize ?? 110), 50, 190) * (h / 720);
            ctx.font = `900 ${bigSize}px system-ui, sans-serif`;
            let lines = wrapLines(ctx, title.toUpperCase(), maxW).slice(0, 3);
            // shrink if more than 3 lines
            let size = bigSize;
            while (lines.length > 3 && size > 40) {
              size -= 8;
              ctx.font = `900 ${size}px system-ui, sans-serif`;
              lines = wrapLines(ctx, title.toUpperCase(), maxW).slice(0, 3);
            }
            const lh = size * 1.05;
            const totalH = lines.length * lh + (subtitle ? size * 0.55 : 0);
            let y = h / 2 - totalH / 2;
            ctx.lineJoin = 'round';
            lines.forEach((l) => {
              ctx.strokeStyle = 'rgba(0,0,0,0.45)';
              ctx.lineWidth = size * 0.09;
              ctx.strokeText(l, marginX, y + lh / 2);
              ctx.fillStyle = textColor;
              ctx.fillText(l, marginX, y + lh / 2);
              y += lh;
            });
            if (subtitle) {
              const subSize = Math.max(22, size * 0.34);
              ctx.font = `700 ${subSize}px system-ui, sans-serif`;
              ctx.fillStyle = subColor;
              ctx.fillText(subtitle, marginX, y + subSize * 0.7);
            }
          } else {
            const titleSize = clamp(w * 0.075, 40, 110);
            ctx.font = `800 ${titleSize}px Georgia, "Times New Roman", serif`;
            let lines = wrapLines(ctx, title, maxW).slice(0, 4);
            let size = titleSize;
            while (lines.length > 4 && size > 28) {
              size -= 6;
              ctx.font = `800 ${size}px Georgia, "Times New Roman", serif`;
              lines = wrapLines(ctx, title, maxW).slice(0, 4);
            }
            const lh = size * 1.15;
            const totalH = lines.length * lh;
            let y = h / 2 - totalH / 2 - (subtitle ? h * 0.04 : 0);
            lines.forEach((l) => {
              ctx.fillStyle = textColor;
              ctx.fillText(l, w / 2, y + lh / 2);
              y += lh;
            });
            // divider
            ctx.fillStyle = template === 'light' ? '#2563eb' : 'rgba(255,255,255,0.7)';
            ctx.fillRect(w / 2 - w * 0.04, y + h * 0.035, w * 0.08, Math.max(3, h * 0.005));
            if (subtitle) {
              const subSize = clamp(w * 0.028, 22, 40);
              ctx.font = `600 ${subSize}px system-ui, sans-serif`;
              ctx.fillStyle = subColor;
              ctx.fillText(subtitle, w / 2, y + h * 0.1);
            }
          }
          mime = 'image/jpeg';
          blob = await canvasToBlob(c, mime, 0.93);
          width = w;
          height = h;
          filename = isThumb ? 'youtube-thumbnail.jpg' : `social-post-${w}x${h}.jpg`;
        } else if (op === 'svg-to-png') {
          const scale = clamp(Number(vals.scale ?? 2), 0.5, 8);
          const w = Math.round(iw * scale);
          const h = Math.round(ih * scale);
          const c = makeCanvas(w, h);
          const ctx = c.getContext('2d')!;
          if (!vals.transparent) {
            ctx.fillStyle = String(vals.background || '#ffffff');
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(source, 0, 0, w, h);
          mime = 'image/png';
          blob = await canvasToBlob(c, mime);
          width = w;
          height = h;
          filename = `${sourceFile.name.replace(/\.[^.]+$/, '')}.png`;
        } else {
          throw new Error('Unsupported image operation.');
        }

        setStage('Saving result…');
        const url = URL.createObjectURL(blob);
        setOut((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return { blob, url, filename, width, height };
        });
        const savedPct = sourceFile.size > 0 ? ((sourceFile.size - blob.size) / sourceFile.size) * 100 : 0;
        const values_: NonNullable<ToolResult['values']> = [
          { label: 'Output dimensions', value: `${width} × ${height} px`, primary: true },
          { label: 'Output size', value: formatBytes(blob.size) },
          { label: 'Original size', value: formatBytes(sourceFile.size) },
        ];
        if (blob.size < sourceFile.size) values_.push({ label: 'Size reduced', value: `${savedPct.toFixed(1)}%` });
        else if (sourceFile.size > 0) values_.push({ label: 'Size change', value: `+${((blob.size - sourceFile.size) / sourceFile.size * 100).toFixed(1)}%` });
        setResult({
          values: values_,
          note: op === 'compress' && mime === 'image/png' ? 'PNG is lossless, so the quality slider does not change the size. Choose JPEG or WebP for smaller files.' : undefined,
        });
        record(`${filename} · ${formatBytes(blob.size)}`, 'success', Date.now() - started);
      } catch (err) {
        setError((err as Error).message || 'Image processing failed.');
        record('Image processing failed', 'failed', Date.now() - started);
      } finally {
        setBusy(false);
        setStage('');
      }
    },
    [op, record]
  );

  const onFiles = async (incoming: File[]) => {
    const f = incoming[0];
    if (!f) return;
    setError(null);
    setResult(null);
    setOut((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    setPicked(null);
    setPalette([]);
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    setFile(f);
    setImg(null);
    const url = URL.createObjectURL(f);
    setOriginalUrl(url);
    setBusy(true);
    setStage('Reading image…');
    try {
      if (op === 'heic-to-jpg') {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const mod: any = await import('heic2any');
          const heic2any = mod.default || mod;
          const converted = await heic2any({ blob: f, toType: 'image/jpeg', quality: clamp(Number(values.quality ?? 90), 50, 100) / 100 });
          const blob: Blob = Array.isArray(converted) ? converted[0] : converted;
          const imgEl = await loadImage(URL.createObjectURL(blob));
          setImg(imgEl);
          const outUrl = URL.createObjectURL(blob);
          const filename = `${f.name.replace(/\.[^.]+$/, '')}.jpg`;
          setOut({ blob, url: outUrl, filename, width: imgEl.naturalWidth, height: imgEl.naturalHeight });
          setResult({
            values: [
              { label: 'Converted to JPEG', value: `${imgEl.naturalWidth} × ${imgEl.naturalHeight} px`, primary: true },
              { label: 'Output size', value: formatBytes(blob.size) },
              { label: 'Original HEIC size', value: formatBytes(f.size) },
            ],
            note: 'Converted in your browser with heic2any (libheif compiled to WebAssembly). Nothing was uploaded.',
          });
          record(`${filename} · ${formatBytes(blob.size)}`, 'success');
        } catch (err) {
          setError(`Could not convert this HEIC file: ${(err as Error).message || 'unsupported format'}`);
        } finally {
          setBusy(false);
          setStage('');
        }
        return;
      }
      const imgEl = await loadImage(url);
      setImg(imgEl);
      if ((op as string) === 'color-picker') {
        // Preview and palette are drawn by the effect below once state updates.
        setBusy(false);
        setStage('');
        return;
      }
      await process(imgEl, f, values);
    } catch (err) {
      setError((err as Error).message || 'Could not read that image.');
      setBusy(false);
      setStage('');
    }
  };

  // Draw the color-picker preview and compute the dominant palette.
  useEffect(() => {
    if (op !== 'color-picker' || !img || !pickCanvasRef.current) return;
    const canvas = pickCanvasRef.current;
    const maxW = 720;
    const scale = Math.min(1, maxW / img.naturalWidth);
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
    const step = Math.max(1, Math.floor((w * h) / 60000));
    for (let p = 0; p < w * h; p += step) {
      const i = p * 4;
      if (data[i + 3] < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const cur = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
      cur.r += r;
      cur.g += g;
      cur.b += b;
      cur.n += 1;
      buckets.set(key, cur);
    }
    const total = Array.from(buckets.values()).reduce((s, b) => s + b.n, 0) || 1;
    const top = Array.from(buckets.values())
      .sort((a, b) => b.n - a.n)
      .slice(0, 8)
      .map((b) => ({ hex: rgbToHex(b.r / b.n, b.g / b.n, b.b / b.n), pct: (b.n / total) * 100 }));
    setPalette(top);
  }, [op, img]);

  const pickAt = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!img) return;
    const canvas = pickCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const d = ctx.getImageData(clamp(x, 0, canvas.width - 1), clamp(y, 0, canvas.height - 1), 1, 1).data;
    setPicked({ hex: rgbToHex(d[0], d[1], d[2]), rgb: [d[0], d[1], d[2]], x, y });
  };

  const reset = () => {
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    setOut((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    setFile(null);
    setImg(null);
    setOriginalUrl(null);
    setResult(null);
    setError(null);
    setPicked(null);
    setPalette([]);
    setBusy(false);
  };

  const applyAgain = () => {
    if (img && file) void process(img, file, values);
  };

  const isColorPicker = op === 'color-picker';
  const showFields = fields.length > 0 && !(op === 'heic-to-jpg');
  const paletteText = palette.map((p) => `${p.hex} (${p.pct.toFixed(1)}%)`).join('\n');
  const pickedHsl = picked ? rgbToHsl(picked.rgb[0], picked.rgb[1], picked.rgb[2]) : null;

  return (
    <div>
      <div className="card p-5 sm:p-6">
        {!file ? (
          <DropZone
            onFiles={onFiles}
            accept={tool.accept || 'image/*'}
            title="Drag & drop your image here"
            subtitle="or click to browse · JPG, PNG, WebP, GIF, HEIC, SVG"
            icon="Image"
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-brand-50/40 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand shadow-sm"><Icon name="Image" size={17} /></span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{file.name}</p>
                  <p className="text-xs text-muted">{formatBytes(file.size)}{img ? ` · ${img.naturalWidth} × ${img.naturalHeight} px` : ''}</p>
                </div>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={reset}><Icon name="Trash2" size={14} /> Remove</button>
            </div>

            {isColorPicker && img ? (
              <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
                <div>
                  <p className="label">Click any pixel to pick its color</p>
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:20px_20px]">
                    <canvas ref={pickCanvasRef} onClick={pickAt} className="block h-auto w-full cursor-crosshair" aria-label="Image color picker canvas" />
                  </div>
                </div>
                <div className="space-y-4">
                  {picked ? (
                    <div className="rounded-2xl border border-blue-100 bg-brand-50/40 p-4">
                      <div className="flex items-center gap-3">
                        <span className="h-16 w-16 shrink-0 rounded-2xl border border-white shadow" style={{ background: picked.hex }} />
                        <div>
                          <p className="font-mono text-lg font-bold text-ink">{picked.hex.toUpperCase()}</p>
                          <p className="text-xs text-muted">RGB {picked.rgb.join(', ')}</p>
                          {pickedHsl && <p className="text-xs text-muted">HSL {pickedHsl[0]}°, {pickedHsl[1]}%, {pickedHsl[2]}%</p>}
                        </div>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <CopyButton text={picked.hex.toUpperCase()} label="Copy HEX" />
                        <CopyButton text={`rgb(${picked.rgb.join(', ')})`} label="Copy RGB" />
                      </div>
                    </div>
                  ) : (
                    <Alert type="info">Click on the image to pick a color. HEX, RGB and HSL values appear here.</Alert>
                  )}
                  <div>
                    <p className="label">Main colors in this image</p>
                    <div className="grid grid-cols-4 gap-2">
                      {palette.map((p) => (
                        <button key={p.hex} type="button" onClick={() => setPicked({ hex: p.hex, rgb: hexToRgb(p.hex), x: -1, y: -1 })} className="group text-left" title={`Copy ${p.hex}`}>
                          <span className="block h-14 w-full rounded-xl border border-white shadow transition-transform group-hover:-translate-y-0.5" style={{ background: p.hex }} />
                          <span className="mt-1 block truncate font-mono text-[10px] font-semibold text-slate-600">{p.hex}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {palette.length > 0 && (
                    <ResultView
                      result={{
                        values: [{ label: 'Colors extracted', value: String(palette.length), primary: true }],
                        text: paletteText,
                        textLabel: 'Palette',
                        download: { filename: `${file.name.replace(/\.[^.]+$/, '')}-palette.txt`, content: paletteText, mime: 'text/plain' },
                      }}
                    />
                  )}
                </div>
              </div>
            ) : (
              <>
                {showFields && (
                  <FieldsForm fields={fields} values={values} onChange={update} disabled={busy} idPrefix="img" />
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className="btn btn-primary" onClick={applyAgain} disabled={busy || !img}>
                    {busy ? <Spinner /> : <Icon name="Wand2" size={16} />} {busy ? 'Processing…' : 'Apply settings'}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}><Icon name="RotateCcw" size={15} /> Reset</button>
                  <span className="text-xs text-muted">Processed locally in your browser — your image is never uploaded.</span>
                </div>

                {busy && (
                  <div className="relative overflow-hidden rounded-2xl border border-violet-100 bg-violet-50/40 p-5" role="status" aria-live="polite">
                    <div className="flex items-center gap-3">
                      <span className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-white text-violet-500 shadow-sm">
                        <Icon name="Image" size={20} />
                        <span className="scan-overlay top-0" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-ink">{stage || 'Working…'}</p>
                        <p className="text-xs text-muted">Scanning and transforming your image on this device</p>
                      </div>
                      <Spinner className="ml-auto text-violet-500" />
                    </div>
                    <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(139,92,246,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(139,92,246,0.07)_1px,transparent_1px)] bg-[length:22px_22px]" />
                  </div>
                )}
                {error && <Alert type="error">{error}</Alert>}

                {originalUrl && out && !isColorPicker && (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Before · {formatBytes(file.size)}</p>
                      <div className="grid place-items-center overflow-hidden rounded-xl bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:18px_18px]" style={{ minHeight: 180 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={originalUrl} alt="Original" className="max-h-[360px] w-auto max-w-full object-contain" />
                      </div>
                    </div>
                    <div className="rounded-2xl border border-blue-200 bg-gradient-to-b from-brand-50/50 to-white p-3">
                      <p className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-brand">
                        <span>After · {formatBytes(out.blob.size)}</span>
                        {out.blob.size < file.size && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">−{(((file.size - out.blob.size) / file.size) * 100).toFixed(1)}%</span>}
                      </p>
                      <div className="grid place-items-center overflow-hidden rounded-xl bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:18px_18px]" style={{ minHeight: 180 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={out.url} alt="Result" className="max-h-[360px] w-auto max-w-full object-contain" />
                      </div>
                    </div>
                  </div>
                )}
                {originalUrl && out && (
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" className="btn btn-primary" onClick={() => downloadBlob(out.filename, out.blob)}>
                      <Icon name="Download" size={16} /> Download {out.filename.split('.').pop()?.toUpperCase()} · {formatBytes(out.blob.size)}
                    </button>
                    <span className="text-xs text-muted">{out.width} × {out.height} px</span>
                  </div>
                )}
              </>
            )}
          </div>
        )}
        {error && !file && <div className="mt-4"><Alert type="error">{error}</Alert></div>}
      </div>

      {result && !isColorPicker && <ResultView result={result} outputLabel={tool.name} />}
    </div>
  );
}
