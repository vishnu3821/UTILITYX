import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import ToolCard from '@/components/tools/ToolCard';
import HeroVisual from '@/components/landing/HeroVisual';
import HeroContent from '@/components/landing/HeroContent';
import GsapReveal from '@/components/landing/GsapReveal';
import { TOOLS } from '@/lib/tools/registry';
import { CATEGORIES, CATEGORY_MAP } from '@/lib/categories';
import { getCurrentUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

const FAQS = [
  {
    q: 'Is UTILITYX really free?',
    a: 'Yes. Every tool is free for every registered user. There are no premium tiers, no watermarks, no trial limits and no credit card required. Creating an account is all you need.',
  },
  {
    q: 'Why do I need an account to use a tool?',
    a: 'Guests can browse every tool and read its description. To run a tool you need a free account so we can keep your history, favorites and saved results private to you, and protect the service from abuse.',
  },
  {
    q: 'Where are my files processed?',
    a: 'Many tools (calculator, text, image editing, QR codes, passwords and more) run fully inside your browser, so your data never leaves your device. PDF, video, audio and spreadsheet tools run on our server and the files are deleted automatically after 24 hours (or sooner if you delete them from your dashboard).',
  },
  {
    q: 'Do you keep my files?',
    a: 'No. Server-side processed files are stored privately with random names, behind signed expiring links, and are deleted automatically. You can see and delete all of your files from your dashboard, and delete your whole account at any time.',
  },
  {
    q: 'What about the AI tools?',
    a: 'Many "AI" writing tools use transparent local algorithms (extractive summarization, rule-based rewriting, structured generation) and work without any API key. The AI Chatbot needs an OpenAI-compatible API key set by the site owner, and it tells you clearly when that key is missing. Translation uses the free MyMemory API.',
  },
  {
    q: 'Can I use UTILITYX on my phone?',
    a: 'Yes. The whole platform is responsive and installable as a Progressive Web App (PWA) on Android, iOS and desktop.',
  },
  {
    q: 'How is my account protected?',
    a: 'Passwords are hashed with scrypt and never stored in plain text. Sessions use HTTP-only cookies with SameSite protection. Admin access is controlled by role on the server and can never be obtained through public signup.',
  },
  {
    q: 'Can I get the results as files?',
    a: 'Yes. Every tool gives you a real result that you can copy or download — merged PDFs, compressed images, MP3s, spreadsheets, invoices, presentations, ZIP archives and more.',
  },
];

export default async function HomePage() {
  const user = await getCurrentUser();
  const total = TOOLS.length;
  const trending = TOOLS.filter((t) => t.trending).slice(0, 8);
  const popular = TOOLS.filter((t) => t.popular).slice(0, 8);
  const featured = TOOLS.filter((t) => t.featured && t.category !== 'ai').slice(0, 8);
  const aiTools = TOOLS.filter((t) => t.category === 'ai');

  return (
    <>
      {/* ---------- HERO ---------- */}
      <section className="relative overflow-hidden">
        <div className="hero-bg absolute inset-0 -z-10 bg-[radial-gradient(1200px_600px_at_75%_-10%,rgba(96,165,250,0.30),transparent_60%),radial-gradient(900px_500px_at_10%_20%,rgba(191,219,254,0.55),transparent_60%),linear-gradient(180deg,#f7faff_0%,#eef5ff_100%)]" />
        <div className="absolute inset-0 -z-10 bg-grid [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_75%)] opacity-70" />
        <div className="hero-blob pointer-events-none absolute -left-28 top-24 -z-10 h-72 w-72 rounded-full bg-sky-200/50 blur-3xl animate-blob" />
        <div className="hero-blob pointer-events-none absolute -right-20 bottom-0 -z-10 h-80 w-80 rounded-full bg-blue-200/50 blur-3xl animate-blob [animation-delay:-8s]" />
        <div className="container-ux grid items-center gap-8 pb-20 pt-12 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-20">
          <HeroContent toolCount={total} categoryCount={CATEGORIES.length} isLoggedIn={!!user} />
          <div className="relative">
            <HeroVisual />
          </div>
        </div>
        <div className="container-ux relative z-10 -mt-6 pb-8">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 rounded-3xl border border-white/80 bg-white/70 px-6 py-4 text-center text-[13px] font-medium text-slate-600 shadow-[0_18px_50px_-30px_rgba(37,99,235,0.6)] backdrop-blur lg:justify-between">
            {[
              { icon: 'ShieldCheck', text: 'Private file storage with auto-delete' },
              { icon: 'Zap', text: 'Runs in your browser when possible' },
              { icon: 'Sparkles', text: `${total} working tools, zero placeholders` },
              { icon: 'Heart', text: 'No ads, no watermarks, no paywalls' },
            ].map((f) => (
              <span key={f.text} className="inline-flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand"><Icon name={f.icon} size={15} /></span>
                {f.text}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- TRENDING ---------- */}
      <section className="container-ux py-16 sm:py-20">
        <GsapReveal>
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end" data-reveal>
            <div>
              <span className="chip"><Icon name="TrendingUp" size={13} /> Trending now</span>
              <h2 className="section-title mt-3">Tools people are using today</h2>
              <p className="mt-2 max-w-xl text-sm text-muted sm:text-[15px]">The tools that get the most use right now across all categories.</p>
            </div>
            <Link href="/tools?sort=popular" className="btn btn-secondary btn-sm self-start sm:self-auto">
              View all tools <Icon name="ArrowRight" size={14} />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-reveal>
            {trending.map((t) => (
              <ToolCard key={t.slug} tool={t} />
            ))}
          </div>
        </GsapReveal>
      </section>

      {/* ---------- CATEGORIES ---------- */}
      <section className="relative overflow-hidden bg-white py-16 sm:py-24" id="categories">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-200 to-transparent" />
        <div className="container-ux">
          <GsapReveal>
            <div className="mx-auto mb-10 max-w-2xl text-center" data-reveal>
              <span className="chip"><Icon name="Layers" size={13} /> {CATEGORIES.length} categories</span>
              <h2 className="section-title mt-3">Every category. One place.</h2>
              <p className="mt-3 text-sm text-muted sm:text-base">
                From PDFs and images to finance, education and developer utilities — find the right tool in seconds.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-reveal>
              {CATEGORIES.map((c) => {
                const count = TOOLS.filter((t) => t.category === c.id).length;
                return (
                  <Link key={c.id} href={`/tools?category=${c.id}`} className="card card-hover group relative flex items-start gap-4 overflow-hidden p-5">
                    <span className={`pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-gradient-to-br ${c.gradient} opacity-10 blur-2xl transition-all duration-300 group-hover:opacity-25`} />
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${c.gradient} text-white shadow-[0_12px_24px_-12px_rgba(23,37,84,0.5)] transition-transform duration-300 group-hover:-translate-y-1 group-hover:rotate-[-5deg]`}>
                      <Icon name={c.icon} size={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-bold text-ink group-hover:text-brand">{c.name}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{count} tools</span>
                      </span>
                      <span className="mt-1.5 block text-[13px] leading-relaxed text-muted">{c.description}</span>
                      <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                        Explore category <Icon name="ArrowRight" size={13} className="transition-transform group-hover:translate-x-1" />
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </GsapReveal>
        </div>
      </section>

      {/* ---------- POPULAR ---------- */}
      <section className="container-ux py-16 sm:py-20">
        <GsapReveal>
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end" data-reveal>
            <div>
              <span className="chip"><Icon name="Star" size={13} /> Most popular</span>
              <h2 className="section-title mt-3">The classics, done properly</h2>
              <p className="mt-2 max-w-xl text-sm text-muted sm:text-[15px]">The everyday tools our users come back to again and again.</p>
            </div>
            <Link href="/tools?sort=popular" className="btn btn-secondary btn-sm self-start sm:self-auto">
              Browse all <Icon name="ArrowRight" size={14} />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-reveal>
            {popular.map((t) => (
              <ToolCard key={t.slug} tool={t} />
            ))}
          </div>
        </GsapReveal>
      </section>

      {/* ---------- FEATURED + AI ---------- */}
      <section className="relative overflow-hidden bg-gradient-to-b from-white via-blue-50/60 to-white py-16 sm:py-24">
        <div className="container-ux">
          <GsapReveal>
            <div className="grid gap-10 lg:grid-cols-[1fr_1fr]" data-reveal>
              <div>
                <span className="chip"><Icon name="Sparkles" size={13} /> Featured</span>
                <h2 className="section-title mt-3">Hand-picked heavy hitters</h2>
                <p className="mt-2 text-sm text-muted sm:text-[15px]">Polished tools with real processing, previews and downloads.</p>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {featured.slice(0, 4).map((t) => (
                    <ToolCard key={t.slug} tool={t} showCategory={false} />
                  ))}
                </div>
              </div>
              <div className="relative overflow-hidden rounded-[1.75rem] border border-indigo-100 bg-gradient-to-br from-[#1e1b4b] via-[#1d4ed8] to-[#0ea5e9] p-6 text-white shadow-[0_40px_80px_-30px_rgba(29,78,216,0.7)] sm:p-8">
                <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/15 blur-2xl" />
                <div className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-fuchsia-400/25 blur-3xl" />
                <div className="relative">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
                    <Icon name="Brain" size={13} /> AI Tools · {aiTools.length} tools
                  </span>
                  <h2 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">Smarter writing, without the guesswork</h2>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-blue-100">
                    Write emails and cover letters, analyze resumes, summarize essays, generate presentation decks and create images — most run locally with no API key.
                  </p>
                  <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                    {aiTools.slice(0, 8).map((t) => (
                      <Link key={t.slug} href={`/tools/${t.slug}`} className="group flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-medium text-white ring-1 ring-white/15 backdrop-blur transition-all hover:bg-white/20 hover:ring-white/30">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/15 transition-transform group-hover:scale-110"><Icon name={t.icon} size={15} /></span>
                        <span className="truncate">{t.name}</span>
                      </Link>
                    ))}
                  </div>
                  <Link href="/tools?category=ai" className="btn mt-6 bg-white text-brand-dark hover:bg-blue-50">
                    Explore AI tools <Icon name="ArrowRight" size={15} />
                  </Link>
                </div>
              </div>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-reveal>
              {featured.slice(4, 8).map((t) => (
                <ToolCard key={t.slug} tool={t} />
              ))}
            </div>
          </GsapReveal>
        </div>
      </section>

      {/* ---------- HOW IT WORKS ---------- */}
      <section className="container-ux py-16 sm:py-24" id="how-it-works">
        <GsapReveal>
          <div className="mx-auto mb-12 max-w-2xl text-center" data-reveal>
            <span className="chip"><Icon name="Play" size={13} /> How it works</span>
            <h2 className="section-title mt-3">From idea to result in three steps</h2>
            <p className="mt-3 text-sm text-muted sm:text-base">No installs. No tutorials. No learning curve.</p>
          </div>
          <div className="relative grid gap-6 md:grid-cols-3" data-reveal>
            <div className="pointer-events-none absolute left-[16%] right-[16%] top-10 hidden h-px bg-gradient-to-r from-blue-200 via-blue-400 to-blue-200 md:block" />
            {[
              { n: '01', icon: 'UserRoundPen', title: 'Create a free account', text: 'Sign up with your email in about 20 seconds. Verify it and every tool is unlocked — all of them, forever.' },
              { n: '02', icon: 'Search', title: 'Find and open a tool', text: 'Search or browse 15 categories. Drag in a file or type your input. Adjust the settings to fit your needs.' },
              { n: '03', icon: 'Download', title: 'Process and download', text: 'Watch the real processing, preview the result, then copy or download it. History and favorites are saved to your dashboard.' },
            ].map((s) => (
              <div key={s.n} className="card card-hover relative p-6">
                <div className="flex items-center justify-between">
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark text-white shadow-[0_14px_28px_-14px_rgba(37,99,235,0.8)]">
                    <Icon name={s.icon} size={24} />
                  </span>
                  <span className="text-4xl font-extrabold tracking-tight text-blue-100">{s.n}</span>
                </div>
                <h3 className="mt-5 text-lg font-bold text-ink">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
              </div>
            ))}
          </div>
        </GsapReveal>
      </section>

      {/* ---------- WHY UTILITYX ---------- */}
      <section className="relative overflow-hidden bg-white py-16 sm:py-24">
        <div className="container-ux">
          <GsapReveal>
            <div className="mx-auto mb-12 max-w-2xl text-center" data-reveal>
              <span className="chip"><Icon name="Heart" size={13} /> Why UTILITYX</span>
              <h2 className="section-title mt-3">Built to be genuinely useful</h2>
              <p className="mt-3 text-sm text-muted sm:text-base">Every tool works. Every result is real. Every user gets the same free access.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-reveal>
              {[
                { icon: 'Zap', title: 'Real processing, no fakes', text: 'No fake progress bars and no placeholder output. Files are processed with pdf-lib, PDF.js, Sharp, FFmpeg, ExcelJS, JSZip and the Web Crypto API.' },
                { icon: 'ShieldCheck', title: 'Privacy first', text: 'Browser-side tools never upload your data. Server files live in private storage, behind expiring links, and are deleted automatically.' },
                { icon: 'Gift', title: 'Free means free', text: 'No subscriptions, no credits, no locked features, no watermarks. Every registered user gets every tool.' },
                { icon: 'Smartphone', title: 'Fast on every device', text: 'Responsive layouts, keyboard shortcuts, PWA install and 3D effects that respect reduced-motion settings.' },
                { icon: 'History', title: 'Your work, remembered', text: 'History, favorites, saved results, notifications and recent jobs are stored in your private dashboard.' },
                { icon: 'Code2', title: 'Open and transparent', text: 'Powered by open-source libraries and public data sources. When a service needs an API key, the tool says so plainly.' },
              ].map((f) => (
                <div key={f.title} className="card card-hover group p-6">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand transition-all duration-300 group-hover:bg-gradient-to-br group-hover:from-brand group-hover:to-brand-dark group-hover:text-white">
                    <Icon name={f.icon} size={22} />
                  </span>
                  <h3 className="mt-4 text-[16px] font-bold text-ink">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
                </div>
              ))}
            </div>
          </GsapReveal>
        </div>
      </section>

      {/* ---------- PRIVACY & SECURITY ---------- */}
      <section className="container-ux py-16 sm:py-24" id="privacy">
        <GsapReveal>
          <div className="grid items-center gap-10 lg:grid-cols-2" data-reveal>
            <div>
              <span className="chip"><Icon name="ShieldCheck" size={13} /> Privacy & security</span>
              <h2 className="section-title mt-3">Your files are yours. Period.</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">
                We designed UTILITYX so you never have to wonder where your documents go. Files processed on the server are stored privately with random names, shared only through signed links that expire, and removed automatically after 24 hours.
              </p>
              <ul className="mt-6 space-y-3.5">
                {[
                  'Files are validated by type and size before processing. Executable and script types are blocked.',
                  'Download links are signed with HMAC-SHA256 and expire. Temporary files are cleaned up automatically.',
                  'Passwords are hashed with scrypt (64-byte key, random salt). Sessions use HTTP-only, SameSite cookies.',
                  'Cross-site request forgery is blocked by Origin checks; SQL uses parameterised statements everywhere.',
                  'Delete any file, clear your history, or delete your whole account and data from your dashboard.',
                ].map((p) => (
                  <li key={p} className="flex items-start gap-3 text-sm leading-relaxed text-slate-700">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Icon name="Check" size={12} strokeWidth={3} /></span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative">
              <div className="card relative overflow-hidden p-7">
                <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand-100 blur-3xl" />
                <div className="relative">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-bold text-ink"><Icon name="LockKeyhole" size={17} className="text-brand" /> Processing pipeline</span>
                    <span className="chip badge-success"><Icon name="CircleCheck" size={12} /> Private</span>
                  </div>
                  <div className="mt-6 space-y-3">
                    {[
                      { icon: 'Upload', title: 'Encrypted transport', sub: 'HTTPS + signed sessions' },
                      { icon: 'ShieldCheck', title: 'Type & size validation', sub: 'Blocked extensions rejected' },
                      { icon: 'Settings', title: 'Processing', sub: 'In-browser or isolated server worker' },
                      { icon: 'Download', title: 'Expiring download link', sub: 'HMAC signed, 60 minute tokens' },
                      { icon: 'Trash2', title: 'Automatic cleanup', sub: 'Deleted after 24 hours' },
                    ].map((row, i) => (
                      <div key={row.title} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
                        <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-brand shadow-sm"><Icon name={row.icon} size={17} /></span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-ink">{row.title}</p>
                          <p className="text-xs text-muted">{row.sub}</p>
                        </div>
                        <span className="text-xs font-bold text-slate-300">0{i + 1}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </GsapReveal>
      </section>

      {/* ---------- FAQ ---------- */}
      <section className="relative bg-white py-16 sm:py-24" id="faq">
        <div className="container-ux">
          <GsapReveal>
            <div className="mx-auto mb-10 max-w-2xl text-center" data-reveal>
              <span className="chip"><Icon name="CircleHelp" size={13} /> FAQs</span>
              <h2 className="section-title mt-3">Questions, answered honestly</h2>
            </div>
            <div className="mx-auto max-w-3xl space-y-3" data-reveal>
              {FAQS.map((f) => (
                <details key={f.q} className="group card overflow-hidden p-0 open:shadow-card-hover">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-ink marker:hidden [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-brand transition-transform duration-200 group-open:rotate-45">
                      <Icon name="Plus" size={15} />
                    </span>
                  </summary>
                  <div className="px-5 pb-5 text-sm leading-relaxed text-muted">{f.a}</div>
                </details>
              ))}
            </div>
          </GsapReveal>
        </div>
      </section>

      {/* ---------- FINAL CTA ---------- */}
      <section className="container-ux pb-4 pt-10 sm:pt-16">
        <GsapReveal>
          <div data-reveal className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-dark via-brand to-sky-500 px-6 py-14 text-center text-white shadow-[0_50px_100px_-40px_rgba(37,99,235,0.9)] sm:px-12 sm:py-16">
            <div className="pointer-events-none absolute inset-0 bg-grid opacity-20 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
            <div className="pointer-events-none absolute -left-16 -top-16 h-64 w-64 rounded-full bg-white/20 blur-3xl animate-blob" />
            <div className="pointer-events-none absolute -bottom-20 -right-10 h-72 w-72 rounded-full bg-sky-300/30 blur-3xl animate-blob [animation-delay:-7s]" />
            <div className="relative mx-auto max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur"><Icon name="Sparkles" size={13} /> {total} tools waiting for you</span>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-[2.6rem] sm:leading-[1.1]">Stop juggling tabs. Start using UTILITYX.</h2>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-blue-100 sm:text-base">
                Create your free account and get instant access to every tool in every category. No credit card. No limits. No cost.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href={user ? '/tools' : '/signup'} className="btn btn-lg w-full bg-white text-brand-dark shadow-[0_18px_36px_-14px_rgba(0,0,0,0.4)] hover:bg-blue-50 sm:w-auto">
                  {user ? 'Open the toolbox' : 'Create free account'} <Icon name="ArrowRight" size={18} />
                </Link>
                <Link href="/tools" className="btn btn-lg w-full border border-white/30 bg-white/10 text-white backdrop-blur hover:bg-white/20 sm:w-auto">
                  Browse tools first
                </Link>
              </div>
              <p className="mt-5 text-xs text-blue-100/90">Free forever · Works on mobile, tablet and desktop · Your data stays yours</p>
            </div>
          </div>
        </GsapReveal>
      </section>
    </>
  );
}
