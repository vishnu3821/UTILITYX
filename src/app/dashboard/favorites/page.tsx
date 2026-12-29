import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import ToolCard from '@/components/tools/ToolCard';
import { getCurrentUser } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { getTool } from '@/lib/tools/registry';

export const dynamic = 'force-dynamic';

export default async function FavoritesPage() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) redirect('/login?next=/dashboard');
  const db = await getDb();
  const rows = (await db.prepare('SELECT tool_id, created_at FROM favorites WHERE user_id = ? ORDER BY created_at DESC').all(user.id)) as { tool_id: string; created_at: string }[];
  const tools = rows.map((r) => getTool(r.tool_id)).filter((t): t is NonNullable<typeof t> => !!t);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-ink"><Icon name="Heart" size={22} className="text-brand" /> Favorite tools</h1>
          <p className="mt-1 text-sm text-muted">{tools.length} saved tool{tools.length === 1 ? '' : 's'}. Remove one by opening it and pressing “Saved to favorites”.</p>
        </div>
        <Link href="/tools" className="btn btn-secondary btn-sm"><Icon name="Plus" size={14} /> Find more tools</Link>
      </div>
      {tools.length === 0 ? (
        <div className="card p-10 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-rose-400"><Icon name="Heart" size={26} /></span>
          <h2 className="mt-3 text-lg font-bold text-ink">No favorites yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Open a tool and press “Add to favorites” to pin it here for quick access.</p>
          <Link href="/tools" className="btn btn-primary mt-4"><Icon name="Wrench" size={15} /> Browse tools</Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tools.map((t) => <ToolCard key={t.id} tool={t} />)}
        </div>
      )}
    </div>
  );
}
