// Fails the build when a tool can't be placed in View / Create and Modify / Delete for the
// Tool List filter (see src/lib/toolCategory.ts). Runs as part of `npm run build`.
//
//   --report <file>  also writes every tool with its category and the rule that placed it,
//                    for reviewing the classification after a JSON sync.
import { writeFileSync } from 'node:fs';
import { ZOHO_SERVICES, ZOHO_SERVICE_TOOLS } from '../src/components/ZohoServicePanel';
import { BEYOND_ZOHO_SERVICES, SERVICE_TOOLS_MAP } from '../src/components/ThirdPartyServicePanel';
import { categorizeToolWithRule, TOOL_CATEGORY_OVERRIDES, type ToolCategory } from '../src/lib/toolCategory';

type Row = { tool: string; purpose: string };
const sections: [string, { id: string; label: string }[], Partial<Record<string, Row[]>>][] = [
  ['Zoho', ZOHO_SERVICES, ZOHO_SERVICE_TOOLS as Partial<Record<string, Row[]>>],
  ['Beyond Zoho', BEYOND_ZOHO_SERVICES, SERVICE_TOOLS_MAP as Partial<Record<string, Row[]>>],
];

const unplaced: string[] = [];
const totals: Record<ToolCategory, number> = { view: 0, modify: 0, delete: 0 };
const lines: string[] = [];
const usedOverrides = new Set<string>();

for (const [section, services, map] of sections) {
  for (const svc of services) {
    const rows = map[svc.id] ?? [];
    const counts: Record<ToolCategory, number> = { view: 0, modify: 0, delete: 0 };
    for (const r of rows) {
      const key = `${svc.id}:${r.tool}`;
      const override = TOOL_CATEGORY_OVERRIDES[key];
      if (override) usedOverrides.add(key);
      const placed = categorizeToolWithRule(r.tool, r.purpose);
      const cat = override ?? placed?.category;
      if (!cat) {
        unplaced.push(`${svc.id}: ${r.tool} — ${r.purpose.slice(0, 90)}`);
        continue;
      }
      counts[cat]++;
      totals[cat]++;
      lines.push(`${cat}\t${override ? 'override' : placed!.rule}\t${placed?.word ?? ''}\t${svc.id}\t${r.tool}\t${r.purpose.replace(/\s+/g, ' ').slice(0, 140)}`);
    }
    lines.push(`#SERVICE\t${section}\t${svc.id}\tview=${counts.view}\tmodify=${counts.modify}\tdelete=${counts.delete}`);
  }
}

const stale = Object.keys(TOOL_CATEGORY_OVERRIDES).filter((k) => !usedOverrides.has(k));

const reportAt = process.argv.indexOf('--report');
if (reportAt > -1 && process.argv[reportAt + 1]) writeFileSync(process.argv[reportAt + 1], lines.join('\n') + '\n');

if (unplaced.length || stale.length) {
  if (unplaced.length)
    console.error(
      `check-tool-categories: ${unplaced.length} tool(s) match no View / Create and Modify / Delete rule. ` +
        `Add them to TOOL_CATEGORY_OVERRIDES in src/lib/toolCategory.ts:\n  - ${unplaced.join('\n  - ')}`,
    );
  if (stale.length)
    console.error(`check-tool-categories: ${stale.length} override(s) name a tool that no longer exists:\n  - ${stale.join('\n  - ')}`);
  process.exit(1);
}
console.log(
  `check-tool-categories: ${totals.view + totals.modify + totals.delete} tools placed ` +
    `(view ${totals.view}, create/modify ${totals.modify}, delete ${totals.delete}; ${usedOverrides.size} overrides)`,
);
