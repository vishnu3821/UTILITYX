import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ToolWorkspace from '@/components/tools/ToolWorkspace';
import { getTool, TOOLS } from '@/lib/tools/registry';
import type { ToolStatus } from '@/lib/tools/types';
import { getOptionalUser } from '@/lib/server/api';
import { getDb, getToolOverride } from '@/lib/server/db';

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

  const [dbRow, user] = await Promise.all([
    getToolOverride(tool.id),
    getOptionalUser().catch(() => null),
  ]);
  if (dbRow && !dbRow.enabled) notFound();
  const effectiveTool = dbRow?.status ? { ...tool, status: dbRow.status as ToolStatus } : tool;

  let initialFavorite = false;
  if (user) {
    try {
      const db = await getDb();
      const row = await db.prepare('SELECT 1 AS f FROM favorites WHERE user_id = ? AND tool_id = ?').get(user.id, tool.id);
      initialFavorite = !!row;
    } catch {
      initialFavorite = false;
    }
  }

  return <ToolWorkspace tool={effectiveTool} user={user} initialFavorite={initialFavorite} />;
}
