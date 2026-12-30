import type { FormInput, ToolResult } from './types';
import { num, str, bool, fmt } from './compute/helpers';

const STOPWORDS = new Set(
  'a an the and or but if then so of to in on at by for with from as is are was were be been being am do does did have has had having will would shall should can could may might must this that these those it its they them their we our you your he she his her i me my mine not no nor too very just about into over under again further once here there when where why how all any both each few more most other some such only own same than own off out up down'.split(
    ' '
  )
);

export function splitSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const matches = clean.match(/[^.!?]+(?:[.!?]+["')\]]*|$)/g);
  return (matches || [clean]).map((s) => s.trim()).filter((s) => s.length > 0);
}

export function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/g) || [];
}

export function wordFrequency(text: string): Map<string, number> {
  const freq = new Map<string, number>();
  for (const w of words(text)) {
    if (w.length < 3 || STOPWORDS.has(w) || /^\d+$/.test(w)) continue;
    freq.set(w, (freq.get(w) || 0) + 1);
  }
  return freq;
}

function topKeywords(text: string, count: number): { word: string; count: number }[] {
  return Array.from(wordFrequency(text).entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, count)
    .map(([word, c]) => ({ word, count: c }));
}

export function summarizeText(text: string, sentenceCount: number): { summary: string[]; originalCount: number } {
  const sentences = splitSentences(text);
  if (!sentences.length) return { summary: [], originalCount: 0 };
  if (sentences.length <= sentenceCount) return { summary: sentences, originalCount: sentences.length };
  const freq = wordFrequency(text);
  const scored = sentences.map((sentence, index) => {
    const ws = words(sentence).filter((w) => !STOPWORDS.has(w));
    let score = ws.reduce((sum, w) => sum + (freq.get(w) || 0), 0);
    score = ws.length ? score / Math.sqrt(ws.length) : 0;
    if (index === 0) score *= 1.25; // topic sentence bonus
    return { sentence, index, score };
  });
  const chosen = [...scored].sort((a, b) => b.score - a.score).slice(0, sentenceCount).sort((a, b) => a.index - b.index);
  return { summary: chosen.map((c) => c.sentence), originalCount: sentences.length };
}

function sentenceBudget(length: string, sentences: number): number {
  if (length === 'short') return Math.max(1, Math.min(2, sentences));
  if (length === 'long') return Math.max(3, Math.min(7, Math.round(sentences * 0.45)));
  return Math.max(1, Math.min(4, Math.round(sentences * 0.3)));
}

function textResult(text: string, label: string, filename: string, values: ToolResult['values'] = [], note?: string, table?: ToolResult['table']): ToolResult {
  return {
    values: values ?? [],
    text,
    textLabel: label,
    download: { filename, content: text, mime: 'text/plain' },
    note,
    table,
  };
}

const summarize: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  if (text.trim().split(/\s+/).length < 25) return { error: 'Paste at least 25 words so there is enough content to summarize.' };
  const sentences = splitSentences(text);
  const budget = sentenceBudget(str(input, 'length', 'medium'), sentences.length);
  const { summary } = summarizeText(text, budget);
  const format = str(input, 'format', 'paragraph');
  const output = format === 'bullets' ? summary.map((s) => `• ${s}`).join('\n') : summary.join(' ');
  const wordsIn = words(text).length;
  const wordsOut = words(output).length;
  return textResult(output, 'Summary', 'summary.txt', [
    { label: 'Summary', value: `${summary.length} sentence${summary.length === 1 ? '' : 's'}`, primary: true },
    { label: 'Compression', value: `${fmt(Math.max(0, 100 - (wordsOut / wordsIn) * 100), 0)}% shorter` },
    { label: 'Original length', value: `${fmt(wordsIn, 0)} words` },
  ], 'Extractive summary: the most important original sentences, unchanged. No new facts are added.');
};

