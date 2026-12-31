import { getDb } from '@/lib/server/db';
import { requireUser, ok, fail } from '@/lib/server/api';
import { TOOLS } from '@/lib/tools/registry';
import { CATEGORY_MAP } from '@/lib/categories';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireUser({ admin: true });
    const db = await getDb();
    const one = async (sql: string, ...params: (string | number)[]) => ((await db.prepare(sql).get(...params)) as { c: number }).c;
    const since7 = new Date(Date.now() - 7 * 86400000).toISOString();
    const since14 = new Date(Date.now() - 13 * 86400000).toISOString().slice(0, 10);
    const stats = {
      users: {
        total: await one('SELECT COUNT(*) AS c FROM users'),
        verified: await one('SELECT COUNT(*) AS c FROM users WHERE email_verified = 1'),
        admins: await one("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'"),
        new7d: await one('SELECT COUNT(*) AS c FROM users WHERE created_at >= ?', since7),
        suspended: await one("SELECT COUNT(*) AS c FROM users WHERE status != 'active'"),
      },
      tools: {
        total: TOOLS.length,
        server: TOOLS.filter((t) => t.runtime === 'server').length,
        client: TOOLS.filter((t) => t.runtime === 'client').length,
        requiresKey: TOOLS.filter((t) => t.status === 'requires_key').length,
        disabled: await one('SELECT COUNT(*) AS c FROM tools WHERE enabled = 0'),
      },
      jobs: {
        total: await one('SELECT COUNT(*) AS c FROM processing_jobs'),
        completed: await one("SELECT COUNT(*) AS c FROM processing_jobs WHERE status = 'completed'"),
        failed: await one("SELECT COUNT(*) AS c FROM processing_jobs WHERE status = 'failed'"),
        last7d: await one('SELECT COUNT(*) AS c FROM processing_jobs WHERE created_at >= ?', since7),
      },
      runs: {
        total: await one('SELECT COUNT(*) AS c FROM history'),
        last7d: await one('SELECT COUNT(*) AS c FROM history WHERE created_at >= ?', since7),
        success: await one("SELECT COUNT(*) AS c FROM history WHERE status = 'success'"),
      },
      files: {
        active: await one('SELECT COUNT(*) AS c FROM files WHERE deleted_at IS NULL'),
        bytes: await one('SELECT COALESCE(SUM(size), 0) AS c FROM files WHERE deleted_at IS NULL'),
      },
      feedback: {
        total: await one('SELECT COUNT(*) AS c FROM feedback'),
        open: await one("SELECT COUNT(*) AS c FROM feedback WHERE status = 'open'"),
        avgRating: Number(((await db.prepare('SELECT COALESCE(AVG(rating), 0) AS a FROM feedback').get()) as { a: number | string }).a),
      },
      tickets: {
        total: await one('SELECT COUNT(*) AS c FROM support_tickets'),
        open: await one("SELECT COUNT(*) AS c FROM support_tickets WHERE status = 'open'"),
      },
      savedResults: await one('SELECT COUNT(*) AS c FROM saved_results'),
    };

    const signupSeries = (await db
      .prepare("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM users WHERE created_at >= ? GROUP BY day ORDER BY day")
      .all(since14 + 'T00:00:00.000Z')) as { day: string; count: number }[];
    const jobSeries = (await db
      .prepare("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM processing_jobs WHERE created_at >= ? GROUP BY day ORDER BY day")
      .all(since14 + 'T00:00:00.000Z')) as { day: string; count: number }[];
    const usageSeries = (await db
      .prepare("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM history WHERE created_at >= ? GROUP BY day ORDER BY day")
      .all(since14 + 'T00:00:00.000Z')) as { day: string; count: number }[];
    const failedUsageSeries = (await db
      .prepare("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM history WHERE created_at >= ? AND status = 'failed' GROUP BY day ORDER BY day")
      .all(since14 + 'T00:00:00.000Z')) as { day: string; count: number }[];
    const topTools = (await db
      .prepare('SELECT id, name, category_id, uses FROM tools ORDER BY uses DESC, name ASC LIMIT 10')
      .all()) as { id: string; name: string; category_id: string; uses: number }[];
    const categoryUsage = (await db
      .prepare('SELECT t.category_id AS category, COUNT(*) AS runs FROM history h JOIN tools t ON t.id = h.tool_id GROUP BY t.category_id ORDER BY runs DESC')
      .all()) as { category: string; runs: number }[];
    const recentUsers = (await db
      .prepare('SELECT id, email, name, role, email_verified, status, created_at FROM users ORDER BY created_at DESC LIMIT 6')
      .all()) as Record<string, unknown>[];

    // Fill missing days so charts show real zeros instead of gaps.
    const days: string[] = [];
    for (let i = 13; i >= 0; i--) days.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
    const fill = (series: { day: string; count: number }[]) => days.map((day) => ({ day, count: series.find((s) => s.day === day)?.count || 0 }));
    const failureRates = days.map((day) => {
      const total = usageSeries.find((s) => s.day === day)?.count || 0;
      const failed = failedUsageSeries.find((s) => s.day === day)?.count || 0;
      return { day, count: total > 0 ? Math.round((failed / total) * 100) : 0, total, failed };
    });

    return ok({
      stats,
      charts: { signups: fill(signupSeries), jobs: fill(jobSeries), runs: fill(usageSeries), failureRates },
      topTools: topTools.map((t) => ({ ...t, categoryName: CATEGORY_MAP[t.category_id]?.name || t.category_id })),
      categoryUsage: categoryUsage.map((c) => ({ ...c, name: CATEGORY_MAP[c.category]?.name || c.category })),
      recentUsers: recentUsers.map((u) => ({
        id: u.id, email: u.email, name: u.name, role: u.role, emailVerified: !!u.email_verified, status: u.status, createdAt: u.created_at,
      })),
    });
  } catch (e) {
    return fail(e);
  }
}
