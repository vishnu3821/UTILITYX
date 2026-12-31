import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { CATEGORIES } from '@/lib/categories';
import { TOOLS } from '@/lib/tools/registry';

const YEAR = new Date().getFullYear();

export default function Footer() {
  const popular = TOOLS.filter((t) => t.popular).slice(0, 8);
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-blue-100 bg-white">
      <div className="pointer-events-none absolute -left-24 top-0 h-72 w-72 rounded-full bg-blue-100/50 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-sky-100/60 blur-3xl" />
      <div className="container-ux relative py-14">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-linear-to-br from-brand to-brand-dark text-white shadow-[0_10px_20px_-8px_rgba(37,99,235,0.7)]">
                <Icon name="Layers" size={20} strokeWidth={2.4} />
              </span>
              <span className="text-xl font-extrabold tracking-tight text-ink">UTILITY<span className="text-brand">X</span></span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
              One Platform. Every Tool. Zero Cost. {TOOLS.length} real, working tools across {CATEGORIES.length} categories — free for every registered user, forever.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="chip"><Icon name="ShieldCheck" size={13} /> Private by design</span>
              <span className="chip"><Icon name="Zap" size={13} /> No watermark</span>
              <span className="chip"><Icon name="Heart" size={13} /> No paywalls</span>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">Popular tools</h3>
            <ul className="mt-4 space-y-2.5">
              {popular.map((t) => (
                <li key={t.slug}>
                  <Link href={`/tools/${t.slug}`} className="text-sm text-muted transition-colors hover:text-brand">{t.name}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">Categories</h3>
            <ul className="mt-4 grid grid-cols-1 gap-2.5">
              {CATEGORIES.slice(0, 8).map((c) => (
                <li key={c.id}>
                  <Link href={`/tools?category=${c.id}`} className="text-sm text-muted transition-colors hover:text-brand">{c.name}</Link>
                </li>
              ))}
            </ul>
            <Link href="/categories" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
              All categories <Icon name="ArrowRight" size={14} />
            </Link>
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">Platform</h3>
            <ul className="mt-4 space-y-2.5">
              <li><Link href="/tools" className="text-sm text-muted transition-colors hover:text-brand">All tools</Link></li>
              <li><Link href="/tools?category=ai" className="text-sm text-muted transition-colors hover:text-brand">AI tools</Link></li>
              <li><Link href="/signup" className="text-sm text-muted transition-colors hover:text-brand">Create free account</Link></li>
              <li><Link href="/login" className="text-sm text-muted transition-colors hover:text-brand">Log in</Link></li>
              <li><Link href="/dashboard" className="text-sm text-muted transition-colors hover:text-brand">Dashboard</Link></li>
              <li><a href="mailto:2300033040cseh@gmail.com" className="text-sm text-muted transition-colors hover:text-brand">Help &amp; support · 2300033040cseh@gmail.com</a></li>
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {YEAR} UTILITYX. Free for everyone. Designed by Vishnu Prabhakar❤️</p>
          <p className="flex items-center gap-4">
            <Link href="/#privacy" className="hover:text-brand">Privacy & security</Link>
            <Link href="/#faq" className="hover:text-brand">FAQs</Link>
            <Link href="/api/v1/health" className="hover:text-brand">System status</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
