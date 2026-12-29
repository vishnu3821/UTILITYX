import type { CategoryId, ToolDef } from './types';
import { PDF_TOOLS } from './catalog/pdf';
import { IMAGE_TOOLS } from './catalog/image';
import { MEDIA_TOOLS } from './catalog/media';
import { TEXT_TOOLS } from './catalog/text';
import { AI_TOOLS } from './catalog/ai';
import { CALCULATOR_TOOLS } from './catalog/calculators';
import { DEVELOPER_TOOLS } from './catalog/developer';
import { SECURITY_TOOLS } from './catalog/security';
import { EDUCATION_TOOLS } from './catalog/education';
import { SOCIAL_TOOLS } from './catalog/social';
import { FINANCE_TOOLS } from './catalog/finance';
import { DATETIME_TOOLS } from './catalog/datetime';
import { GENERATOR_TOOLS } from './catalog/generator';
import { CONVERT_TOOLS } from './catalog/convert';
import { EVERYDAY_TOOLS } from './catalog/everyday';

/** The single central tool registry. Every tool on the platform is listed here once. */
export const TOOLS: ToolDef[] = [
  ...PDF_TOOLS,
  ...IMAGE_TOOLS,
  ...MEDIA_TOOLS,
  ...TEXT_TOOLS,
  ...AI_TOOLS,
  ...CALCULATOR_TOOLS,
  ...DEVELOPER_TOOLS,
  ...SECURITY_TOOLS,
  ...EDUCATION_TOOLS,
  ...SOCIAL_TOOLS,
  ...FINANCE_TOOLS,
  ...DATETIME_TOOLS,
  ...GENERATOR_TOOLS,
  ...CONVERT_TOOLS,
  ...EVERYDAY_TOOLS,
];

export const TOOL_MAP: Record<string, ToolDef> = Object.fromEntries(TOOLS.map((t) => [t.slug, t]));

export function getTool(slug: string): ToolDef | undefined {
  return TOOL_MAP[slug];
}

export function getToolsByCategory(category: CategoryId): ToolDef[] {
  return TOOLS.filter((t) => t.category === category);
}

export function searchTools(query: string, category?: string): ToolDef[] {
  const q = query.trim().toLowerCase();
  return TOOLS.filter((t) => {
    if (category && category !== 'all' && t.category !== category) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.keywords.some((k) => k.toLowerCase().includes(q))
    );
  });
}

export function countTools(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of TOOLS) counts[t.category] = (counts[t.category] || 0) + 1;
  counts.all = TOOLS.length;
  return counts;
}

export { CATEGORIES, CATEGORY_MAP } from '../categories';
