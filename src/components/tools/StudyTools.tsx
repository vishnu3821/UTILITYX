'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Alert, CopyButton, ResultView, Spinner, useDebounced } from './ui';
import { downloadBlob } from '@/lib/client/download';
import { useToolRuntime } from './runtime';

/* ============================ Timetable Maker ============================ */

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIODS = [
  { label: '08:00 – 08:45' },
  { label: '08:50 – 09:35' },
  { label: '09:40 – 10:25' },
  { label: '10:45 – 11:30' },
  { label: '11:35 – 12:20' },
  { label: '13:00 – 13:45' },
  { label: '13:50 – 14:35' },
  { label: '14:40 – 15:25' },
];
const TT_KEY = 'utilityx:timetable';

export function TimetableMaker() {
  const [title, setTitle] = useState('My Timetable');
  const [grid, setGrid] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(TT_KEY) || '{}');
      if (saved && typeof saved === 'object') {
        if (saved.title) setTitle(String(saved.title));
        if (saved.grid && typeof saved.grid === 'object') setGrid(saved.grid);
      }
    } catch { /* ignore */ }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(TT_KEY, JSON.stringify({ title, grid }));
    } catch { /* ignore */ }
  }, [title, grid, loaded]);

  const csv = useMemo(() => {
    const rows = [['Time', ...DAYS]];
    PERIODS.forEach((p, pi) => rows.push([p.label, ...DAYS.map((d) => (grid[`${d}-${pi}`] || '').replace(/,/g, ';'))]));
    return rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
  }, [grid]);

  const filled = Object.values(grid).filter((v) => v && v.trim()).length;

  return (
    <div className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-[220px] flex-1">
          <label className="label" htmlFor="tt-title">Timetable name</label>
          <input id="tt-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Class 10-A / My semester" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadBlob('timetable.csv', new Blob([csv], { type: 'text/csv;charset=utf-8' }))}><Icon name="Download" size={14} /> Download CSV</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}><Icon name="FileDown" size={14} /> Print</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => { if (confirm('Clear all timetable entries?')) setGrid({}); }}><Icon name="RotateCcw" size={14} /> Clear</button>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">Type directly into any cell. Changes are saved in this browser automatically. {filled} of {DAYS.length * PERIODS.length} slots filled.</p>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="bg-gradient-to-r from-brand to-brand-dark text-white">
              <th className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider">Time</th>
              {DAYS.map((d) => <th key={d} className="px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider">{d.slice(0, 3)}</th>)}
            </tr>
          </thead>
          <tbody>
            {PERIODS.map((p, pi) => (
              <tr key={p.label} className="border-t border-slate-100">
                <td className="whitespace-nowrap bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-500">{p.label}</td>
                {DAYS.map((d) => {
                  const key = `${d}-${pi}`;
                  return (
                    <td key={d} className="border-l border-slate-100 p-1">
                      <input
                        aria-label={`${d} period ${pi + 1}`}
                        className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-center text-[12.5px] font-medium text-ink outline-none transition-colors placeholder:font-normal placeholder:text-slate-300 hover:border-blue-100 focus:border-brand focus:bg-brand-50/40"
                        placeholder="—"
                        value={grid[key] || ''}
                        onChange={(e) => setGrid((g) => ({ ...g, [key]: e.target.value }))}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Alert type="info"><span>Tip: use short names like “Math · Rm 12”. Use Print for a paper copy, or download the CSV to open it in Excel or Google Sheets.</span></Alert>
    </div>
  );
}

/* ============================ Flashcards ============================ */

interface Card { id: string; front: string; back: string }
const DECK_KEY = 'utilityx:flashcards';

export function Flashcards() {
  const [deck, setDeck] = useState<Card[]>([]);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [mode, setMode] = useState<'edit' | 'study'>('edit');
  const [order, setOrder] = useState<string[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const { saveResult, record } = useToolRuntime();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DECK_KEY) || '[]');
      if (Array.isArray(saved)) setDeck(saved.filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string'));
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(DECK_KEY, JSON.stringify(deck)); } catch { /* ignore */ }
  }, [deck]);

  const add = () => {
    if (!front.trim() || !back.trim()) {
      setMsg('Fill in both the front and the back of the card.');
      return;
    }
    setDeck((d) => [...d, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, front: front.trim(), back: back.trim() }]);
    setFront('');
    setBack('');
    setMsg(null);
  };

  const startStudy = (only?: Card[]) => {
    const ids = (only || deck).map((c) => c.id);
    if (!ids.length) {
      setMsg('Add at least one flashcard first.');
      return;
    }
    setOrder(ids.sort(() => Math.random() - 0.5));
    setIdx(0);
    setFlipped(false);
    setKnown(new Set());
    setMode('study');
  };

  const current = mode === 'study' ? deck.find((c) => c.id === order[idx]) : null;
  const finished = mode === 'study' && order.length > 0 && idx >= order.length;

  const answer = (knew: boolean) => {
    if (!current) return;
    const nextKnown = new Set(known);
    if (knew) nextKnown.add(current.id);
    setKnown(nextKnown);
    setFlipped(false);
    if (idx + 1 >= order.length) {
      record(`Flashcards: knew ${nextKnown.size} of ${order.length}`, 'success');
    }
    setIdx((i) => i + 1);
  };

  return (
    <div className="card p-5 sm:p-6">
      {mode === 'edit' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <label className="label" htmlFor="fc-front">Front (question / term)</label>
              <input id="fc-front" className="input" value={front} onChange={(e) => setFront(e.target.value)} placeholder="What is the capital of Japan?" />
            </div>
            <div>
              <label className="label" htmlFor="fc-back">Back (answer / definition)</label>
              <input id="fc-back" className="input" value={back} onChange={(e) => setBack(e.target.value)} placeholder="Tokyo" />
            </div>
            <button type="button" className="btn btn-primary" onClick={add}><Icon name="Plus" size={15} /> Add card</button>
          </div>
          {msg && <div className="mt-3"><Alert type="warning">{msg}</Alert></div>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" disabled={!deck.length} onClick={() => startStudy()}><Icon name="Play" size={15} /> Study all ({deck.length})</button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setDeck([
                  { id: 's1', front: 'What is the capital of Japan?', back: 'Tokyo' },
                  { id: 's2', front: 'What is the chemical symbol for gold?', back: 'Au' },
                  { id: 's3', front: 'Who wrote "Romeo and Juliet"?', back: 'William Shakespeare' },
                  { id: 's4', front: 'What is 12 × 12?', back: '144' },
                  { id: 's5', front: 'Largest planet in the Solar System?', back: 'Jupiter' },
                ]);
                setMsg(null);
              }}
            >
              <Icon name="Sparkles" size={15} /> Load sample deck
            </button>
            {deck.length > 0 && (
              <>
                <button type="button" className="btn btn-secondary" onClick={() => downloadBlob('flashcards.json', new Blob([JSON.stringify(deck.map(({ front: f, back: b }) => ({ front: f, back: b })), null, 2)], { type: 'application/json' }))}><Icon name="Download" size={15} /> Export JSON</button>
                <button type="button" className="btn btn-secondary" onClick={async () => { const ok = await saveResult('Flashcard deck', JSON.stringify(deck.map(({ front: f, back: b }) => ({ front: f, back: b })))); setMsg(ok ? 'Deck saved to your account (Dashboard → Saved results).' : 'Could not save. Try again.'); }}><Icon name="Star" size={15} /> Save deck to account</button>
              </>
            )}
          </div>
          {deck.length > 0 && (
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {deck.map((c, i) => (
                <li key={c.id} className="group relative rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                  <p className="pr-8 text-sm font-bold text-ink">{i + 1}. {c.front}</p>
                  <p className="mt-1 text-sm text-slate-600">{c.back}</p>
                  <button type="button" className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label={`Delete card ${i + 1}`} onClick={() => setDeck((d) => d.filter((x) => x.id !== c.id))}><Icon name="Trash2" size={14} /></button>
                </li>
              ))}
            </ul>
          )}
          {deck.length === 0 && !msg && <div className="mt-4"><Alert type="info">Add cards above, or load the sample deck to try the study mode.</Alert></div>}
        </>
      ) : finished ? (
        <div className="py-6 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-emerald-100 text-emerald-600"><Icon name="Award" size={30} /></span>
          <h3 className="mt-4 text-2xl font-extrabold text-ink">Session complete</h3>
          <p className="mt-1 text-slate-600">You knew <strong className="text-ink">{known.size}</strong> of <strong className="text-ink">{order.length}</strong> cards ({Math.round((known.size / order.length) * 100)}%).</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {known.size < order.length && <button type="button" className="btn btn-primary" onClick={() => startStudy(deck.filter((c) => !known.has(c.id)))}><Icon name="RefreshCw" size={15} /> Study missed cards ({order.length - known.size})</button>}
            <button type="button" className="btn btn-secondary" onClick={() => startStudy()}><Icon name="Repeat2" size={15} /> Study all again</button>
            <button type="button" className="btn btn-secondary" onClick={() => setMode('edit')}><Icon name="PenLine" size={15} /> Back to deck</button>
          </div>
        </div>
      ) : current ? (
        <div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-slate-600">Card {idx + 1} of {order.length}</span>
            <span className="flex items-center gap-3">
              <span className="chip badge-success"><Icon name="Check" size={12} /> {known.size} known</span>
              <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => setMode('edit')}>Exit study</button>
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-brand to-sky-400 transition-all" style={{ width: `${(idx / order.length) * 100}%` }} /></div>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="mt-5 grid min-h-[260px] w-full place-items-center rounded-3xl border-2 border-blue-100 bg-gradient-to-br from-white to-brand-50/70 p-8 text-center shadow-[0_24px_60px_-30px_rgba(37,99,235,0.45)] transition-transform hover:-translate-y-0.5"
            aria-label={flipped ? 'Show question side' : 'Show answer side'}
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-brand">{flipped ? 'Answer' : 'Question'}</p>
              <p className="mt-3 text-xl font-bold leading-snug text-ink sm:text-2xl">{flipped ? current.back : current.front}</p>
              <p className="mt-5 text-xs text-muted">{flipped ? 'How did you do?' : 'Click the card to reveal the answer'}</p>
            </div>
          </button>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {flipped ? (
              <>
                <button type="button" className="btn btn-secondary !border-rose-200 !text-rose-600 hover:!bg-rose-50" onClick={() => answer(false)}><Icon name="RotateCcw" size={15} /> Study again</button>
                <button type="button" className="btn btn-primary" onClick={() => answer(true)}><Icon name="Check" size={15} /> I knew it</button>
              </>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setFlipped(true)}><Icon name="Eye" size={15} /> Show answer</button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ============================ Quiz Maker ============================ */

interface QuizQ { id: string; question: string; options: string[]; correct: number }
const QUIZ_KEY = 'utilityx:quiz';

export function QuizMaker() {
  const [questions, setQuestions] = useState<QuizQ[]>([]);
  const [draft, setDraft] = useState({ question: '', options: ['', '', '', ''], correct: 0 });
  const [mode, setMode] = useState<'edit' | 'take' | 'result'>('edit');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const { record, saveResult } = useToolRuntime();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(QUIZ_KEY) || '[]');
      if (Array.isArray(saved)) setQuestions(saved);
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(QUIZ_KEY, JSON.stringify(questions)); } catch { /* ignore */ }
  }, [questions]);

  const addQuestion = () => {
    const opts = draft.options.map((o) => o.trim());
    if (!draft.question.trim()) return setMsg('Write the question text.');
    if (opts.filter(Boolean).length < 2) return setMsg('Provide at least two answer options.');
    if (!opts[draft.correct]) return setMsg('Mark one of the filled options as the correct answer.');
    const kept = opts.map((o, i) => ({ o, i })).filter((x) => x.o);
    const correct = kept.findIndex((x) => x.i === draft.correct);
    setQuestions((q) => [...q, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, question: draft.question.trim(), options: kept.map((x) => x.o), correct }]);
    setDraft({ question: '', options: ['', '', '', ''], correct: 0 });
    setMsg(null);
  };

  const start = () => {
    if (!questions.length) return setMsg('Add at least one question first.');
    setAnswers({});
    setMode('take');
  };

  const score = questions.reduce((s, q) => s + (answers[q.id] === q.correct ? 1 : 0), 0);
  const answeredAll = questions.length > 0 && questions.every((q) => answers[q.id] !== undefined);
  const downloadQuiz = () => downloadBlob('quiz.json', new Blob([JSON.stringify({ title: 'UTILITYX Quiz', questions: questions.map(({ question, options, correct }) => ({ question, options, correct })) }, null, 2)], { type: 'application/json' }));

  return (
    <div className="card p-5 sm:p-6">
      {mode === 'edit' && (
        <>
          <div className="rounded-2xl border border-blue-100 bg-brand-50/40 p-4">
            <p className="mb-3 text-sm font-bold text-ink">New question</p>
            <label className="label" htmlFor="qm-q">Question</label>
            <input id="qm-q" className="input" value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} placeholder="Which planet is known as the Red Planet?" />
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {draft.options.map((o, i) => (
                <label key={i} className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 transition-colors ${draft.correct === i ? 'border-emerald-400 ring-2 ring-emerald-100' : 'border-slate-200'}`}>
                  <input type="radio" name="qm-correct" checked={draft.correct === i} onChange={() => setDraft({ ...draft, correct: i })} aria-label={`Option ${String.fromCharCode(65 + i)} is correct`} />
                  <span className="text-xs font-bold text-slate-400">{String.fromCharCode(65 + i)}</span>
                  <input className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none" placeholder={`Option ${String.fromCharCode(65 + i)}`} value={o} onChange={(e) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                  {draft.correct === i && <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Correct</span>}
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-primary btn-sm" onClick={addQuestion}><Icon name="Plus" size={14} /> Add question</button>
              <span className="text-xs text-muted">Select the radio button next to the correct answer. Options left empty are ignored.</span>
            </div>
          </div>
          {msg && <div className="mt-3"><Alert type="warning">{msg}</Alert></div>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={start} disabled={!questions.length}><Icon name="Play" size={15} /> Start quiz ({questions.length})</button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setQuestions([
                  { id: 'q1', question: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], correct: 1 },
                  { id: 'q2', question: 'What is the largest ocean on Earth?', options: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], correct: 3 },
                  { id: 'q3', question: 'What does HTML stand for?', options: ['HyperText Markup Language', 'High Tech Modern Language', 'Hyperlink Text Machine Language', 'Home Tool Markup Language'], correct: 0 },
                ]);
                setMsg(null);
              }}
            ><Icon name="Sparkles" size={15} /> Load sample quiz</button>
            <button type="button" className="btn btn-secondary" onClick={downloadQuiz} disabled={!questions.length}><Icon name="Download" size={15} /> Download JSON</button>
            <button type="button" className="btn btn-secondary" disabled={!questions.length} onClick={async () => { const ok = await saveResult('Quiz', JSON.stringify({ questions: questions.map(({ question, options, correct }) => ({ question, options, correct })) })); setMsg(ok ? 'Quiz saved to your account.' : 'Could not save. Try again.'); }}><Icon name="Star" size={15} /> Save to account</button>
          </div>
          {questions.length > 0 && (
            <ol className="mt-4 space-y-2.5">
              {questions.map((q, i) => (
                <li key={q.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-bold text-ink">{i + 1}. {q.question}</p>
                    <button type="button" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-500" aria-label={`Delete question ${i + 1}`} onClick={() => setQuestions((prev) => prev.filter((x) => x.id !== q.id))}><Icon name="Trash2" size={14} /></button>
                  </div>
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {q.options.map((o, j) => <span key={j} className={`rounded-lg px-2.5 py-1.5 text-xs ${j === q.correct ? 'bg-emerald-100 font-semibold text-emerald-800' : 'bg-white text-slate-600'}`}>{String.fromCharCode(65 + j)}. {o}{j === q.correct ? ' ✓' : ''}</span>)}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}

      {mode === 'take' && (
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-bold text-ink">{questions.length} question{questions.length > 1 ? 's' : ''}</p>
            <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => setMode('edit')}>Back to editor</button>
          </div>
          <ol className="mt-4 space-y-4">
            {questions.map((q, i) => (
              <li key={q.id} className="rounded-2xl border border-slate-200 p-4">
                <p className="text-sm font-bold text-ink">{i + 1}. {q.question}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {q.options.map((o, j) => (
                    <button key={j} type="button" onClick={() => setAnswers((a) => ({ ...a, [q.id]: j }))} aria-pressed={answers[q.id] === j} className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-all ${answers[q.id] === j ? 'border-brand bg-brand-50 font-semibold text-brand-dark shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-200'}`}>
                      <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${answers[q.id] === j ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500'}`}>{String.fromCharCode(65 + j)}</span>
                      {o}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" disabled={!answeredAll} onClick={() => { setMode('result'); record(`Quiz score: ${score}/${questions.length}`, 'success'); }}><Icon name="Check" size={16} /> Submit quiz</button>
            {!answeredAll && <span className="text-xs text-muted">Answer every question to submit ({Object.keys(answers).length}/{questions.length} answered).</span>}
          </div>
        </div>
      )}

      {mode === 'result' && (
        <div>
          <div className="rounded-3xl bg-gradient-to-br from-brand to-brand-dark p-6 text-center text-white">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-200">Your score</p>
            <p className="mt-1 text-5xl font-extrabold">{score} / {questions.length}</p>
            <p className="mt-1 text-sm text-blue-100">{Math.round((score / questions.length) * 100)}% · {score === questions.length ? 'Perfect score!' : score / questions.length >= 0.6 ? 'Good work!' : 'Keep practising.'}</p>
          </div>
          <ol className="mt-4 space-y-3">
            {questions.map((q, i) => {
              const chosen = answers[q.id];
              const ok = chosen === q.correct;
              return (
                <li key={q.id} className={`rounded-2xl border p-4 ${ok ? 'border-emerald-200 bg-emerald-50/60' : 'border-rose-200 bg-rose-50/60'}`}>
                  <p className="flex items-start gap-2 text-sm font-bold text-ink"><Icon name={ok ? 'CircleCheck' : 'CircleX'} size={16} className={`mt-0.5 shrink-0 ${ok ? 'text-emerald-600' : 'text-rose-500'}`} /> {i + 1}. {q.question}</p>
                  <p className="mt-1.5 text-xs text-slate-600">Your answer: <strong>{chosen !== undefined ? q.options[chosen] : 'Not answered'}</strong>{!ok && <> · Correct answer: <strong className="text-emerald-700">{q.options[q.correct]}</strong></>}</p>
                </li>
              );
            })}
          </ol>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => { setAnswers({}); setMode('take'); }}><Icon name="RotateCcw" size={15} /> Retake quiz</button>
            <button type="button" className="btn btn-secondary" onClick={() => setMode('edit')}><Icon name="PenLine" size={15} /> Edit questions</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================ Notes ============================ */

interface SavedNote { id: string; title: string; content: string; updatedAt: string }

export function Notes({ toolId }: { toolId: string }) {
  const [title, setTitle] = useState('');
  const [md, setMd] = useState('');
  const [html, setHtml] = useState('');
  const [saved, setSaved] = useState<SavedNote[]>([]);
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const debounced = useDebounced(md, 180);
  const { saveResult, record } = useToolRuntime();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!debounced.trim()) {
        setHtml('');
        return;
      }
      try {
        const { marked } = await import('marked');
        const DOMPurify = (await import('dompurify')).default;
        const raw = await marked.parse(debounced, { gfm: true, breaks: true });
        if (!cancelled) setHtml(DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } }));
      } catch {
        if (!cancelled) setHtml('');
      }
    })();
    return () => { cancelled = true; };
  }, [debounced]);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/results?toolId=${encodeURIComponent(toolId)}`, { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json.success) {
        setSaved((json.data.results || []).map((r: { id: string; title: string; content: string; updatedAt: string }) => ({ id: r.id, title: r.title, content: r.content, updatedAt: r.updatedAt })));
      }
    } catch { /* ignore */ }
    setLoading(false);
  }, [toolId]);

  useEffect(() => { void loadSaved(); }, [loadSaved]);

  const save = async () => {
    if (!md.trim()) {
      setStatus({ type: 'error', text: 'Write something before saving.' });
      return;
    }
    setBusy(true);
    const ok = await saveResult(title.trim() || md.trim().split('\n')[0].slice(0, 60) || 'Untitled note', md);
    setBusy(false);
    if (ok) {
      setStatus({ type: 'success', text: 'Note saved to your account. Find it in Dashboard → Saved results, or load it from the list below.' });
      record(`Saved note “${title.trim() || 'Untitled'}”`, 'success');
      void loadSaved();
    } else {
      setStatus({ type: 'error', text: 'Could not save the note. Check your connection and try again.' });
    }
  };

  const remove = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/results/${id}`, { method: 'DELETE' });
      if (res.ok) setSaved((s) => s.filter((n) => n.id !== id));
      else setStatus({ type: 'error', text: 'Could not delete that note.' });
    } catch {
      setStatus({ type: 'error', text: 'Could not delete that note.' });
    }
  };

  const stats = useMemo(() => ({ words: (md.trim().match(/\S+/g) || []).length, chars: md.length }), [md]);

  return (
    <div>
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label className="label" htmlFor="nt-title">Note title</label>
            <input id="nt-title" className="input" placeholder="Chapter 4 — Cell Biology" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy ? <Spinner /> : <Icon name="Star" size={15} />} Save to account</button>
            <button type="button" className="btn btn-secondary" onClick={() => downloadBlob(`${(title.trim() || 'note').replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '-').toLowerCase() || 'note'}.md`, new Blob([md], { type: 'text/markdown;charset=utf-8' }))} disabled={!md.trim()}><Icon name="Download" size={15} /> .md</button>
            <button type="button" className="btn btn-secondary" onClick={() => downloadBlob(`${(title.trim() || 'note').replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '-').toLowerCase() || 'note'}.html`, new Blob([`<!doctype html><html><head><meta charset="utf-8"><title>${title || 'Note'}</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.6;color:#1e293b}pre{background:#0f172a;color:#e2e8f0;padding:14px;border-radius:10px;overflow:auto}code{background:#eff6ff;padding:2px 5px;border-radius:4px}pre code{background:transparent}</style></head><body>${html}</body></html>`], { type: 'text/html' }))} disabled={!md.trim()}><Icon name="FileDown" size={15} /> .html</button>
          </div>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <label className="label" htmlFor="nt-md">Markdown</label>
            <textarea id="nt-md" className="input min-h-[380px] font-mono text-[13px] leading-relaxed" placeholder={'# My note\n\nWrite in **Markdown**…\n\n- point one\n- point two'} value={md} onChange={(e) => setMd(e.target.value)} spellCheck />
            <p className="mt-1.5 text-xs text-muted">{stats.words} words · {stats.chars} characters · autosaved in this tab only, use “Save to account” to keep it</p>
          </div>
          <div>
            <p className="label">Live preview</p>
            <div className="min-h-[380px] overflow-auto rounded-2xl border border-slate-200 bg-white p-5 scrollbar-thin">
              {html ? <div className="prose-ux" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="text-sm text-muted">Preview appears here as you type. HTML is sanitized before it is shown.</p>}
            </div>
          </div>
        </div>
        {status && <div className="mt-4"><Alert type={status.type}>{status.text}</Alert></div>}
      </div>

      <div className="card mt-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-ink">My saved notes</h3>
          <button type="button" className="text-xs font-semibold text-brand hover:underline" onClick={() => void loadSaved()}>Refresh</button>
        </div>
        {loading ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted"><Spinner /> Loading…</p>
        ) : saved.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No saved notes yet. Press “Save to account” to store a note.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {saved.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{n.title}</p>
                  <p className="text-xs text-muted">{n.content.length} characters · updated {new Date(n.updatedAt).toLocaleString()}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setTitle(n.title); setMd(n.content); setStatus({ type: 'info', text: `Loaded “${n.title}”. Editing and saving creates a new copy.` }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Icon name="FolderOpen" size={14} /> Open</button>
                  <button type="button" className="btn btn-secondary btn-sm !text-rose-600" onClick={() => void remove(n.id)}><Icon name="Trash2" size={14} /> Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export { CopyButton, ResultView };