const essaySummary: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text').trim();
  if (text.split(/\s+/).length < 60) return { error: 'Paste a complete essay (at least 60 words).' };
  const length = str(input, 'length', 'medium');
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 20);
  let sections: string[][];
  if (paragraphs.length >= 3) {
    sections = paragraphs.map((p) => splitSentences(p));
  } else {
    const sents = splitSentences(text);
    const third = Math.max(1, Math.round(sents.length / 3));
    sections = [sents.slice(0, third), sents.slice(third, third * 2), sents.slice(third * 2)].filter((s) => s.length);
  }
  const thesis = sections[0][0] || '';
  const conclusion = sections[sections.length - 1][sections[sections.length - 1].length - 1] || '';
  const bodySections = sections.slice(1, -1);
  const allBody = bodySections.flat().join(' ');
  const bodyCount = length === 'short' ? Math.min(2, Math.max(1, sections.length - 2)) : length === 'long' ? Math.max(3, bodySections.length) : Math.max(1, bodySections.length);
  const keyPoints: string[] = [];
  if (allBody) {
    const picks = summarizeText(allBody, Math.min(bodyCount, splitSentences(allBody).length)).summary;
    keyPoints.push(...picks);
  }
  if (!keyPoints.length) {
    const mid = sections.slice(1).flat();
    keyPoints.push(...summarizeText(mid.join(' '), Math.max(1, bodyCount)).summary);
  }
  const blocks = [
    `THESIS\n${thesis}`,
    `KEY POINTS\n${keyPoints.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
    conclusion && conclusion !== thesis ? `CONCLUSION\n${conclusion}` : '',
  ].filter(Boolean);
  const output = blocks.join('\n\n');
  return textResult(output, 'Essay summary', 'essay-summary.txt', [
    { label: 'Paragraphs', value: fmt(paragraphs.length || sections.length, 0), primary: true },
    { label: 'Key points found', value: fmt(keyPoints.length, 0) },
    { label: 'Original length', value: `${fmt(words(text).length, 0)} words` },
  ], 'The thesis is the opening sentence, key points are the highest-scoring body sentences, and the conclusion is the closing sentence. Read the full essay to confirm the interpretation.');
};

const FORMAL_MAP: Record<string, string> = {
  get: 'obtain', got: 'obtained', help: 'assist', helps: 'assists', show: 'demonstrate', shows: 'demonstrates', use: 'utilize', uses: 'utilizes',
  need: 'require', needs: 'requires', buy: 'purchase', start: 'commence', started: 'commenced', end: 'conclude', tell: 'inform', ask: 'inquire',
  find: 'discover', found: 'discovered', give: 'provide', gives: 'provides', keep: 'maintain', make: 'create', makes: 'creates', good: 'beneficial',
  bad: 'detrimental', big: 'substantial', small: 'minor', important: 'significant', many: 'numerous', fast: 'rapid', hard: 'difficult',
  easy: 'straightforward', think: 'believe', want: 'desire', change: 'modify', check: 'verify', improve: 'enhance', fix: 'resolve', job: 'position',
  idea: 'concept', problem: 'issue', answer: 'response', enough: 'sufficient', about: 'regarding', but: 'however', so: 'therefore', also: 'additionally',
  very: 'highly', people: 'individuals', kids: 'children', car: 'vehicle', house: 'residence', money: 'funds', often: 'frequently', sometimes: 'occasionally',
  always: 'consistently', later: 'subsequently', now: 'currently', soon: 'shortly', try: 'endeavor', let: 'allow', put: 'place', look: 'examine',
};

const SIMPLE_MAP: Record<string, string> = {
  utilize: 'use', utilizes: 'uses', obtain: 'get', obtains: 'gets', assist: 'help', assists: 'helps', demonstrate: 'show', demonstrates: 'shows',
  purchase: 'buy', commence: 'start', conclude: 'end', inform: 'tell', inquire: 'ask', discover: 'find', provide: 'give', provides: 'gives', maintain: 'keep',
  create: 'make', creates: 'makes', beneficial: 'good', detrimental: 'bad', substantial: 'big', numerous: 'many', rapid: 'fast', difficult: 'hard',
  straightforward: 'easy', believe: 'think', desire: 'want', modify: 'change', verify: 'check', enhance: 'improve', resolve: 'fix', position: 'job',
  concept: 'idea', issue: 'problem', response: 'answer', sufficient: 'enough', regarding: 'about', however: 'but', therefore: 'so', additionally: 'also',
  highly: 'very', individuals: 'people', children: 'kids', vehicle: 'car', residence: 'house', funds: 'money', frequently: 'often', subsequently: 'later',
  currently: 'now', shortly: 'soon', endeavor: 'try', allow: 'let', examine: 'look at', approximately: 'about', additional: 'more', significant: 'important',
};

const STANDARD_MAP: Record<string, string> = {
  good: 'great', great: 'excellent', big: 'large', large: 'big', small: 'little', important: 'key', help: 'support', show: 'reveal', use: 'apply',
  change: 'adjust', think: 'believe', want: 'wish', need: 'require', make: 'build', get: 'receive', give: 'offer', keep: 'retain', hard: 'challenging',
  easy: 'simple', fast: 'quick', many: 'several', very: 'quite', also: 'too', but: 'yet', about: 'concerning', start: 'begin', end: 'finish',
  find: 'locate', check: 'review', improve: 'strengthen', problem: 'challenge', idea: 'notion', answer: 'solution', people: 'individuals', often: 'regularly',
};

function applySynonymMap(text: string, map: Record<string, string>): { output: string; replacements: number } {
  let replacements = 0;
  const output = text.replace(/\b([A-Za-z]+)\b/g, (match) => {
    const lower = match.toLowerCase();
    if (!(lower in map)) return match;
    const rep = map[lower];
    replacements++;
    if (match === match.toUpperCase() && match.length > 1) return rep.toUpperCase();
    if (match[0] === match[0].toUpperCase()) return rep.charAt(0).toUpperCase() + rep.slice(1);
    return rep;
  });
  return { output, replacements };
}

const paraphrase: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text').trim();
  if (!text) return { error: 'Paste some text to rewrite.' };
  if (text.split(/\s+/).length > 3000) return { error: 'Please keep the text under 3000 words.' };
  const mode = str(input, 'mode', 'standard');
  const map = mode === 'formal' ? FORMAL_MAP : mode === 'simple' ? SIMPLE_MAP : STANDARD_MAP;
  const { output: rewritten, replacements } = applySynonymMap(text, map);
  // Light sentence opening shuffle for standard mode: move trailing "however" clauses is risky; keep meaning intact.
  const sentences = splitSentences(rewritten);
  const result = rewritten.includes('\n') ? rewritten : sentences.length > 1 && mode === 'formal' ? sentences.join(' ') : rewritten;
  return textResult(result, 'Rewritten text', 'paraphrased.txt', [
    { label: 'Words replaced', value: fmt(replacements, 0), primary: true },
    { label: 'Style', value: mode.charAt(0).toUpperCase() + mode.slice(1) },
    { label: 'Words', value: fmt(words(result).length, 0) },
  ], 'Rule-based rewriting with a synonym dictionary. Check the result for meaning before you use it.');
};

const MISSPELLINGS: Record<string, string> = {
  teh: 'the', recieve: 'receive', recieved: 'received', seperate: 'separate', occured: 'occurred', definately: 'definitely', accomodate: 'accommodate',
  adress: 'address', beleive: 'believe', calender: 'calendar', enviroment: 'environment', goverment: 'government', wierd: 'weird', succesful: 'successful',
  tommorow: 'tomorrow', untill: 'until', wich: 'which', becuase: 'because', thier: 'their', freind: 'friend', neccessary: 'necessary', occassion: 'occasion',
  arguement: 'argument', knowlege: 'knowledge', writting: 'writing', begining: 'beginning', comming: 'coming', writen: 'written', alot: 'a lot',
  dont: "don't", doesnt: "doesn't", cant: "can't", wont: "won't", isnt: "isn't", im: "I'm", ive: "I've", id: "I'd", theyre: "they're", youre: "you're",
};

interface GrammarIssue {
  type: string;
  detail: string;
}

const grammar: (input: FormInput) => ToolResult = (input) => {
  const original = str(input, 'text').replace(/\r\n/g, '\n');
  if (!original.trim()) return { error: 'Paste some text to check.' };
  let text = original;
  const issues: GrammarIssue[] = [];
  const fix = (re: RegExp, replacement: string | ((substring: string, ...args: string[]) => string), type: string, detail: string) => {
    const before = text;
    text = text.replace(re, replacement as string);
    if (text !== before) issues.push({ type, detail });
  };

  fix(/[ \t]{2,}/g, ' ', 'Spacing', 'Replaced repeated spaces with a single space.');
  fix(/ +([,.;:!?])/g, '$1', 'Punctuation', 'Removed spaces before punctuation marks.');
  fix(/([,;:])(?=[A-Za-z])/g, '$1 ', 'Punctuation', 'Added a missing space after punctuation.');
  fix(/([.!?])(?=[A-Z])/g, '$1 ', 'Punctuation', 'Added a missing space after a sentence.');
  fix(/\b([A-Za-z]+)\s+\1\b/gi, '$1', 'Repeated word', 'Removed a word that was repeated twice in a row.');
  fix(/\bi\b/g, 'I', 'Capitalisation', 'Capitalised the pronoun “I”.');
  fix(/(^|[.!?]\s+|\n\s*)([a-z])/g, (_m, p1: string, p2: string) => p1 + p2.toUpperCase(), 'Capitalisation', 'Capitalised the first letter of a sentence.');

  // a / an
  const vowelSoundExceptions = /^(uni|use|user|usual|unique|unit|euro|one|once)/i;
  text = text.replace(/\b(a)\s+([A-Za-z]+)/g, (m, a: string, w: string) => {
    if (vowelSoundExceptions.test(w)) return m;
    if (/^[aeiou]/i.test(w)) {
      issues.push({ type: 'Article', detail: `Changed “a ${w}” to “an ${w}”.` });
      return (a === 'A' ? 'An' : 'an') + ' ' + w;
    }
    return m;
  });
  text = text.replace(/\b(an)\s+([A-Za-z]+)/g, (m, a: string, w: string) => {
    if (vowelSoundExceptions.test(w) || /^[aeiou]/i.test(w)) return m;
    issues.push({ type: 'Article', detail: `Changed “an ${w}” to “a ${w}”.` });
    return (a === 'An' ? 'A' : 'a') + ' ' + w;
  });

  // Misspellings
  const fixedWords = new Set<string>();
  text = text.replace(/\b([A-Za-z]+)\b/g, (m) => {
    const lower = m.toLowerCase();
    if (lower in MISSPELLINGS) {
      const rep = MISSPELLINGS[lower];
      if (!fixedWords.has(lower)) {
        fixedWords.add(lower);
        issues.push({ type: 'Spelling', detail: `Corrected “${m}” to “${rep}”.` });
      }
      if (m[0] === m[0].toUpperCase()) return rep.charAt(0).toUpperCase() + rep.slice(1);
      return rep;
    }
    return m;
  });

  // Long sentences (style hints, not auto-fixed)
  for (const s of splitSentences(text)) {
    const wc = words(s).length;
    if (wc > 35) issues.push({ type: 'Style', detail: `Long sentence (${wc} words). Consider splitting it: “${s.slice(0, 60)}…”` });
  }

  // Passive voice hints
  for (const s of splitSentences(text)) {
    if (/\b(is|are|was|were|be|been|being)\s+\w+ed\b/i.test(s)) {
      issues.push({ type: 'Style', detail: `Possible passive voice: “${s.slice(0, 70)}${s.length > 70 ? '…' : ''}”` });
    }
  }

  if (!issues.length) {
    return textResult(text, 'Checked text', 'grammar-checked.txt', [{ label: 'Result', value: 'No issues found by the built-in rules', primary: true }], 'The rule-based checker found no problems. It does not check every grammar rule of English.');
  }
  const grouped: Record<string, number> = {};
  for (const i of issues) grouped[i.type] = (grouped[i.type] || 0) + 1;
  return {
    values: [
      { label: 'Issues found', value: fmt(issues.length, 0), primary: true },
      ...Object.entries(grouped).map(([k, v]) => ({ label: k, value: fmt(v, 0) })),
      { label: 'Changed', value: text !== original ? 'Yes — corrected text is ready' : 'No automatic changes (style hints only)' },
    ],
    text,
    textLabel: 'Corrected text',
    download: { filename: 'grammar-checked.txt', content: text, mime: 'text/plain' },
    table: { columns: ['Type', 'What was found'], rows: issues.map((i) => [i.type, i.detail]) },
    note: 'Rule-based proofreading: spacing, punctuation, articles, capitalisation, common misspellings, long sentences and passive-voice hints.',
  };
};

function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

const emailWriter: (input: FormInput) => ToolResult = (input) => {
  const purpose = str(input, 'purpose').trim();
  const recipient = str(input, 'recipient').trim();
  const tone = str(input, 'tone', 'professional');
  const length = str(input, 'length', 'medium');
  const points = str(input, 'keyPoints').split(/\r?\n/).map((p) => p.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  const sender = str(input, 'senderName').trim();
  if (!purpose) return { error: 'Describe what the email is about.' };
  if (!recipient) return { error: 'Enter who the email is for.' };
  const recipientName = recipient.split(/[,\s]/)[0] || recipient;
  const greetings: Record<string, string> = {
    professional: `Dear ${recipientName},`,
    friendly: `Hi ${recipientName},`,
    formal: `Dear ${recipientName},`,
    apologetic: `Dear ${recipientName},`,
    urgent: `Dear ${recipientName},`,
  };
  const openers: Record<string, string> = {
    professional: `I hope this message finds you well. I am writing to ${lowerFirst(purpose)}.`,
    friendly: `Hope you're doing well! I wanted to reach out about this: ${lowerFirst(purpose)}.`,
    formal: `I am writing to formally address the following matter: ${lowerFirst(purpose)}.`,
    apologetic: `I want to start by apologising for any inconvenience. I am writing regarding ${lowerFirst(purpose)}.`,
    urgent: `I am writing about an urgent matter that needs your attention: ${lowerFirst(purpose)}.`,
  };
  const closers: Record<string, string> = {
    professional: 'Please let me know if you need any further information. I look forward to your reply.',
    friendly: 'Let me know what you think — happy to chat about it anytime.',
    formal: 'I would appreciate your prompt response at your earliest convenience.',
    apologetic: 'Thank you for your understanding and patience. I appreciate your support.',
    urgent: 'Given the timeline, I would appreciate a response as soon as possible. Thank you for your attention.',
  };
  const bulletIntro = length === 'short' ? '' : 'The key points are:';
  const bodyParts: string[] = [greetings[tone] || greetings.professional, '', openers[tone] || openers.professional];
  if (points.length) {
    if (length === 'short') bodyParts.push('', 'In short: ' + points.join('; ') + '.');
    else {
      bodyParts.push('', bulletIntro, ...points.map((p) => `• ${capitalizeFirst(p)}`));
      if (length === 'long') bodyParts.push('', 'I have included these details so that everything is clear and we can move forward without misunderstandings.');
    }
  } else if (length === 'long') {
    bodyParts.push('', 'Please share your thoughts or any questions you may have so we can align on the next steps.');
  }
  bodyParts.push('', closerSentence(tone), '', 'Best regards,', sender || '[Your name]');
  const subjectPrefix = tone === 'urgent' ? 'Urgent: ' : tone === 'apologetic' ? 'Apologies: ' : '';
  const subject = `${subjectPrefix}${titleCase(purpose).replace(/[.!?]+$/, '')}`;
  const output = `Subject: ${subject}\n\n${bodyParts.join('\n')}`;
  return textResult(output, 'Email draft', 'email.txt', [
    { label: 'Subject', value: subject, primary: true },
    { label: 'Tone', value: titleCase(tone) },
    { label: 'Key points included', value: fmt(points.length, 0) },
  ], 'A structured draft built from your inputs. Review it and add personal details before sending.');
  function closerSentence(t: string) {
    return closers[t] || closers.professional;
  }
};

