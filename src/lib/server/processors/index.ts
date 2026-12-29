import { ApiError } from '../api';
import { type Processor, type ProcessorFile, type ProcessorResult } from './pdf';
import { PDF_OPS } from './pdfops';
import { MEDIA_OPS } from './media';
import { OFFICE_OPS } from './office';
import { buildOutline } from '@/lib/tools/writing';

/** Build a real PowerPoint file from the presentation outline. */
const presentation: Processor = async (_files, options) => {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const topic = (options.topic || '').trim();
  if (!topic) throw new ApiError('Enter a presentation topic.', 400, 'missing_topic');
  const { title, slides } = buildOutline(options);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'UTILITYX';
  pptx.title = title;
  const blue = '2563EB';
  const dark = '172554';
  const slate = '64748B';
  // Title slide
  const first = pptx.addSlide();
  first.background = { color: 'F7FAFF' };
  first.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.35, h: 5.63, fill: { color: blue } });
  first.addText(title, { x: 0.8, y: 1.5, w: 8.6, h: 1.4, fontSize: 40, bold: true, color: dark, fontFace: 'Arial' });
  first.addText(slides[0].bullets.join('  ·  '), { x: 0.8, y: 3.0, w: 8.6, h: 1.2, fontSize: 16, color: slate, fontFace: 'Arial' });
  for (let i = 1; i < slides.length; i++) {
    const s = slides[i];
    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.16, fill: { color: blue } });
    slide.addText(s.title, { x: 0.6, y: 0.45, w: 8.8, h: 0.8, fontSize: 28, bold: true, color: dark, fontFace: 'Arial' });
    slide.addText(
      s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
      { x: 0.8, y: 1.5, w: 8.4, h: 3.6, fontSize: 18, color: '334155', fontFace: 'Arial', lineSpacingMultiple: 1.3 }
    );
    slide.addText(`UTILITYX · ${i + 1} / ${slides.length}`, { x: 7.2, y: 5.15, w: 2.3, h: 0.3, fontSize: 10, color: slate, align: 'right', fontFace: 'Arial' });
  }
  const data = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
  return {
    buffer,
    filename: `${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'presentation'}.pptx`,
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    meta: { slides: slides.length },
    note: `${slides.length} slides created. Open the file in PowerPoint, Google Slides or Keynote and add your own images and data.`,
  };
};

export const PROCESSORS: Record<string, Processor> = {
  ...PDF_OPS,
  ...MEDIA_OPS,
  ...OFFICE_OPS,
  'ai:pptx': presentation,
};

export async function runProcessor(op: string, files: ProcessorFile[], options: Record<string, string>): Promise<ProcessorResult> {
  const proc = PROCESSORS[op];
  if (!proc) throw new ApiError(`No processor is registered for "${op}".`, 400, 'unknown_processor');
  return proc(files, options);
}

export type { ProcessorFile, ProcessorResult };
