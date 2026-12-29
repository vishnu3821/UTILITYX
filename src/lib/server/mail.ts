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
async function sendSmtp(to: string, subject: string, text: string): Promise<MailResult> {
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
    const body = [
      `From: ${from}`,
      `To: ${to}`,
      `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      `Date: ${new Date().toUTCString()}`,
      '',
      text.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..'),
    ].join('\r\n');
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

export async function sendMail(to: string, subject: string, text: string): Promise<MailResult> {
  if (!smtpIsConfigured()) {
    console.log(`[mail:not-configured] To: ${to} | Subject: ${subject}\n${text}`);
    return { delivered: false, reason: 'SMTP is not configured on this server.' };
  }
  try {
    return await sendSmtp(to, subject, text);
  } catch (e) {
    return { delivered: false, reason: (e as Error).message };
  }
}
