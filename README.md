# UTILITYX — One Platform. Every Tool. Zero Cost.

UTILITYX is a complete, production-ready platform with **157 working online tools** across **15 categories**. Every tool is free for registered users. Guests can browse tools and descriptions, but tools require a free account.

- **Landing page:** animated 3D hero (Three.js, React Three Fiber, Drei), Framer Motion and GSAP reveals, WebGL fallback, reduced-motion support, dark-navy/blue premium theme.
- **Tools:** a central registry (`src/lib/tools/registry.ts` → `catalog/*.ts`) drives every page, API and admin screen. No duplicate implementations.
- **Processing:** client-side processing where practical (canvas, Web Crypto, pdf-lib for invoices, MediaRecorder, SpeechSynthesis, Web Speech API) and server-side processors for PDF/media/office/ZIP/Excel work.
- **Accounts:** signup, login, email verification, password reset, sessions, profile, favorites, history, saved results, notifications, support tickets, data export and account deletion.
- **Admin portal:** `/admin` — analytics, users, tools, categories, processing jobs, feedback, tickets, files, audit logs and system settings. Admin access is server-side role-based and can never be obtained through signup.

## Status (honest summary)

| Area | Status |
| --- | --- |
| Landing page, navigation, search, categories, tool directory | Built and served (`/`, `/tools`, `/categories`). |
| 157 tool pages | Built and typechecked. Engine implementations exist for all 157 (43 engines). |
| Server processing (PDF, media, office, ZIP, Excel, PPTX, minifiers, translator) | All 29 server-runtime tools were exercised end-to-end against the running production build with real files, except the key-gated AI Chatbot (verified to return a clear 503 without `OPENAI_API_KEY`). |
| Client tools | Typechecked and bundled; core pure logic is unit-tested (31 Vitest tests). Not every one of the 130+ browser tools was clicked through in a real browser in this environment. |
| Auth, dashboard, admin | Verified through the REST API and HTTP status checks (redirects, 401/403, protected pages). UI was not visually reviewed. |
| Playwright E2E | Written (`tests/e2e`) but **not run** here because Playwright browsers are not installed in this sandbox. Run `npx playwright install chromium` first. |
| Database | **SQLite** via Node's built-in `node:sqlite` (`data/utilityx.db`). PostgreSQL is not installed in this environment; all DB code is isolated in `src/lib/server/db.ts`. |
| Queue | **Not implemented.** Server processors run synchronously inside the API request and every job is recorded in `processing_jobs`. Redis/BullMQ are not installed; a cleanup worker runs as a cron-style script (`workers/cleanup.mjs`). |
| Email | Built-in minimal SMTP client. Without `SMTP_*` settings, verification/reset links are shown on screen (development mode) and logged. |
| AI Chatbot | **Needs `OPENAI_API_KEY`** (and optional `OPENAI_BASE_URL`, `OPENAI_MODEL`). Without a key it returns a clear 503 message. All other "AI" tools are local deterministic algorithms (extractive summarizer, templates, outline builder, resume scoring) and say so. |
| Translator | Uses the free public MyMemory API from the server. 500 characters per request, daily quota shared globally; quota errors are shown honestly. |
| PDF protect/unlock/compress | Uses `pikepdf` through `python3` (see `.env.example`). Install with `pip install pikepdf`. |
| Video/audio | Uses `ffmpeg` (`FFMPEG_PATH`, default `/opt/freebuff/ffmpeg/bin/ffmpeg`). |

See [docs/TOOL_STATUS.md](docs/TOOL_STATUS.md) for the status of every tool, and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for deployment.

## Tech stack

- Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- Three.js, @react-three/fiber, @react-three/drei, framer-motion, gsap, lucide-react
- pdf-lib, pdfjs-dist, sharp, ffmpeg, exceljs, jszip, docx, pptxgenjs, mammoth, papaparse, qrcode, bwip-js, jsqr, exifr, heic2any, marked + dompurify, js-beautify, terser, clean-css, spark-md5
- node:sqlite for storage, zod for validation, vitest for unit tests, @playwright/test for E2E

