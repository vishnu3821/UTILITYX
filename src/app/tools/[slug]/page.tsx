import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ToolWorkspace from '@/components/tools/ToolWorkspace';
import { getTool, TOOLS } from '@/lib/tools/registry';
import type { ToolStatus } from '@/lib/tools/types';
import { getOptionalUser } from '@/lib/server/api';
import { getDb } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return { title: 'Tool not found' };
  return {
    title: `${tool.name} — Free Online Tool`,
    description: tool.description,
    keywords: tool.keywords,
    alternates: { canonical: `/tools/${tool.slug}` },
  };
}

export async function generateStaticParams() {
  return TOOLS.map((t) => ({ slug: t.slug }));
}

export default async function ToolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) notFound();

  const db = await getDb();
  let effectiveTool = tool;
  try {
    const dbRow = (await db.prepare('SELECT status, enabled FROM tools WHERE id = ?').get(tool.id)) as { status: string; enabled: number } | undefined;
    if (dbRow && !dbRow.enabled) notFound();
    if (dbRow?.status) effectiveTool = { ...tool, status: dbRow.status as ToolStatus };
  } catch {
    // Fallback to registry status if DB read fails.
  }

  const user = await getOptionalUser().catch(() => null);
  let initialFavorite = false;
  if (user) {
    try {
      const row = await db.prepare('SELECT 1 AS f FROM favorites WHERE user_id = ? AND tool_id = ?').get(user.id, tool.id);
      initialFavorite = !!row;
    } catch {
      initialFavorite = false;
    }
  }

  return <ToolWorkspace tool={effectiveTool} user={user} initialFavorite={initialFavorite} />;
}
