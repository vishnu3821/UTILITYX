'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { ToolDef } from '@/lib/tools/types';

type EngineProps = { tool: ToolDef };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EngineComponent = ComponentType<any>;

function EngineFallback() {
  return (
    <div className="card animate-pulse p-6">
      <div className="h-5 w-40 rounded bg-slate-200/80" />
      <div className="mt-4 h-36 rounded-2xl bg-slate-100" />
    </div>
  );
}

const FormTool = dynamic(() => import('./FormTool'), { loading: () => <EngineFallback /> });
const TextTool = dynamic(() => import('./TextTool'), { loading: () => <EngineFallback /> });
const WritingTool = dynamic(() => import('./WritingTool'), { loading: () => <EngineFallback /> });
const ServerTool = dynamic(() => import('./ServerTool'), { loading: () => <EngineFallback /> });
const ImageTool = dynamic(() => import('./ImageTool'), { loading: () => <EngineFallback /> });
const CodeTool = dynamic(() => import('./CodeTool'), { loading: () => <EngineFallback /> });

const PasswordGenerator = dynamic(() => import('./SecurityTools').then((m) => m.PasswordGenerator), { loading: () => <EngineFallback /> });
const PasswordChecker = dynamic(() => import('./SecurityTools').then((m) => m.PasswordChecker), { loading: () => <EngineFallback /> });
const HashGenerator = dynamic(() => import('./SecurityTools').then((m) => m.HashGenerator), { loading: () => <EngineFallback /> });
const QRCodeGenerator = dynamic(() => import('./SecurityTools').then((m) => m.QRCodeGenerator), { loading: () => <EngineFallback /> });
const QRCodeScanner = dynamic(() => import('./SecurityTools').then((m) => m.QRCodeScanner), { loading: () => <EngineFallback /> });
const MetadataTool = dynamic(() => import('./SecurityTools').then((m) => m.MetadataTool), { loading: () => <EngineFallback /> });
const ChecksumTool = dynamic(() => import('./SecurityTools').then((m) => m.ChecksumTool), { loading: () => <EngineFallback /> });
const FileEncryptor = dynamic(() => import('./SecurityTools').then((m) => m.FileEncryptor), { loading: () => <EngineFallback /> });

const WorldClock = dynamic(() => import('./TimeTools').then((m) => m.WorldClock), { loading: () => <EngineFallback /> });
const CountdownTimer = dynamic(() => import('./TimeTools').then((m) => m.CountdownTimer), { loading: () => <EngineFallback /> });
const Stopwatch = dynamic(() => import('./TimeTools').then((m) => m.Stopwatch), { loading: () => <EngineFallback /> });
const Alarm = dynamic(() => import('./TimeTools').then((m) => m.Alarm), { loading: () => <EngineFallback /> });
const MonthlyCalendar = dynamic(() => import('./TimeTools').then((m) => m.MonthlyCalendar), { loading: () => <EngineFallback /> });
const TimezoneConverter = dynamic(() => import('./TimeTools').then((m) => m.TimezoneConverter), { loading: () => <EngineFallback /> });

const TimetableMaker = dynamic(() => import('./StudyTools').then((m) => m.TimetableMaker), { loading: () => <EngineFallback /> });
const Flashcards = dynamic(() => import('./StudyTools').then((m) => m.Flashcards), { loading: () => <EngineFallback /> });
const QuizMaker = dynamic(() => import('./StudyTools').then((m) => m.QuizMaker), { loading: () => <EngineFallback /> });
const Notes = dynamic(() => import('./StudyTools').then((m) => m.Notes), { loading: () => <EngineFallback /> });

const InvoiceGenerator = dynamic(() => import('./FinanceTools').then((m) => m.InvoiceGenerator), { loading: () => <EngineFallback /> });
const ReceiptGenerator = dynamic(() => import('./FinanceTools').then((m) => m.ReceiptGenerator), { loading: () => <EngineFallback /> });
const ExpenseTracker = dynamic(() => import('./FinanceTools').then((m) => m.ExpenseTracker), { loading: () => <EngineFallback /> });

const TestDataGenerator = dynamic(() => import('./GeneratorTools').then((m) => m.TestDataGenerator), { loading: () => <EngineFallback /> });
const BarcodeGenerator = dynamic(() => import('./GeneratorTools').then((m) => m.BarcodeGenerator), { loading: () => <EngineFallback /> });
const ColorPaletteGenerator = dynamic(() => import('./GeneratorTools').then((m) => m.ColorPaletteGenerator), { loading: () => <EngineFallback /> });
const GradientGenerator = dynamic(() => import('./GeneratorTools').then((m) => m.GradientGenerator), { loading: () => <EngineFallback /> });
const DecisionWheel = dynamic(() => import('./GeneratorTools').then((m) => m.DecisionWheel), { loading: () => <EngineFallback /> });
const UnitConverter = dynamic(() => import('./GeneratorTools').then((m) => m.UnitConverter), { loading: () => <EngineFallback /> });

const SpeedTest = dynamic(() => import('./EverydayTools').then((m) => m.SpeedTest), { loading: () => <EngineFallback /> });
const PackingChecklist = dynamic(() => import('./EverydayTools').then((m) => m.PackingChecklist), { loading: () => <EngineFallback /> });
const TodoList = dynamic(() => import('./EverydayTools').then((m) => m.TodoList), { loading: () => <EngineFallback /> });

const AudioRecorder = dynamic(() => import('./MediaTools').then((m) => m.AudioRecorder), { loading: () => <EngineFallback /> });
const TextToSpeech = dynamic(() => import('./MediaTools').then((m) => m.TextToSpeech), { loading: () => <EngineFallback /> });
const SpeechToText = dynamic(() => import('./MediaTools').then((m) => m.SpeechToText), { loading: () => <EngineFallback /> });
const VideoThumbnail = dynamic(() => import('./MediaTools').then((m) => m.VideoThumbnail), { loading: () => <EngineFallback /> });

const Chatbot = dynamic(() => import('./AITools').then((m) => m.Chatbot), { loading: () => <EngineFallback /> });
const Translator = dynamic(() => import('./AITools').then((m) => m.Translator), { loading: () => <EngineFallback /> });
const ImageGenerator = dynamic(() => import('./AITools').then((m) => m.ImageGenerator), { loading: () => <EngineFallback /> });
const PresentationMaker = dynamic(() => import('./AITools').then((m) => m.PresentationMaker), { loading: () => <EngineFallback /> });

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