## Project structure

```
src/
  app/                 pages (landing, /tools, /categories, auth, /dashboard, /admin) and /api/v1 routes
  components/          layout, landing, tools engines, dashboard, admin, auth, ui icons
  lib/
    tools/             central registry, catalog (15 files), pure compute/text/writing logic
    server/            db, auth, api helpers, files, mail, url, processors/ (pdf, pdfops, media, office)
  types/               vendor type declarations
workers/cleanup.mjs    removes expired files, sessions, email tokens and old jobs
tests/unit             Vitest tests (registry, math, compute, text/writing)
tests/e2e              Playwright smoke tests
scripts/smoke.sh       curl-based API smoke test for a running server
docs/                  DEPLOYMENT.md, TOOL_STATUS.md
public/                PWA manifest, service worker and icons
```

## Run locally

```bash
npm install
cp .env.example .env          # optional in development; defaults work
npm run dev                   # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start                 # serves on 0.0.0.0:3000
```

The first request creates `data/utilityx.db` and bootstraps the admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (defaults `admin@utilityx.local` / `ChangeThisAdminPass123!` — change these in production).

## Tests and checks

```bash
npm run lint                  # tsc --noEmit
npm test                      # vitest run (31 tests)
npm run test:e2e              # playwright (needs npx playwright install chromium)
BASE=http://127.0.0.1:3000 bash scripts/smoke.sh   # API smoke test against a running server
node workers/cleanup.mjs      # cleanup run (use node workers/cleanup.mjs --loop for a worker)
```

## Environment variables

| Variable | Purpose |
| --- | --- |
| `APP_SECRET` | Signs expiring download links. Set a long random value in production. |
| `NEXT_PUBLIC_APP_URL` | Public URL used in emails/links. |
| `DATA_DIR` | Folder for the SQLite DB and private uploads (default `./data`). |
| `FFMPEG_PATH`, `FFPROBE_PATH` | ffmpeg binaries for media tools. |
| `PYTHON_PATH` | Python with `pikepdf` installed (PDF protect/unlock/compress). |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin bootstrap on first DB creation. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Email delivery. |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` | AI Chatbot (any OpenAI-compatible endpoint). |
| `REDIS_URL` | Reserved; not used by the current synchronous processor. |

Secrets stay on the server. Nothing secret is sent to the browser; the admin settings page only reports whether an integration is configured.

## Security notes

- Passwords: scrypt with per-user salt. Sessions: random 256-bit token, only its SHA-256 hash is stored, `HttpOnly` `SameSite=Lax` cookie.
- CSRF: Origin check on every mutating API request. Input validation with zod on all endpoints.
- Files: type/size validation, random storage keys outside `public/`, private downloads through `/api/v1/files/[id]/download` with signed, expiring URLs; files expire after the configured lifetime and are cleaned up.
- Rate limiting on auth, processing and AI routes (in-memory fixed window per instance).
- Audit log for auth events and admin actions. Account deletion and JSON data export are available in Dashboard → Settings.
- No malware scanner is installed in this environment; do not claim antivirus scanning.

## Known limitations

1. **PostgreSQL / Redis / BullMQ** are not available here. The app uses SQLite and synchronous jobs. The code is structured so `src/lib/server/db.ts` and `src/app/api/v1/process/route.ts` can be swapped to Postgres and a queue later.
2. **Playwright browsers** are not installed; E2E specs are provided but unexecuted.
3. `python3` + `pikepdf` is installed at the system level for this session; a fresh machine needs `pip install pikepdf`.
4. The "AI" tools other than the Chatbot and Translator are deterministic local algorithms, not large language models, and the UI says so.
5. The Image Generator is procedural seeded canvas art, not a diffusion model, and the UI says so.
6. Speech-to-text depends on the browser's Web Speech API (usually online) and is unavailable in some browsers; the tool says so.
7. The Internet Speed Test measures the connection to the UTILITYX server, not to an arbitrary speed-test network.