function lowerFirst(s: string): string {
  const t = s.trim().replace(/[.!?]+$/, '');
  return t ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}
function capitalizeFirst(s: string): string {
  const t = s.trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

const coverLetter: (input: FormInput) => ToolResult = (input) => {
  const fullName = str(input, 'fullName').trim();
  const jobTitle = str(input, 'jobTitle').trim();
  const company = str(input, 'company').trim();
  const years = num(input, 'years', 0);
  const tone = str(input, 'tone', 'professional');
  const skills = str(input, 'skills').split(/\r?\n/).map((s) => s.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  if (!fullName || !jobTitle || !company) return { error: 'Fill in your name, the job title and the company.' };
  const skillList = skills.length ? skills : ['communication', 'problem solving', 'teamwork'];
  const joining = skills.length > 1 ? skills.slice(0, -1).join(', ') + ' and ' + skills[skills.length - 1] : skillList[0];
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const opening =
    tone === 'enthusiastic'
      ? `I am genuinely excited to apply for the ${jobTitle} position at ${company}.`
      : tone === 'concise'
        ? `I am applying for the ${jobTitle} role at ${company}.`
        : `I am writing to express my interest in the ${jobTitle} position at ${company}.`;
  const experience = years > 0 ? `With ${years} year${years === 1 ? '' : 's'} of hands-on experience, I have built practical skills in ${joining}.` : `I bring practical skills in ${joining}, built through focused study and projects.`;
  const proof = tone === 'concise' ? '' : `In my previous work I have taken ownership of tasks from planning to delivery, collaborated closely with colleagues, and consistently looked for ways to improve results. ${company} stands out to me because of its reputation for quality, and I would be glad to contribute to that standard.`;
  const closing =
    tone === 'enthusiastic'
      ? `I would love the chance to talk about how my energy and skills can help ${company} reach its goals. Thank you for your time and consideration.`
      : `I would welcome the opportunity to discuss how my background fits the needs of ${company}. Thank you for your time and consideration.`;
  const letter = [
    fullName,
    '',
    date,
    '',
    'Hiring Manager',
    company,
    '',
    `Dear Hiring Manager,`,
    '',
    `${opening} ${experience}`,
    ...(proof ? ['', proof] : []),
    '',
    closing,
    '',
    'Sincerely,',
    fullName,
  ].join('\n');
  return textResult(letter, 'Cover letter', 'cover-letter.txt', [
    { label: 'Position', value: jobTitle, primary: true },
    { label: 'Company', value: company },
    { label: 'Words', value: fmt(words(letter).length, 0) },
  ], 'Replace “Hiring Manager” with a real name when you know it. Add one concrete achievement for the strongest result.');
};

const resumeAnalyzer: (input: FormInput) => ToolResult = (input) => {
  const resume = str(input, 'resume');
  const jd = str(input, 'jobDescription');
  if (resume.trim().split(/\s+/).length < 40) return { error: 'Paste your full resume text (at least 40 words).' };
  const lower = resume.toLowerCase();
  const sectionChecks: { name: string; re: RegExp }[] = [
    { name: 'Contact details', re: /(@|linkedin|phone|\+?\d[\d\s-]{7,})/i },
    { name: 'Summary / objective', re: /\b(summary|objective|profile|about me)\b/i },
    { name: 'Work experience', re: /\b(experience|employment|work history|professional background)\b/i },
    { name: 'Education', re: /\b(education|degree|bachelor|master|university|college|b\.?tech|b\.?sc)\b/i },
    { name: 'Skills', re: /\b(skills|technologies|competencies|tools)\b/i },
    { name: 'Projects / achievements', re: /\b(projects?|achievements?|awards?|certifications?)\b/i },
  ];
  const found = sectionChecks.filter((s) => s.re.test(resume));
  const missing = sectionChecks.filter((s) => !s.re.test(resume));
  const wordCount = words(resume).length;
  const numbersFound = (resume.match(/\b\d+(\.\d+)?%?\b/g) || []).length;
  const actionVerbs = ['led', 'built', 'designed', 'developed', 'managed', 'improved', 'increased', 'reduced', 'launched', 'created', 'delivered', 'implemented', 'automated', 'optimized', 'mentored', 'achieved', 'negotiated', 'analyzed'];
  const verbsFound = actionVerbs.filter((v) => new RegExp(`\\b${v}\\b`, 'i').test(resume));

  let score = 0;
  score += Math.round((found.length / sectionChecks.length) * 45);
  score += wordCount >= 250 && wordCount <= 900 ? 15 : wordCount >= 150 ? 8 : 3;
  score += Math.min(20, numbersFound * 3);
  score += Math.min(12, verbsFound.length * 2);
  score += /@/.test(resume) && /linkedin/i.test(resume) ? 8 : /@/.test(resume) ? 5 : 0;

  const suggestions: string[] = [];
  if (missing.length) suggestions.push(`Add these sections: ${missing.map((m) => m.name).join(', ')}.`);
  if (numbersFound < 3) suggestions.push('Add measurable results (numbers, %, time saved, revenue) to your bullet points.');
  if (verbsFound.length < 4) suggestions.push('Start bullet points with strong action verbs such as led, built, improved or delivered.');
  if (wordCount < 250) suggestions.push('Your resume is short. Add more detail about your impact and projects.');
  if (wordCount > 900) suggestions.push('Your resume is long. Cut older or less relevant details to keep it focused (1–2 pages).');
  if (!/@/.test(resume)) suggestions.push('Add a professional email address.');

  const values: NonNullable<ToolResult['values']> = [
    { label: 'Resume score', value: `${score} / 100`, primary: true, hint: score >= 80 ? 'Strong' : score >= 60 ? 'Good — some fixes needed' : 'Needs work' },
    { label: 'Sections found', value: `${found.length} of ${sectionChecks.length}` },
    { label: 'Word count', value: fmt(wordCount, 0) },
    { label: 'Quantified results', value: fmt(numbersFound, 0) },
    { label: 'Action verbs used', value: fmt(verbsFound.length, 0) },
  ];
  let table: ToolResult['table'];
  let reportLines = [`RESUME ANALYSIS`, `Score: ${score}/100`, `Words: ${wordCount}`, '', 'Sections:', ...sectionChecks.map((s) => `${found.includes(s) ? '✓' : '✗'} ${s.name}`), ''];
  if (jd.trim().length > 30) {
    const stop = new Set([...STOPWORDS, 'experience', 'work', 'years', 'ability', 'skills', 'team', 'role', 'including', 'required', 'requirements', 'responsibilities', 'strong', 'excellent', 'knowledge', 'using', 'well', 'plus', 'etc']);
    const jdWords = Array.from(new Set(words(jd).filter((w) => w.length > 3 && !stop.has(w)))).slice(0, 60);
    const resumeWords = new Set(words(resume));
    const matched = jdWords.filter((w) => resumeWords.has(w) || resume.toLowerCase().includes(w));
    const missingKw = jdWords.filter((w) => !matched.includes(w) && !/@/.test(w));
    const matchPct = jdWords.length ? Math.round((matched.length / jdWords.length) * 100) : 0;
    values.push({ label: 'Job keyword match', value: `${matchPct}%`, hint: `${matched.length} of ${jdWords.length} key terms found` });
    table = {
      columns: ['Keyword', 'In your resume?'],
      rows: [...matched.map((w) => [w, 'Yes']), ...missingKw.map((w) => [w, 'No'])].slice(0, 60),
    };
    if (missingKw.length) suggestions.push(`Consider adding these job keywords where they are true for you: ${missingKw.slice(0, 10).join(', ')}.`);
    reportLines.push('', `Job description keyword match: ${matchPct}%`, `Matched: ${matched.join(', ') || 'none'}`, `Missing: ${missingKw.slice(0, 25).join(', ') || 'none'}`);
  }
  reportLines.push('', 'Suggestions:', ...(suggestions.length ? suggestions.map((s) => `- ${s}`) : ['- Your resume looks solid. Tailor it to each job for the best results.']));
  return {
    values,
    table,
    text: reportLines.join('\n'),
    textLabel: 'Resume report',
    download: { filename: 'resume-report.txt', content: reportLines.join('\n'), mime: 'text/plain' },
    note: 'Local rule-based analysis of the text you paste. Nothing is uploaded or stored.',
  };
};

function pickKeywordTokens(sentences: string[], count: number): { keyword: string; sentence: string }[] {
  const freq = wordFrequency(sentences.join(' '));
  const used = new Set<string>();
  const out: { keyword: string; sentence: string }[] = [];
  const sorted = Array.from(freq.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const pool = sorted.map(([w]) => w);
  for (const sentence of sentences) {
    const ws = words(sentence).filter((w) => pool.includes(w));
    const keyword = ws.sort((a, b) => (freq.get(b) || 0) - (freq.get(a) || 0) || b.length - a.length).find((w) => !used.has(w));
    if (keyword) {
      used.add(keyword);
      out.push({ keyword, sentence });
      if (out.length >= count) break;
    }
  }
  return out;
}

function buildQuestions(text: string, count: number, type: string): string[] {
  const sentences = splitSentences(text).filter((s) => words(s).length >= 6);
  if (!sentences.length) return [];
  const items = pickKeywordTokens(sentences, Math.min(count, sentences.length));
  const allKeywords = Array.from(wordFrequency(text).keys());
  const out: string[] = [];
  let idx = 0;
  for (const item of items) {
    const mode = type === 'mixed' ? ['mcq', 'cloze', 'short'][idx % 3] : type;
    const re = new RegExp(`\\b${item.keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (mode === 'cloze') {
      out.push(`${idx + 1}. Fill in the blank: ${item.sentence.replace(re, '________')}`);
    } else if (mode === 'mcq') {
      const distractors = allKeywords.filter((k) => k !== item.keyword && Math.abs(k.length - item.keyword.length) <= 4 && !item.sentence.toLowerCase().includes(k)).slice(0, 3);
      const fallback = ['process', 'structure', 'function', 'system'].filter((k) => k !== item.keyword).slice(0, 3);
      const options = [...new Set([item.keyword, ...(distractors.length >= 3 ? distractors : fallback)])].slice(0, 4);
      // Deterministic rotation so the answer is not always first.
      const shift = idx % options.length;
      const rotated = [...options.slice(shift), ...options.slice(0, shift)];
      out.push(`${idx + 1}. Which term completes this statement correctly?\n"${item.sentence.replace(re, '________')}"\n${rotated.map((o, i) => `   ${String.fromCharCode(65 + i)}. ${o}`).join('\n')}\n   Answer: ${String.fromCharCode(65 + rotated.indexOf(item.keyword))}. ${item.keyword}`);
    } else {
      out.push(`${idx + 1}. Explain the role of "${item.keyword}" based on the text. (Hint: ${item.sentence})`);
    }
    idx++;
  }
  return out;
}

const studyAssistant: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  const subject = str(input, 'subject').trim();
  if (text.trim().split(/\s+/).length < 30) return { error: 'Paste at least 30 words of study material.' };
  const sents = splitSentences(text);
  const summary = summarizeText(text, sentenceBudget('medium', sents.length)).summary;
  const terms = topKeywords(text, 8);
  const questions = buildQuestions(text, 5, 'mixed');
  const output = [
    subject ? `STUDY GUIDE — ${subject.toUpperCase()}` : 'STUDY GUIDE',
    '',
    'SUMMARY',
    summary.join(' '),
    '',
    'KEY TERMS',
    ...terms.map((t) => `• ${t.word} (appears ${t.count}×)`),
    '',
    'PRACTICE QUESTIONS',
    ...questions,
  ].join('\n');
  return {
    values: [
      { label: 'Key terms', value: fmt(terms.length, 0), primary: true },
      { label: 'Practice questions', value: fmt(questions.length, 0) },
      { label: 'Summary sentences', value: fmt(summary.length, 0) },
      ...(subject ? [{ label: 'Subject', value: subject }] : []),
    ],
    text: output,
    textLabel: 'Study guide',
    download: { filename: 'study-guide.txt', content: output, mime: 'text/plain' },
    note: 'Created locally from your notes with frequency analysis. Check the facts against your course material.',
  };
};

const meetingSummarizer: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  const title = str(input, 'title').trim() || 'Meeting summary';
  if (text.trim().split(/\s+/).length < 20) return { error: 'Paste your meeting notes or transcript (at least 20 words).' };
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const actionRe = /(^[-*•]\s*\[ \])|\b(action item|action:|to-?do|will (send|share|prepare|follow|finish|review|update|schedule|check|create|write|contact|call)|follow[- ]up|next step|by (mon|tue|wed|thu|fri|sat|sun)|@[a-z]+|assign(ed)? to|owner:)/i;
  const decisionRe = /\b(decided|agreed|approved|conclusion|we will go with|final decision|resolved)\b/i;
  const actionItems = lines.filter((l) => actionRe.test(l));
  const decisions = lines.filter((l) => decisionRe.test(l));
  const attendeeLine = lines.find((l) => /^attendees?\s*:/i.test(l));
  const attendees = attendeeLine ? attendeeLine.replace(/^attendees?\s*:/i, '').split(/[,;]/).map((a) => a.trim()).filter(Boolean) : [];
  const sents = splitSentences(text);
  const summary = summarizeText(text, sentenceBudget('medium', sents.length)).summary;
  const output = [
    title.toUpperCase(),
    '',
    ...(attendees.length ? ['ATTENDEES', attendees.join(', '), ''] : []),
    'SUMMARY',
    summary.join(' '),
    '',
    'DECISIONS',
    decisions.length ? decisions.map((d) => `• ${d.replace(/^[-*•]\s*/, '')}`).join('\n') : '• No explicit decisions detected. Add words like "decided" or "agreed" to your notes.',
    '',
    'ACTION ITEMS',
    actionItems.length ? actionItems.map((a) => `☐ ${a.replace(/^[-*•]\s*(\[ \])?\s*/, '')}`).join('\n') : '☐ No action items detected. Add lines such as "Alex will send the report by Friday".',
  ].join('\n');
  return {
    values: [
      { label: 'Action items', value: fmt(actionItems.length, 0), primary: true },
      { label: 'Decisions', value: fmt(decisions.length, 0) },
      { label: 'Attendees', value: fmt(attendees.length, 0) },
    ],
    text: output,
    textLabel: 'Meeting minutes',
    download: { filename: 'meeting-summary.txt', content: output, mime: 'text/plain' },
    note: 'Detected action items and decisions using keywords in your notes. Review them before sharing.',
  };
};

const questionGenerator: (input: FormInput) => ToolResult = (input) => {
  const text = str(input, 'text');
  const count = Math.min(20, Math.max(1, Math.round(num(input, 'count', 5))));
  const type = str(input, 'type', 'mixed');
  if (text.trim().split(/\s+/).length < 25) return { error: 'Paste at least 25 words of source text.' };
  const questions = buildQuestions(text, count, type);
  if (!questions.length) return { error: 'Could not find enough complete sentences to build questions. Paste more text.' };
  const output = questions.join('\n\n');
  return {
    values: [
      { label: 'Questions generated', value: fmt(questions.length, 0), primary: true },
      { label: 'Type', value: type === 'mixed' ? 'Mixed' : type === 'mcq' ? 'Multiple choice' : type === 'cloze' ? 'Fill in the blank' : 'Short answer' },
    ],
    text: output,
    textLabel: 'Questions',
    download: { filename: 'questions.txt', content: output, mime: 'text/plain' },
    note: 'Questions are built from sentences in the source text. Check that each question has one clear answer.',
  };
};

const EMOJI: Record<string, string[]> = {
  instagram: ['✨', '📸', '💫', '🔥', '👇', '💬'],
  x: ['🚀', '🧵', '👇', '💡'],
  linkedin: ['💡', '📈', '✅', '👇'],
  facebook: ['👉', '✨', '📣'],
  tiktok: ['🎬', '🔥', '👀', '✨'],
};

const caption: (input: FormInput) => ToolResult = (input) => {
  const topic = str(input, 'topic').trim();
  const platform = str(input, 'platform', 'instagram');
  const tone = str(input, 'tone', 'casual');
  const useEmoji = bool(input, 'emoji', true);
  const hashtagCount = Math.min(30, Math.max(0, Math.round(num(input, 'hashtags', 5))));
  const cta = str(input, 'cta').trim();
  if (!topic) return { error: 'Describe what your post is about.' };
  const t = topic.replace(/[.!?]+$/, '');
  const em = (i: number) => (useEmoji ? ' ' + EMOJI[platform][i % EMOJI[platform].length] : '');
  const topics = [t, ...t.split(/[,&]|\band\b/).map((x) => x.trim()).filter((x) => x.length > 1)];
  const tags: string[] = [];
  const base = topic.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter((w) => w.length > 2);
  const candidates = [...base.map((w) => `#${w}`), ...topics.map((x) => `#${x.replace(/[^a-z0-9]/gi, '')}`), ...base.slice(0, 3).map((w) => `#${w}life`), ...base.slice(0, 2).map((w) => `#${w}tips`), '#reels', '#explorepage', '#trending', '#instagood', '#viral'];
  for (const c of candidates) {
    const clean = c.toLowerCase();
    if (clean.length > 2 && !tags.includes(clean)) tags.push(clean);
  }
  const selectedTags = tags.slice(0, hashtagCount);
  const hooks: Record<string, string[]> = {
    casual: [`Just a friendly reminder: ${t}${em(0)}`, `Today's little win: ${t}${em(0)}`, `Sharing this because ${t}${em(0)}`],
    funny: [`Nobody asked, but here's ${t} anyway${em(0)}`, `POV: ${t} and you're pretending you planned it${em(0)}`, `Me: I'll keep it short. Also me: ${t}${em(0)}`],
    inspirational: [`Small steps add up. Today: ${t}${em(0)}`, `Keep going — ${t} is proof that progress is real${em(0)}`, `One day or day one. Choose day one: ${t}${em(0)}`],
    professional: [`A quick insight on ${t}${em(0)}`, `3 things I learned about ${t}${em(0)}`, `What ${t} taught me this week${em(0)}`],
    promotional: [`You don't want to miss this: ${t}${em(0)}`, `New drop alert${em(0)} ${capitalizeFirst(t)}`, `Limited time: ${t}${em(0)}`],
  };
  const bodies: Record<string, string[]> = {
    casual: [`Here's what's been on my mind. If you're into ${t.split(/[,&]|\band\b/)[0].trim()}, save this for later.`, `It's simple, it's fun, and it works. Give it a try and tell me how it goes.`],
    funny: [`10/10 would recommend. My track record on this is questionable but my confidence is not.`, `No thoughts, just ${t.split(/[,&]|\band\b/)[0].trim()}.`],
    inspirational: [`Progress isn't loud. It's showing up again tomorrow, even when it's small.`, `You don't need to be perfect — you just need to begin.`],
    professional: [`The takeaway: focus on what moves the needle, measure it, and repeat.`, `Consistency beats intensity. Document what works and improve it each week.`],
    promotional: [`Built for people who want results without the hassle.`, `Tap the link in bio to learn more before it's gone.`],
  };
  const lines = hooks[tone] || hooks.casual;
  const body = bodies[tone] || bodies.casual;
  const output = [lines[0], '', body[0], '', cta || body[1], '', selectedTags.join(' ')].join('\n').trim();
  const alternatives = lines.slice(1).map((h, i) => `${h}\n\n${body[0]}\n\n${cta || body[1]}\n\n${selectedTags.join(' ')}`).join('\n\n---\n\n');
  const full = `${output}\n\n---\n\nALTERNATIVE CAPTIONS\n\n${alternatives}`;
  return {
    values: [
      { label: 'Caption', value: 'Ready', primary: true },
      { label: 'Platform', value: platform === 'x' ? 'X / Twitter' : capitalizeFirst(platform) },
      { label: 'Hashtags', value: fmt(selectedTags.length, 0) },
      { label: 'Characters (first caption)', value: fmt(output.length, 0) },
    ],
    text: full,
    textLabel: 'Captions',
    download: { filename: 'captions.txt', content: full, mime: 'text/plain' },
    note: 'Template-based captions from your topic, tone and platform. Edit the wording so it sounds like you.',
  };
};

const bio: (input: FormInput) => ToolResult = (input) => {
  const name = str(input, 'name').trim() || 'Your Name';
  const niche = str(input, 'niche').trim();
  const keywords = str(input, 'keywords').split(',').map((k) => k.trim()).filter(Boolean);
  const vibe = str(input, 'vibe', 'minimal');
  const useEmoji = bool(input, 'emoji', true);
  if (!niche) return { error: 'Tell us what you do (your niche).' };
  const e = (s: string) => (useEmoji ? s + ' ' : '');
  const kw = keywords.length ? keywords : [niche];
  const kwList = kw.slice(0, 3).join(' · ');
  const templates: Record<string, string[]> = {
    minimal: [
      `${e('✨')}${name}\n${niche}\n${kwList}\n👇 Links below`,
      `${name} — ${niche}\n${e('📍')}${kw[0] || ''}${kw[1] ? ' | ' + kw[1] : ''}\n${e('📩')}DM for collabs`,
      `${niche}${e('🤍')}\n${kwList}\n${e('⬇️')}Free resources below`,
    ],
    fun: [
      `${e('👋')}Hey, I'm ${name}!\n${niche} by day, snack expert by night ${e('🍕')}\n${kwList}\n${e('👇')}Let's be friends`,
      `${name} ${e('⚡')}\nMaking ${niche.toLowerCase()} less boring\n${kwList}\n${e('💬')}DM me your questions!`,
      `Not a regular ${niche.toLowerCase()}, I'm a cool one ${e('😎')}\n${name} | ${kwList}\n${e('👇')}Tap the link`,
    ],
    professional: [
      `${name}\n${niche} | Helping clients get results\n${kwList}\n${e('📩')}Contact: your@email.com`,
      `${niche}\n${name} · ${kw.join(' · ')}\n${e('📈')}Proven results\n${e('👇')}Work with me`,
      `${name}, ${niche}\n${kwList}\nOpen to collaborations${e('🤝')}`,
    ],
    aesthetic: [
      `${e('🌙')} ${name}\n${niche}\nsoft life, big goals ${e('☁️')}\n${kwList}`,
      `${niche} ${e('🕊️')}\nby ${name}\n${kwList}\n${e('🤍')} collected moments`,
      `${e('🌿')}${name} | ${niche}\n${kwList}\ncreating my own sunshine`,
    ],
  };
  const options = templates[vibe] || templates.minimal;
  const output = options.map((o, i) => `OPTION ${i + 1}\n${o}`).join('\n\n');
  return textResult(output, 'Bio options', 'instagram-bios.txt', [
    { label: 'Bio ideas', value: fmt(options.length, 0), primary: true },
    { label: 'Vibe', value: capitalizeFirst(vibe) },
  ], 'Instagram allows 150 characters. Shorten the longer options if needed.');
};

const NICHE_TAGS: Record<string, string[]> = {
  general: ['#lifestyle', '#dailyinspo', '#instadaily', '#explorepage', '#trending', '#instagood', '#photooftheday', '#love', '#happy', '#follow', '#reels', '#viral'],
  fitness: ['#fitness', '#workout', '#gymlife', '#fitfam', '#healthylifestyle', '#homeworkout', '#personaltrainer', '#fitnessmotivation', '#noexcuses', '#trainhard', '#wellness', '#strongnotskinny'],
  food: ['#foodie', '#foodporn', '#homecooking', '#instafood', '#foodphotography', '#recipeoftheday', '#yummy', '#foodblogger', '#cookingathome', '#tasty', '#foodlover', '#kitchen'],
  travel: ['#travel', '#wanderlust', '#travelgram', '#travelphotography', '#explore', '#adventure', '#vacation', '#travelblogger', '#passportready', '#roamtheplanet', '#bucketlist', '#roadtrip'],
  tech: ['#coding', '#programming', '#developer', '#webdev', '#javascript', '#python', '#tech', '#softwareengineer', '#100daysofcode', '#techtips', '#codinglife', '#computerscience'],
  fashion: ['#fashion', '#ootd', '#styleinspo', '#streetstyle', '#fashionblogger', '#outfitoftheday', '#beauty', '#makeup', '#skincare', '#style', '#wardrobe', '#trendalert'],
  business: ['#business', '#entrepreneur', '#marketing', '#smallbusiness', '#success', '#startup', '#digitalmarketing', '#branding', '#entrepreneurlife', '#growthmindset', '#sales', '#leadership'],
  art: ['#art', '#artist', '#digitalart', '#illustration', '#artwork', '#design', '#creative', '#drawing', '#painting', '#artoftheday', '#sketchbook', '#graphicdesign'],
};

const hashtags: (input: FormInput) => ToolResult = (input) => {
  const keywords = str(input, 'keywords').split(/[,\n]/).map((k) => k.trim()).filter(Boolean);
  const niche = str(input, 'niche', 'general');
  const count = Math.min(30, Math.max(5, Math.round(num(input, 'count', 20))));
  if (!keywords.length) return { error: 'Enter at least one keyword.' };
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const tags: string[] = [];
  const add = (t: string) => {
    const c = clean(t);
    if (c.length >= 3 && !tags.includes('#' + c)) tags.push('#' + c);
  };
  const suffixes = ['', 'tips', 'daily', 'life', 'lover', 'blog', 'community', 'inspo', 'goals', '101'];
  for (const k of keywords) {
    for (const s of suffixes) add(k + s);
  }
  // combined two-keyword tags
  if (keywords.length > 1) {
    add(keywords[0] + keywords[1]);
    add(keywords[1] + keywords[0]);
  }
  for (const t of NICHE_TAGS[niche] || NICHE_TAGS.general) add(t);
  for (const t of NICHE_TAGS.general) add(t);
  const selected = tags.slice(0, count);
  const output = selected.join(' ');
  return textResult(output, 'Hashtags', 'hashtags.txt', [
    { label: 'Hashtags generated', value: fmt(selected.length, 0), primary: true },
    { label: 'Niche', value: capitalizeFirst(niche) },
  ], 'Mix of keyword-based and niche hashtags. Check each hashtag on the platform before posting.');
};

const username: (input: FormInput) => ToolResult = (input) => {
  const raw = str(input, 'name').trim();
  const style = str(input, 'style', 'mixed');
  const withNumbers = bool(input, 'numbers', true);
  const count = Math.min(40, Math.max(3, Math.round(num(input, 'count', 12))));
  if (!raw) return { error: 'Enter a name or some keywords.' };
  const parts = raw.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!parts.length) return { error: 'Use letters or numbers in the name.' };
  const base = parts.join('');
  const first = parts[0];
  const second = parts[1] || '';
  const words: Record<string, { pre: string[]; suf: string[] }> = {
    clean: { pre: ['', 'the', 'its', 'hey'], suf: ['', 'hq', 'official', 'real', 'daily'] },
    gamer: { pre: ['its', 'xx', 'the', 'pro', 'dark', 'epic'], suf: ['x', 'xd', 'pro', 'yt', 'gg', 'op', 'snipes', 'king', 'zz'] },
    professional: { pre: ['', 'the', 'dr'], suf: ['hq', 'official', 'studio', 'works', 'group', 'co'] },
    aesthetic: { pre: ['', 'soft', 'lil', 'its'], suf: ['', 'diary', 'dreams', 'vibes', 'world', 'moon', 'cloud', 'rose'] },
    mixed: { pre: ['', 'its', 'the', 'hey', 'real'], suf: ['', 'hq', 'daily', 'official', 'x', 'vibes', 'world', 'pro'] },
  };
  const cfg = words[style] || words.mixed;
  const candidates = new Set<string>();
  const numSuffix = () => String(Math.floor(Math.random() * 90) + 10);
  const tryAdd = (s: string) => {
    const c = s.replace(/[^a-z0-9._]/g, '').slice(0, 30);
    if (c.length >= 3) candidates.add(c);
  };
  const combos: string[] = [];
  for (const pre of cfg.pre) for (const suf of cfg.suf) combos.push(`${pre}${base}${suf}`);
  for (const pre of cfg.pre) if (second) for (const suf of cfg.suf.slice(0, 3)) combos.push(`${pre}${first}${suf}${second}`);
  combos.push(`${first}.${second}`, `${first}_${second}`, `${first}${second}${withNumbers ? numSuffix() : ''}`);
  // deterministic shuffle
  combos.sort(() => Math.random() - 0.5);
  for (const c of combos) {
    tryAdd(c);
    if (candidates.size >= count) break;
  }
  let guard = 0;
  while (candidates.size < count && guard++ < 200) {
    const baseWord = combos[Math.floor(Math.random() * combos.length)] || base;
    tryAdd(baseWord + (withNumbers ? numSuffix() : ''));
    if (!withNumbers && guard > 30) break;
  }
  const list = Array.from(candidates).slice(0, count);
  const output = list.join('\n');
  return textResult(output, 'Username ideas', 'usernames.txt', [
    { label: 'Usernames generated', value: fmt(list.length, 0), primary: true },
    { label: 'Style', value: capitalizeFirst(style) },
  ], 'Ideas only — availability is not checked. Try them on the platform before you commit.');
};

const description: (input: FormInput) => ToolResult = (input) => {
  const product = str(input, 'product').trim();
  const category = str(input, 'category').trim();
  const features = str(input, 'features').split(/\r?\n/).map((f) => f.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  const tone = str(input, 'tone', 'persuasive');
  if (!product) return { error: 'Enter the product name.' };
  if (!features.length) return { error: 'Add at least one feature (one per line).' };
  const lead: Record<string, string> = {
    persuasive: `Meet ${product} — built for ${category || 'people who want more from every day'}.`,
    friendly: `Say hello to ${product}! It's here to make life easier for ${category || 'everyone'}.`,
    technical: `${product} is engineered for ${category || 'demanding everyday use'}, combining reliable performance with practical design.`,
    luxury: `Discover ${product}, where thoughtful design meets ${category || 'everyday elegance'}.`,
  };
  const benefitLine: Record<string, string> = {
    persuasive: `Why you'll love it: ${features[0].toLowerCase()}${features[1] ? ', ' + features[1].toLowerCase() : ''}.`,
    friendly: `The best part? ${features[0]}${features[1] ? ' — and ' + features[1].toLowerCase() + ', too' : ''}.`,
    technical: `Key capabilities include ${features.slice(0, 3).map((f) => f.toLowerCase()).join('; ')}.`,
    luxury: `Every detail is considered: ${features[0].toLowerCase()}.`,
  };
  const bullets = features.map((f) => `✓ ${capitalizeFirst(f)}`).join('\n');
  const meta = `${product}: ${features.slice(0, 2).join(', ').toLowerCase()}${category ? ' for ' + category.toLowerCase() : ''}.`.slice(0, 160);
  const output = `${lead[tone] || lead.persuasive}\n\n${benefitLine[tone] || benefitLine.persuasive}\n\n${bullets}\n\n${tone === 'luxury' ? 'Elevate your routine with ' + product + '.' : tone === 'technical' ? product + ' is a dependable choice for ' + (category || 'professional users') + '.' : 'Try ' + product + ' today and see the difference.'}\n\nMeta description (${meta.length} chars):\n${meta}`;
  return textResult(output, 'Product description', 'description.txt', [
    { label: 'Features covered', value: fmt(features.length, 0), primary: true },
    { label: 'Meta description length', value: `${fmt(meta.length, 0)} characters` },
    { label: 'Tone', value: capitalizeFirst(tone) },
  ], 'Built from your product details. Add specific numbers or guarantees to make it stronger.');
};

const FIRST_NAMES = 'Alex,Sam,Jordan,Taylor,Casey,Morgan,Riley,Avery,Quinn,Blake,Cameron,Drew,Emery,Finley,Harper,Hayden,Jamie,Kendall,Lane,Micah,Noah,Olivia,Emma,Liam,Ava,Sophia,Mason,Isabella,Lucas,Mia,Ethan,Amelia,Leo,Harper,Arjun,Priya,Wei,Mei,Carlos,Sofia,Fatima,Omar,Nina,Ivan,Zara,Kofi,Lena,Mateo,Yuki'.split(',');
const LAST_NAMES = 'Smith,Johnson,Williams,Brown,Jones,Garcia,Miller,Davis,Wilson,Anderson,Taylor,Thomas,Moore,Martin,Jackson,Thompson,White,Harris,Clark,Lewis,Robinson,Walker,Young,Allen,King,Wright,Scott,Torres,Nguyen,Patel,Kim,Silva,Ahmed,Hassan,Kowalski,Ivanov,Sato,Wang,Chen,Rossi,Dubois,Mehta,Okoye'.split(',');

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const names: (input: FormInput) => ToolResult = (input) => {
  const style = str(input, 'style', 'full');
  const count = Math.min(100, Math.max(1, Math.round(num(input, 'count', 10))));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    if (style === 'first') out.push(first);
    else if (style === 'last') out.push(last);
    else if (style === 'username') out.push(`${first.toLowerCase()}${pick(['.', '_', ''])}${last.toLowerCase()}${Math.floor(Math.random() * 90) + 10}`);
    else if (style === 'company') out.push(`${last} ${pick(['Labs', 'Works', 'Studio', 'Group', 'Co', 'Solutions', 'Digital', 'Collective'])}`);
    else out.push(`${first} ${last}`);
  }
  const output = out.join('\n');
  return textResult(output, 'Names', 'names.txt', [{ label: 'Names generated', value: fmt(out.length, 0), primary: true }, { label: 'Type', value: capitalizeFirst(style) }], 'Randomly combined from built-in name lists. These are fictional and not real people.');
};

const INDUSTRY_WORDS: Record<string, { pre: string[]; core: string[]; suf: string[] }> = {
  general: { pre: ['Bright', 'Prime', 'Nova', 'True', 'Peak'], core: ['Hub', 'Point', 'Works', 'Sphere', 'Path'], suf: ['Co', 'Group', 'Labs', 'Studio', 'HQ'] },
  tech: { pre: ['Byte', 'Cloud', 'Quantum', 'Logic', 'Pixel'], core: ['Stack', 'Forge', 'Core', 'Grid', 'Mind'], suf: ['Labs', 'Tech', 'AI', 'Systems', 'IO'] },
  food: { pre: ['Golden', 'Fresh', 'Rustic', 'Spice', 'Daily'], core: ['Bite', 'Kitchen', 'Table', 'Spoon', 'Roast'], suf: ['Cafe', 'Co', 'House', 'Kitchen', 'Bar'] },
  fashion: { pre: ['Velvet', 'Urban', 'Luxe', 'Thread', 'Muse'], core: ['Thread', 'Style', 'Wardrobe', 'Label', 'Fit'], suf: ['Atelier', 'Co', 'Studio', 'Boutique', 'House'] },
  health: { pre: ['Vital', 'Pure', 'Calm', 'Peak', 'Bloom'], core: ['Life', 'Wellness', 'Care', 'Fit', 'Mind'], suf: ['Clinic', 'Studio', 'Health', 'Co', 'Lab'] },
  finance: { pre: ['Secure', 'Vault', 'Prime', 'Apex', 'Trust'], core: ['Capital', 'Ledger', 'Wealth', 'Fund', 'Advisory'], suf: ['Partners', 'Group', 'Capital', 'Co', 'Holdings'] },
  creative: { pre: ['Blue', 'Ink', 'Craft', 'Wild', 'Neon'], core: ['Canvas', 'Pixel', 'Story', 'Frame', 'Spark'], suf: ['Studio', 'Collective', 'Design', 'Works', 'Lab'] },
};

const businessName: (input: FormInput) => ToolResult = (input) => {
  const keywords = str(input, 'keywords').split(/[,\n]/).map((k) => k.trim()).filter(Boolean);
  const industry = str(input, 'industry', 'general');
  const count = Math.min(40, Math.max(4, Math.round(num(input, 'count', 12))));
  if (!keywords.length) return { error: 'Enter one or more keywords.' };
  const cfg = INDUSTRY_WORDS[industry] || INDUSTRY_WORDS.general;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  const set = new Set<string>();
  for (const k of keywords) {
    for (const p of cfg.pre) set.add(`${p} ${cap(k)}`);
    for (const c of cfg.core) set.add(`${cap(k)} ${c}`);
    for (const s of cfg.suf) set.add(`${cap(k)} ${s}`);
  }
  for (const k of keywords) for (const k2 of keywords) if (k !== k2) set.add(`${cap(k)}${cap(k2)}`);
  for (const p of cfg.pre) for (const c of cfg.core) set.add(`${p} ${c}`);
  const all = Array.from(set).sort(() => Math.random() - 0.5).slice(0, count);
  const output = all.join('\n');
  return textResult(output, 'Business name ideas', 'business-names.txt', [{ label: 'Ideas generated', value: fmt(all.length, 0), primary: true }, { label: 'Industry', value: capitalizeFirst(industry) }], 'Ideas only — check company registries and domain availability before choosing.');
};

export interface Slide {
  title: string;
  bullets: string[];
  notes?: string;
}

function parseKeyPoint(raw: string): { title: string; bullets: string[] } {
  const colonIdx = raw.indexOf(':');
  if (colonIdx > 1 && colonIdx < 60) {
    const title = raw.slice(0, colonIdx).trim();
    const rest = raw.slice(colonIdx + 1).trim();
    const parts = rest.split(/[;|]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return { title, bullets: parts.slice(0, 5) };
  }
  return { title: raw, bullets: [] };
}

export function buildOutline(input: FormInput): { title: string; slides: Slide[] } {
  const topic = str(input, 'topic').trim() || 'Untitled Presentation';
  const count = Math.min(20, Math.max(3, Math.round(num(input, 'slideCount', 8))));
  const audience = str(input, 'audience').trim() || 'a general audience';
  const rawPoints = str(input, 'keyPoints').split(/\r?\n/).map((p) => p.replace(/^[-•*\d.]+\s*/, '').trim()).filter(Boolean);
  const title = topic.replace(/\b\w/g, (c) => c.toUpperCase());
  const slides: Slide[] = [];
  slides.push({ title, bullets: [`Prepared for ${audience}`, new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })] });

  const middleCount = count - 3;
  const defaultSections = [
    { title: `Overview of ${title}`, bullets: [`Core definition and scope of ${topic}`, `Why ${topic} is relevant to ${audience} today`, `Key questions this presentation addresses`] },
    { title: 'Background & Context', bullets: [`How ${topic} has evolved over recent years`, `Primary drivers behind current developments`, `Current adoption and real-world landscape`] },
    { title: 'How It Works in Practice', bullets: [`Core mechanisms and workflow of ${topic}`, `Practical use cases and day-to-day applications`, `Tools, methods, and standards involved`] },
    { title: 'Key Benefits & Opportunities', bullets: [`Measurable efficiency and quality improvements`, `New capabilities unlocked for ${audience}`, `Strategic advantages of adopting best practices`] },
    { title: 'Challenges & Limitations', bullets: [`Common technical or operational constraints`, `Risks, edge cases, and quality considerations`, `How teams mitigate these limitations`] },
    { title: 'Real-World Impact & Trends', bullets: [`Emerging patterns shaping the next 2–5 years`, `Shifts in roles, skills, and workflows`, `What early adopters are seeing today`] },
    { title: 'Best Practices & Recommendations', bullets: [`Practical steps for ${audience} to get started`, `Metrics to track progress and outcomes`, `Pitfalls to avoid during implementation`] },
  ];

  for (let i = 0; i < middleCount; i++) {
    if (rawPoints[i]) {
      const parsed = parseKeyPoint(rawPoints[i]);
      slides.push({
        title: parsed.title,
        bullets: parsed.bullets.length
          ? parsed.bullets
          : [
              `Core concept of ${parsed.title} in relation to ${topic}`,
              `Practical impact and considerations for ${audience}`,
              `Key takeaway and next action on ${parsed.title}`,
            ],
      });
    } else {
      const sec = defaultSections[i % defaultSections.length];
      slides.push({ title: sec.title, bullets: sec.bullets });
    }
  }

  if (rawPoints.length > middleCount) {
    slides.push({ title: 'Additional Topics', bullets: rawPoints.slice(middleCount, middleCount + 5) });
  }
  slides.push({
    title: 'Key Takeaways',
    bullets: rawPoints.length
      ? rawPoints.slice(0, 4).map((p) => parseKeyPoint(p).title)
      : [
          `Understand the core fundamentals of ${topic}`,
          `Balance benefits with practical limitations`,
          `Apply one concrete next step for ${audience}`,
        ],
  });
  slides.push({ title: 'Thank You', bullets: ['Questions & Discussion', `Topic: ${title}`] });
  return { title, slides: slides.slice(0, Math.max(3, count)) };
}

const presentationOutline: (input: FormInput) => ToolResult = (input) => {
  const topic = str(input, 'topic').trim();
  if (!topic) return { error: 'Enter a presentation topic.' };
  const { slides } = buildOutline(input);
  const output = slides.map((s, i) => `SLIDE ${i + 1}: ${s.title}\n${s.bullets.map((b) => `  • ${b}`).join('\n')}`).join('\n\n');
  return textResult(output, 'Presentation outline', 'presentation-outline.txt', [{ label: 'Slides', value: fmt(slides.length, 0), primary: true }], 'Outline generated from your topic and key points. Download the .pptx from the Presentation Maker.');
};

export const WRITING_FNS: Record<string, (input: FormInput) => ToolResult> = {
  summarize,
  'essay-summary': essaySummary,
  paraphrase,
  grammar,
  email: emailWriter,
  'cover-letter': coverLetter,
  resume: resumeAnalyzer,
  study: studyAssistant,
  meeting: meetingSummarizer,
  questions: questionGenerator,
  caption,
  bio,
  hashtags,
  username,
  description,
  'business-name': businessName,
  names,
  'presentation-outline': presentationOutline,
};
