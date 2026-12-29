import { getDb } from '@/lib/server/db';
import { TOOLS } from '@/lib/tools/registry';
import { smtpIsConfigured } from '@/lib/server/mail';
import { runCommand } from '@/lib/server/processors/pdf';
import { ok, fail } from '@/lib/server/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    let dbOk = false;
    try {
      const db = await getDb();
      dbOk = !!((await db.prepare('SELECT 1 AS ok').get()) as { ok: number } | undefined);
    } catch {
      dbOk = false;
    }
    let pikepdf = false;
    try {
      pikepdf = (await runCommand(process.env.PYTHON_PATH || 'python3', ['-c', 'import pikepdf'], { timeoutMs: 8000 })).code === 0;
    } catch {
      pikepdf = false;
    }
    let ffmpeg = false;
    try {
      ffmpeg = (await runCommand(process.env.FFMPEG_PATH || 'ffmpeg', ['-version'], { timeoutMs: 8000 })).code === 0;
    } catch {
      ffmpeg = false;
    }
    return ok({
      status: dbOk ? 'ok' : 'degraded',
      tools: TOOLS.length,
      database: dbOk,
      features: {
        emailDelivery: smtpIsConfigured(),
        aiChatbot: !!process.env.OPENAI_API_KEY,
        pdfEncryption: pikepdf,
        mediaProcessing: ffmpeg,
      },
    });
  } catch (e) {
    return fail(e);
  }
}
