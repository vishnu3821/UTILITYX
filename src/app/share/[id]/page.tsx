import Link from 'next/link';
import { getDb } from '@/lib/server/db';
import { getTool } from '@/lib/tools/registry';
import { Icon } from '@/components/ui/Icon';
import { ShareActions } from '@/components/share/ShareActions';

export const dynamic = 'force-dynamic';

interface SharedRow {
  share_id: string;
  expires_at: string | null;
  shared_at: string;
  tool_id: string;
  title: string;
  content: string;
}

export default async function SharedResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  const row = (await db
    .prepare(
      `SELECT sh.id AS share_id, sh.expires_at, sh.created_at AS shared_at, sr.tool_id, sr.title, sr.content
       FROM shared_results sh
       JOIN saved_results sr ON sr.id = sh.result_id
       WHERE sh.id = ?`
    )
    .get(id)) as SharedRow | undefined;

  const expired = row?.expires_at ? new Date(row.expires_at).getTime() < Date.now() : false;

  if (!row || expired) {
    return (
      <div className="container-page py-16">
        <div className="mx-auto max-w-lg card p-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-500">
            <Icon name="Link2Off" size={26} />
          </span>
          <h1 className="mt-4 text-xl font-extrabold text-ink">Share link unavailable</h1>
          <p className="mt-2 text-sm text-muted">
            {expired ? 'This shared result link has expired.' : 'This shared result link does not exist or was revoked by its owner.'}
          </p>
          <Link href="/tools" className="btn btn-primary btn-sm mt-5">
            <Icon name="ArrowRight" size={15} /> Explore UTILITYX tools
          </Link>
        </div>
      </div>
    );
  }

  const toolName = getTool(row.tool_id)?.name || row.tool_id;

  return (
    <div className="container-page py-10">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="card overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-linear-to-r from-brand-50/70 to-white px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip badge-success">Shared result</span>
                <span className="text-xs font-semibold text-muted">{toolName}</span>
                {row.expires_at && (
                  <span className="text-xs text-muted">· expires {new Date(row.expires_at).toLocaleString()}</span>
                )}
              </div>
              <h1 className="mt-1.5 truncate text-xl font-extrabold tracking-tight text-ink">{row.title}</h1>
            </div>
            <ShareActions title={row.title} content={row.content} />
          </div>
          <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap wrap-break-word bg-slate-50/60 p-5 font-mono text-[13px] leading-relaxed text-slate-800 scrollbar-thin">
            {row.content}
          </pre>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>Shared via UTILITYX</span>
          <Link href={`/tools/${row.tool_id}`} className="font-semibold text-brand hover:underline">
            Open {toolName} →
          </Link>
        </div>
      </div>
    </div>
  );
}
