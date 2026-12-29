# UTILITYX deployment guide

## 1. Requirements

- Node.js **22.5 or newer** (Node 24 recommended — `node:sqlite` is used). Node 22 needs `--experimental-sqlite`.
- `ffmpeg` and `ffprobe` binaries (for video/audio tools).
- `python3` with `pikepdf` (for PDF protect/unlock/compress): `pip install pikepdf`
- A persistent disk/folder for `DATA_DIR` (database + private uploads).
- Optional: SMTP server, OpenAI-compatible API key.

## 2. Install and build

```bash
npm ci
cp .env.example .env      # edit values
npm run build
npm run start             # next start -p 3000 -H 0.0.0.0
```

Put a reverse proxy (Nginx, Caddy, Cloudflare Tunnel, etc.) in front for HTTPS. Cookies are `Secure` automatically when served over HTTPS in production, and the Web Crypto / camera / microphone features need HTTPS (or localhost).

## 3. Environment variables

| Name | Required | Notes |
| --- | --- | --- |
| `APP_SECRET` | Production: yes | Long random string. Used to sign download URLs. Change it to invalidate old links. |
| `NEXT_PUBLIC_APP_URL` | Recommended | `https://your-domain` — used for email links when the request host is not available. |
| `DATA_DIR` | No | Default `./data`. Contains `utilityx.db` and `uploads/`. Back this up. |
| `FFMPEG_PATH` / `FFPROBE_PATH` | No | Defaults to `/opt/freebuff/ffmpeg/bin/ffmpeg` and `.../ffprobe`. Set to your binary paths. |
| `PYTHON_PATH` | No | Default `python3`. Must have `pikepdf`. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Production: change | Used only when the database is created. Default `admin@utilityx.local` / `ChangeThisAdminPass123!`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | No | If unset, verification and password reset links are shown on screen instead of emailed. |
| `OPENAI_API_KEY` | No | Enables the AI Chatbot. If unset, the Chatbot page reports that it is not configured (HTTP 503). |
| `OPENAI_BASE_URL`, `OPENAI_MODEL` | No | Defaults `https://api.openai.com/v1`, `gpt-4o-mini`. Works with OpenRouter, Groq, Ollama and other compatible endpoints. |
| `REDIS_URL` | No | Reserved. Not used by the current synchronous processor. |

Never commit `.env`. Secrets are read only on the server.

## 4. Database

- Engine: SQLite through Node's built-in `node:sqlite` (`data/utilityx.db`), WAL mode.
- Schema and migrations are created automatically on first use (`src/lib/server/db.ts`): `users`, `roles`, `sessions`, `email_tokens`, `categories`, `tools`, `favorites`, `history`, `files`, `processing_jobs`, `saved_results`, `feedback`, `notifications`, `support_tickets`, `audit_logs`, `settings`.
- The admin user is created only by the bootstrap step. Signup always creates role `user`.
- **About PostgreSQL:** the original brief asks for PostgreSQL and Redis/BullMQ. This environment did not have those services, so the implementation uses the built-in SQLite driver and synchronous job processing. All SQL is isolated in `src/lib/server/db.ts` and the processing route, so a Postgres + queue migration is a contained change. Do not describe the current deployment as using Postgres/Redis.

## 5. Background cleanup worker

Files are stored privately under `DATA_DIR/uploads` with an expiry time. The API performs opportunistic cleanup, and you should also run the worker:

```bash
# one-shot (cron every 15 minutes)
*/15 * * * * cd /srv/utilityx && node workers/cleanup.mjs >> /var/log/utilityx-cleanup.log 2>&1

# or as a long-running process
node workers/cleanup.mjs --loop      # interval: CLEANUP_INTERVAL_MS (default 900000)
```

The worker deletes expired uploads from disk, marks file rows deleted, removes expired sessions and email tokens and trims completed/failed jobs older than 90 days.

## 6. Health check and monitoring

- `GET /api/v1/health` → `{ status: "ok", tools: 157, database: true, features: { emailDelivery, aiChatbot, pdfEncryption, mediaProcessing } }`
- Use this endpoint for uptime checks and for the Playwright `webServer` probe.
- Admin → System settings shows the configuration status of integrations.

## 7. Reverse proxy notes

- Forward `Host` and `X-Forwarded-Host`/`X-Forwarded-For` headers; the CSRF Origin check compares the `Origin` host with the request host (comma-separated forwarded hosts are handled).
- Allow request bodies of at least 25 MB (`experimental.serverActions.bodySizeLimit` is 25 MB; upload size is also limited by the admin setting `max_upload_mb`, default 50 MB, capped by `MAX_UPLOAD_MB`).
- Do not cache `/api/*`. Static assets and the service worker (`/sw.js`) are fine to cache; `sw.js` is served with `no-cache`.

## 8. After deployment checklist

1. Set `APP_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_APP_URL`.
2. Confirm `/api/v1/health` shows `pdfEncryption: true` and `mediaProcessing: true`.
3. Sign in as admin at `/admin`, change nothing urgent, check Users/Tools pages load.
4. Sign up a test user, open the verification link (or configure SMTP), run a server tool (PDF merge) and a client tool (Word Counter).
5. Run `BASE=https://your-domain bash scripts/smoke.sh` (it creates a test user and files) or a manual check.
6. Schedule `workers/cleanup.mjs`.
7. Optional: set `OPENAI_API_KEY` to enable the AI Chatbot; configure SMTP for real email delivery.
8. Back up `DATA_DIR/utilityx.db` (and keep `uploads/` on persistent storage).

## 9. Tests

```bash
npm run lint        # TypeScript, no errors
npm test            # Vitest: 31 unit tests
npx playwright install chromium && npm run test:e2e   # browser smoke tests (needs a running server or lets Playwright start it)
```

The Playwright specs create accounts with unique `e2e-<timestamp>@example.com` addresses, so they can be re-run against a test database.
