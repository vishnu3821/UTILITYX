import net from 'node:net';
import tls from 'node:tls';

export interface MailResult {
  delivered: boolean;
  reason?: string;
}

export function smtpIsConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_PORT);
}

class LineReader {
  private buf = '';
  private lines: string[] = [];
  private waiters: ((line: string) => void)[] = [];
  private failure: Error | null = null;

  constructor(sock: net.Socket) {
    sock.on('data', (chunk: Buffer) => {
      this.buf += chunk.toString('utf8');
      let idx: number;
      while ((idx = this.buf.indexOf('\r\n')) !== -1) {
        const line = this.buf.slice(0, idx);
        this.buf = this.buf.slice(idx + 2);
        const w = this.waiters.shift();
        if (w) w(line);
        else this.lines.push(line);
      }
    });
    sock.on('error', (e) => this.fail(e));
    sock.on('timeout', () => this.fail(new Error('SMTP connection timed out')));
    sock.on('close', () => this.fail(new Error('SMTP connection closed unexpectedly')));
  }

  private fail(e: Error) {
    this.failure = this.failure || e;
    while (this.waiters.length) {
      const w = this.waiters.shift()!;
      w('__ERROR__');
    }
  }

  next(timeoutMs = 15000): Promise<string> {
    const existing = this.lines.shift();
    if (existing !== undefined) return Promise.resolve(existing);
    if (this.failure) return Promise.resolve('__ERROR__');
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve('__ERROR__'), timeoutMs);
      this.waiters.push((line) => {
        clearTimeout(timer);
        resolve(line);
      });
    });
  }
}

/** Minimal SMTP client with STARTTLS support. Uses only Node built-ins. */
async function sendSmtp(to: string, subject: string, text: string, html?: string): Promise<MailResult> {
  const host = process.env.SMTP_HOST!;
  const port = Number(process.env.SMTP_PORT);
  const user = process.env.SMTP_USER || '';
  const pass = process.env.SMTP_PASS || '';
  const from = process.env.SMTP_FROM || 'UTILITYX <no-reply@utilityx.local>';
  const secure = port === 465;

  let sock: net.Socket = await new Promise((resolve, reject) => {
    const s = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    s.setTimeout(15000);
    s.once(secure ? 'secureConnect' : 'connect', () => resolve(s));
    s.once('error', reject);
    s.once('timeout', () => reject(new Error('SMTP connection timed out')));
  });

  let reader = new LineReader(sock);
  const send = (line: string) => sock.write(line + '\r\n');
  const read = async (): Promise<string> => {
    const line = await reader.next();
    if (line === '__ERROR__') throw new Error('SMTP connection failed or timed out');
    return line;
  };
  const expect = async (codes: number[]): Promise<string> => {
    const line = await read();
    const code = parseInt(line.slice(0, 3), 10);
    if (!codes.includes(code)) throw new Error(`SMTP rejected the request: ${line}`);
    return line;
  };
  const readMulti = async (): Promise<string[]> => {
    const out: string[] = [];
    for (;;) {
      const line = await read();
      out.push(line);
      if (/^\d{3} /.test(line)) return out;
    }
  };

  try {
    await expect([220]);
    send('EHLO utilityx.local');
    let ehlo = (await readMulti()).join('\n');
    if (!secure && /\bSTARTTLS\b/i.test(ehlo)) {
      send('STARTTLS');
      await expect([220]);
      sock = await new Promise((resolve, reject) => {
        const t = tls.connect({ socket: sock as net.Socket, servername: host }, () => resolve(t));
        t.once('error', reject);
      });
      sock.setTimeout(15000);
      reader = new LineReader(sock);
      send('EHLO utilityx.local');
      ehlo = (await readMulti()).join('\n');
    }
    if (user && pass) {
      send('AUTH LOGIN');
      await expect([334]);
      send(Buffer.from(user).toString('base64'));
      await expect([334]);
      send(Buffer.from(pass).toString('base64'));
      await expect([235]);
    }
    send(`MAIL FROM:<${extractAddress(from)}>`);
    await expect([250]);
    send(`RCPT TO:<${to}>`);
    await expect([250, 251]);
    send('DATA');
    await expect([354]);
    const headers = [
      `From: ${from}`,
      `To: ${to}`,
      `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
      'MIME-Version: 1.0',
      `Date: ${new Date().toUTCString()}`,
    ];
    let body: string;
    if (html) {
      const boundary = `ux_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      body = [
        ...headers,
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        '',
        `--${boundary}`,
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        Buffer.from(text, 'utf8').toString('base64'),
        '',
        `--${boundary}`,
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        Buffer.from(html, 'utf8').toString('base64'),
        '',
        `--${boundary}--`,
      ].join('\r\n');
    } else {
      body = [
        ...headers,
        'Content-Type: text/plain; charset=UTF-8',
        '',
        text.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..'),
      ].join('\r\n');
    }
    send(body + '\r\n.');
    await expect([250]);
    send('QUIT');
    sock.end();
    return { delivered: true };
  } catch (e) {
    sock.destroy();
    return { delivered: false, reason: (e as Error).message };
  }
}

function extractAddress(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return m ? m[1] : from;
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function buildBrandedEmailHtml(opts: {
  badge?: string;
  heading: string;
  greeting: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
}): string {
  const paragraphs = opts.body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#334155;">${escHtml(p)}</p>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#1d4ed8 0%,#2563eb 60%,#0ea5e9 100%);padding:24px 32px;">
              <span style="display:inline-block;font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">UTILITY<span style="color:#bae6fd;">X</span></span>
              ${opts.badge ? `<span style="display:inline-block;margin-left:10px;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,0.18);font-size:11px;font-weight:700;color:#ffffff;vertical-align:middle;">${escHtml(opts.badge)}</span>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 8px;font-size:14px;font-weight:600;color:#64748b;">${escHtml(opts.greeting)}</p>
              <h1 style="margin:0 0 18px;font-size:22px;font-weight:800;line-height:1.3;color:#0f172a;">${escHtml(opts.heading)}</h1>
              ${paragraphs}
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 8px;">
                <tr>
                  <td style="border-radius:10px;background-color:#2563eb;">
                    <a href="${escHtml(opts.ctaUrl)}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">${escHtml(opts.ctaLabel)} &rarr;</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 32px;font-size:12px;line-height:1.5;color:#64748b;">
              Sent by <strong style="color:#0f172a;">UTILITYX</strong> &middot; One Platform. Every Tool. Zero Cost.<br>
              Need help? Reply to <a href="mailto:2300033040cseh@gmail.com" style="color:#2563eb;text-decoration:none;">2300033040cseh@gmail.com</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendMail(to: string, subject: string, text: string, html?: string): Promise<MailResult> {
  if (!smtpIsConfigured()) {
    console.log(`[mail:not-configured] To: ${to} | Subject: ${subject}\n${text}`);
    return { delivered: false, reason: 'SMTP is not configured on this server.' };
  }
  try {
    return await sendSmtp(to, subject, text, html);
  } catch (e) {
    return { delivered: false, reason: (e as Error).message };
  }
}
