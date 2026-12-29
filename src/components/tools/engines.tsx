'use client';

import type { ComponentType } from 'react';
import type { ToolDef } from '@/lib/tools/types';
import FormTool from './FormTool';
import TextTool from './TextTool';
import WritingTool from './WritingTool';
import ServerTool from './ServerTool';
import ImageTool from './ImageTool';
import CodeTool from './CodeTool';
import { PasswordGenerator, PasswordChecker, HashGenerator, QRCodeGenerator, QRCodeScanner, MetadataTool, ChecksumTool, FileEncryptor } from './SecurityTools';
import { WorldClock, CountdownTimer, Stopwatch, Alarm, MonthlyCalendar, TimezoneConverter } from './TimeTools';
import { TimetableMaker, Flashcards, QuizMaker, Notes } from './StudyTools';
import { InvoiceGenerator, ReceiptGenerator, ExpenseTracker } from './FinanceTools';
import { TestDataGenerator, BarcodeGenerator, ColorPaletteGenerator, GradientGenerator, DecisionWheel, UnitConverter } from './GeneratorTools';
import { SpeedTest, PackingChecklist, TodoList } from './EverydayTools';
import { AudioRecorder, TextToSpeech, SpeechToText, VideoThumbnail } from './MediaTools';
import { Chatbot, Translator, ImageGenerator, PresentationMaker } from './AITools';

type EngineProps = { tool: ToolDef };
type EngineComponent = ComponentType<EngineProps>;

/** Every tool engine used by the catalog, keyed by ToolDef.engine. */
export const ENGINES: Record<string, EngineComponent> = {
  form: FormTool,
  text: TextTool,
  writing: WritingTool,
  server: ServerTool,
  image: ImageTool,
  code: CodeTool,
  'password-generator': PasswordGenerator,
  'password-checker': PasswordChecker,
  'hash-generator': HashGenerator,
  'qr-generator': QRCodeGenerator,
  'qr-scanner': QRCodeScanner,
  metadata: MetadataTool,
  checksum: ChecksumTool,
  'file-encryptor': FileEncryptor,
  clock: WorldClock,
  countdown: CountdownTimer,
  stopwatch: Stopwatch,
  alarm: Alarm,
  calendar: MonthlyCalendar,
  'timezone-converter': TimezoneConverter,
  timetable: TimetableMaker,
  flashcards: Flashcards,
  'quiz-maker': QuizMaker,
  notes: ({ tool }: EngineProps) => <Notes toolId={tool.id} />,
  invoice: InvoiceGenerator,
  receipt: ReceiptGenerator,
  'expense-tracker': ExpenseTracker,
  'test-data': TestDataGenerator,
  barcode: BarcodeGenerator,
  'color-palette': ColorPaletteGenerator,
  gradient: GradientGenerator,
  wheel: DecisionWheel,
  'unit-converter': UnitConverter,
  'speed-test': SpeedTest,
  'packing-checklist': PackingChecklist,
  'todo-list': TodoList,
  'audio-recorder': AudioRecorder,
  tts: TextToSpeech,
  'speech-to-text': SpeechToText,
  'video-thumbnail': VideoThumbnail,
  chatbot: ({ tool }: EngineProps) => <Chatbot requiresKey={tool.requiresKey} />,
  translator: Translator,
  'image-generator': ImageGenerator,
  'presentation-maker': PresentationMaker,
};

export function hasEngine(name: string): boolean {
  return !!ENGINES[name];
}

export default function ToolEngine({ tool }: EngineProps) {
  const Cmp = ENGINES[tool.engine];
  if (!Cmp) {
    return (
      <div className="card p-6 text-sm text-slate-600">
        <p className="font-bold text-ink">This tool engine is not available.</p>
        <p className="mt-1">No engine named “{tool.engine}” is registered for this tool. Please report it with the feedback form below.</p>
      </div>
    );
  }
  return <Cmp tool={tool} />;
}
