import { NextRequest } from 'next/server';
import { getTool, TOOLS } from '@/lib/tools/registry';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { requireUser, ok, fail, ApiError, assertSameOrigin, rateLimit } from '@/lib/server/api';
import { validateUpload, saveBuffer, downloadUrl, maxUploadMb } from '@/lib/server/files';
import { runProcessor, type ProcessorFile } from '@/lib/server/processors';
import { cleanupExpiredFiles } from '@/lib/server/files';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const started = Date.now();
  let jobId: string | null = null;
  try {
    assertSameOrigin(req);
    const user = await requireUser({ verified: true });
    rateLimit(`process:${user.id}`, 40, 5 * 60 * 1000);
    // Opportunistic cleanup of expired temporary files.
    try {
      cleanupExpiredFiles();
    } catch {
      /* ignore */
    }

    const contentType = req.headers.get('content-type') || '';
    let slug = '';
    let options: Record<string, string> = {};
    let files: ProcessorFile[] = [];

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      slug = String(form.get('tool') || '');
      const rawOptions = form.get('options');
      if (typeof rawOptions === 'string' && rawOptions) {
        try {
          const parsed = JSON.parse(rawOptions);
          if (parsed && typeof parsed === 'object') {
            for (const [k, v] of Object.entries(parsed)) {
              if (typeof k === 'string' && k.length < 60 && v !== null && v !== undefined) options[k] = String(v).slice(0, 200000);
            }
          }
        } catch {
          throw new ApiError('Invalid options payload.', 400, 'invalid_options');
        }
      }
      const entries = form.getAll('files');
      for (const entry of entries) {
        if (typeof entry === 'string') continue;
        const f = entry as File;
        if (f.size === 0 && !f.name) continue;
        files.push({ name: f.name || 'file', mime: f.type || 'application/octet-stream', buffer: Buffer.alloc(0), } as ProcessorFile);
        files[files.length - 1].buffer = Buffer.from(await f.arrayBuffer());
      }
    } else {
      const body = await req.json();
      slug = String(body.tool || '');
      if (body.options && typeof body.options === 'object') {
        for (const [k, v] of Object.entries(body.options)) {
          if (typeof k === 'string' && k.length < 60 && v !== null && v !== undefined) options[k] = String(v).slice(0, 200000);
        }
      }
    }

    const tool = getTool(slug);
    if (!tool) throw new ApiError('Unknown tool.', 404, 'unknown_tool');
    if (tool.runtime !== 'server') throw new ApiError('This tool runs in your browser and does not use the processing API.', 400, 'client_tool');
    const db = await getDb();
    const dbTool = (await db.prepare('SELECT enabled, status FROM tools WHERE id = ?').get(tool.id)) as { enabled: number; status: string } | undefined;
    if (dbTool && !dbTool.enabled) throw new ApiError('This tool is temporarily disabled by the administrator.', 403, 'tool_disabled');
    if (dbTool?.status === 'maintenance') throw new ApiError('This tool is currently under maintenance.', 403, 'tool_maintenance');
    if (dbTool?.status === 'coming_soon') throw new ApiError('This tool is coming soon.', 403, 'tool_coming_soon');

    const maxFiles = tool.maxFiles ?? 1;
    if (files.length > maxFiles) throw new ApiError(`This tool accepts up to ${maxFiles} file${maxFiles === 1 ? '' : 's'}.`, 400, 'too_many_files');
    // Presentation Maker is the only server tool without an input file; its processor is registered as "ai:pptx".
    const opName = tool.op || (tool.id === 'ai-presentation-maker' ? 'ai:pptx' : tool.id);
    const needsFile = opName !== 'ai:pptx';
    if (needsFile && files.length === 0) throw new ApiError('Please add at least one file.', 400, 'missing_file');
    if (!needsFile && files.length) throw new ApiError('This tool does not take files.', 400, 'unexpected_file');
    const globalMaxMb = await maxUploadMb();
    const maxMb = Math.min(tool.maxSizeMb ?? globalMaxMb, globalMaxMb);
    for (const f of files) validateUpload({ name: f.name, size: f.buffer.length, type: f.mime }, maxMb);

    jobId = newId('job');
    await db.prepare(
      'INSERT INTO processing_jobs(id, user_id, tool_id, status, input_files, created_at, started_at, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(jobId, user.id, tool.id, 'processing', JSON.stringify(files.map((f) => ({ name: f.name, size: f.buffer.length, mime: f.mime }))), nowIso(), nowIso(), JSON.stringify({ options: Object.keys(options) }));

    try {
      const result = await runProcessor(opName, files, options);
      const saved = await saveBuffer({ userId: user.id, name: result.filename, mime: result.mime, buffer: result.buffer, isOutput: true });
      const durationMs = Date.now() - started;
      await db.prepare("UPDATE processing_jobs SET status = 'completed', output_file_id = ?, output_name = ?, duration_ms = ?, finished_at = ?, meta = ? WHERE id = ?").run(
        saved.id, result.filename, durationMs, nowIso(), JSON.stringify({ ...(result.meta || {}), note: result.note || '' }), jobId
      );
      await db.prepare('INSERT INTO history(id, user_id, tool_id, summary, status, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        newId('his'), user.id, tool.id, `${result.filename} · ${(result.buffer.length / 1024).toFixed(1)} KB`, 'success', durationMs, nowIso()
      );
      await db.prepare('UPDATE tools SET uses = uses + 1 WHERE id = ?').run(tool.id);
      return ok({
        jobId,
        outputFileId: saved.id,
        filename: result.filename,
        mime: result.mime,
        size: result.buffer.length,
        inputBytes: files.reduce((s, f) => s + f.buffer.length, 0),
        durationMs,
        meta: result.meta || {},
        note: result.note || '',
        table: result.table || null,
        downloadUrl: downloadUrl(saved.id, 60),
        expiresAt: saved.expires_at,
      });
    } catch (e) {
      const durationMs = Date.now() - started;
      const message = e instanceof ApiError ? e.message : 'Processing failed unexpectedly.';
      await db.prepare("UPDATE processing_jobs SET status = 'failed', error = ?, duration_ms = ?, finished_at = ? WHERE id = ?").run(message.slice(0, 500), durationMs, nowIso(), jobId);
      await db.prepare('INSERT INTO history(id, user_id, tool_id, summary, status, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        newId('his'), user.id, tool.id, message.slice(0, 180), 'failed', durationMs, nowIso()
      );
      await db.prepare('UPDATE tools SET uses = uses + 1 WHERE id = ?').run(tool.id);
      throw e;
    }
  } catch (e) {
    return fail(e);
  }
}

export async function GET() {
  try {
    return ok({ tools: TOOLS.filter((t) => t.runtime === 'server').map((t) => t.id) });
  } catch (e) {
    return fail(e);
  }
}
