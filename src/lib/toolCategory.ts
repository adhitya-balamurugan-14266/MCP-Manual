/**
 * Sorts every MCP tool into View / Create and Modify / Delete for the Tool List filter.
 *
 * The category comes from the tool's own wording, checked in this order:
 *   0. path-style names (`msp_tags_id_put`) go by their HTTP method
 *   1. the first verb in the first three words of the tool name (for `MDM_Module_verb…` and
 *      `EndpointCentral_Module_verb…`, of the last segment). Noun-like words (`post`, `tag`,
 *      `reports`…) only decide when nothing else does.
 *   2. any other verb in the name (delete wins over modify, modify over view)
 *   3. the first verb near the start of the description ("Retrieves…", "Deletes…")
 * `TOOL_CATEGORY_OVERRIDES` corrects the tools the rules get wrong.
 * `scripts/check-tool-categories.ts` fails the build if a tool matches none of these.
 */

export type ToolCategory = 'view' | 'modify' | 'delete';
export type ToolFilter = 'all' | ToolCategory;

export const TOOL_CATEGORIES: readonly ToolCategory[] = ['view', 'modify', 'delete'];

export const TOOL_CATEGORY_LABELS: Record<ToolCategory, string> = {
  view: 'View Tools',
  modify: 'Create and Modify Tools',
  delete: 'Delete Tools',
};

/** Lower-case wording used in sentences, e.g. "the delete MCP tools". */
export const TOOL_CATEGORY_NOUNS: Record<ToolCategory, string> = {
  view: 'view',
  modify: 'create and modify',
  delete: 'delete',
};

const set = (words: string) => new Set(words.trim().split(/\s+/));

const VIEW = set(`
  get gets list lists search searches fetch read view find retrieve query describe show count export download
  check preview lookup look validate verify print calculate compute test render translate summarize analyze
  analyse extract parse detect recognize identify compare estimate evaluate inspect browse explore filter
  display see watch monitor ping poll suggest recommend predict forecast explain autocomplete whoami
  ocr load refine report reports summary history retrieves
`);

const DELETE = set(`delete remove trash purge destroy erase clear empty discard drop wipe uninstall`);

const MODIFY = set(`
  create add update edit modify set upsert put patch post insert move copy send email upload assign unassign
  import publish unpublish enable disable activate deactivate approve reject submit cancel void archive
  unarchive restore reorder follow unfollow like unlike save convert associate disassociate dissociate attach
  detach execute run trigger invite reset generate refund share unshare configure deploy redeploy map unmap
  write push recall resume pause suspend revert rollback install mark unmark toggle block unblock exclude
  include lock unlock pin unpin star unstar mute unmute tag untag sync refresh reply comment forward notify
  remind resend subscribe unsubscribe login logout signup sign register unregister authenticate authorize
  revoke grant terminate close open reopen resolve escalate transfer change rename replace merge split clone
  duplicate link unlink categorize categorise schedule reschedule start stop restart begin end finish complete
  accept decline confirm apply record log upgrade downgrade renew extend rearrange prioritize review rate vote
  react bookmark favorite unfavorite hide unhide flag unflag spam enroll unenroll join leave mention process
  handle initiate launch build compile train retrain fill enqueue dequeue rotate regenerate invalidate expire
  reconcile unreconcile match unmatch writeoff charge capture collect pay deposit withdraw allocate apportion
  adjust deny postpone reactivate book overwrite reevaluate reverse sell skip dismiss snooze unsnooze invoke
  migrate reimburse group ungroup classify undo append transform align waive pick award connect disconnect
  reassign takeover freeze unfreeze correct abort perform combine select unselect distribute redistribute
  blocklist promote demote manage unmanage unmerge isolate quarantine deliver store sort return scan fulfill
  unfulfill customize reupload takeback finalize moderate unmoderate protect unprotect anonymize deassociate
  delink unbookmark favourite unfavourite recalculate track untrack
`);

/**
 * Words that are as often nouns as verbs in tool names (`groupManuals`, `ReportsCreateX`,
 * `postCount`). They decide only when no other verb is near the start of the name and the
 * description doesn't settle it either.
 */
const WEAK = set(`post tag comment group report reports summary history log record end map link review filter schedule track`);

/** Words that look like verbs but are nouns or adjectives at the start of a tool name. */
const NOT_A_VERB = set(`me my info details stats statistics status is has can`);

/** Description-only readings: "Returns the list…" / "Provides details…" describe a read. */
const DESCRIPTION_VIEW = set(`return provide`);

const HTTP_SUFFIX: Record<string, ToolCategory> = {
  get: 'view',
  head: 'view',
  post: 'modify',
  put: 'modify',
  patch: 'modify',
  delete: 'delete',
};

/** Path-style names like `msp_tags_id_put`: all lowercase snake_case ending in an HTTP method. */
const PATH_STYLE = /^[a-z0-9]+(?:_[a-z0-9]+)+_(get|head|post|put|patch|delete)$/;

/** Services whose tool names read `Prefix_Module_verbObject`; the verb is in the last segment. */
const MODULE_PREFIXED = /^(EndpointCentral|MDM|MDMmsp)_[^_]+_/;

/** Verb prefixes glued onto a lowercase word, e.g. `getcomputers` → `get computers`. */
const GLUED_VERB = /^(?:dcp)?(get|list|delete|create|update|remove|fetch)(?=[a-z]{3,})/;

function words(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function verbCategory(word: string): ToolCategory | null {
  if (NOT_A_VERB.has(word)) return null;
  if (DELETE.has(word)) return 'delete';
  if (MODIFY.has(word)) return 'modify';
  if (VIEW.has(word)) return 'view';
  return null;
}

function nameWords(tool: string): string[] {
  return words(tool).flatMap((w) => {
    if (verbCategory(w)) return [w];
    const m = w.match(GLUED_VERB);
    return m ? [m[1], w.slice(m[0].length)] : [w];
  });
}

/** "Retrieves" → "retrieve", "Fetches" → "fetch", "Copies" → "copy". */
function baseForms(word: string): string[] {
  const out = [word];
  if (word.endsWith('ies')) out.push(word.slice(0, -3) + 'y');
  if (word.endsWith('es')) out.push(word.slice(0, -2));
  if (word.endsWith('s')) out.push(word.slice(0, -1));
  return out;
}

function describedCategory(purpose: string): { category: ToolCategory; word: string } | null {
  for (const w of words(purpose).slice(0, 8)) {
    for (const b of baseForms(w)) {
      const c = DESCRIPTION_VIEW.has(b) ? 'view' : verbCategory(b);
      if (c) return { category: c, word: b };
    }
  }
  return null;
}

export type CategoryRule = 'http-suffix' | 'name-verb' | 'name-any' | 'description';

/** The category, the rule that placed it and the word that decided it (the build report shows both). */
export function categorizeToolWithRule(
  tool: string,
  purpose: string,
): { category: ToolCategory; rule: CategoryRule; word: string } | null {
  // 0. Path-style names say what they do in their HTTP method.
  const path = tool.match(PATH_STYLE);
  if (path) return { category: HTTP_SUFFIX[path[1]], rule: 'http-suffix', word: path[1] };

  const name = nameWords(tool);
  const lead = MODULE_PREFIXED.test(tool) ? nameWords(tool.slice(tool.lastIndexOf('_') + 1)) : name;

  // 1. First verb in the first three words of the name. A weak (noun-like) word only counts if
  //    nothing else does: first the other words, then the description, then the weak word itself.
  let weak: string | null = null;
  for (const w of lead.slice(0, 3)) {
    const c = verbCategory(w);
    if (!c) continue;
    if (WEAK.has(w)) {
      weak ??= w;
      continue;
    }
    // "move to trash" is how many services delete.
    if (w === 'move' && name.includes('trash')) return { category: 'delete', rule: 'name-verb', word: 'trash' };
    return { category: c, rule: 'name-verb', word: w };
  }
  if (weak) {
    const described = describedCategory(purpose);
    if (described) return { ...described, rule: 'description' };
    return { category: verbCategory(weak)!, rule: 'name-verb', word: weak };
  }

  // 2. Any other verb in the name; delete beats modify beats view.
  for (const want of ['delete', 'modify', 'view'] as const) {
    const w = name.find((x) => !WEAK.has(x) && verbCategory(x) === want);
    if (w) return { category: want, rule: 'name-any', word: w };
  }

  // 3. First verb in the first eight words of the description.
  const described = describedCategory(purpose);
  if (described) return { ...described, rule: 'description' };

  return null;
}

export function categorizeTool(tool: string, purpose: string): ToolCategory | null {
  return categorizeToolWithRule(tool, purpose)?.category ?? null;
}

/**
 * Corrections for tools the rules above put in the wrong bucket, keyed `serviceId:toolName`.
 * Add an entry here when a JSON sync brings in a tool the rules can't place.
 */
export const TOOL_CATEGORY_OVERRIDES: Record<string, ToolCategory> = {
  // Read-only despite an action-sounding verb (run a read query, build a search string, group costs for a report).
  'cloudspend:BUGroupAccountsByProperty': 'view',
  'cloudspend:groupAccountsByProperty': 'view',
  'endpointcentral:EndpointCentral_dcpsplitInstancePath': 'view',
  'endpointcentral:EndpointCentral_networkEmailReport': 'view',
  'zoho-crm:executeCOQLQuery': 'view',
  'zoho-crm:executeQueryComponent': 'view',
  'zoho-crm:runChartViewById': 'view',
  'zoho-logs:Run-Query': 'view',
  'zoho-mail:build_address_search_query': 'view',
  'zoho-mail:build_attachment_search_query': 'view',
  'zoho-mail:build_content_search_query': 'view',
  'zoho-mail:build_meta_search_query': 'view',
  'zoho-people:bookedAndBalance': 'view',
  'zoho-people:fileModulePermInitialData': 'view',
  'zoho-people:leavePreview': 'view',
  // Change something although the wording reads like a lookup ("Reports a post as spam", "preview… save").
  'zoho-assist:unattendedDeviceDisplayNameUpdate': 'modify',
  'zoho-commandcenter:postPreviewSave': 'modify',
  'zoho-commandcenter:postPreviewSaveExistingJourney': 'modify',
  'zoho-communityspaces:reportEntity': 'modify',
  'zoho-connect:reportEntity': 'modify',
  'zoho-crm:liteUserConversion': 'modify',
  'zoho-people:checkinKeyResult': 'modify',
  'zoho-pos:record_offline_activity': 'modify',
  'zoho-projects:schedule_issues_export': 'modify',
  'zoho-salesiq:activeWhishperModeInConversation': 'modify',
  'zoho-workdrive:Un_Zip_File': 'modify',
  // Delete as part of a transfer.
  'zoho-crm:transferAndDeletePipelines': 'delete',
  'zoho-crm:transferAndDeleteTerritories': 'delete',
  'zoho-crm:transferAndDeleteTerritoryById': 'delete',
  // Edit the PDF in place (the result is written back to the same file).
  'zoho-pdf-editor:Compress_PDF': 'modify',
  'zoho-pdf-editor:Flatten_PDF': 'modify',
  'zoho-pdf-editor:Redact_PDF_Content': 'modify',
  // Re-run failed executions.
  'zoho-salesiq:retryWorkflowExecution': 'modify',
  'zoho-salesiq:retryWorkflowExecutions': 'modify',
  // Spends the member's points on a reward (a write, not a lookup).
  'zoho-thrive:redeemReward': 'modify',
};

export function toolCategory(serviceId: string, tool: string, purpose: string): ToolCategory {
  return TOOL_CATEGORY_OVERRIDES[`${serviceId}:${tool}`] ?? categorizeTool(tool, purpose) ?? 'modify';
}

type Tool = { tool: string; purpose: string };

export type ToolFilterCounts = Record<ToolFilter, number>;

/** Per-category counts for one service's tools. */
export function countToolCategories(serviceId: string, tools: readonly Tool[]): ToolFilterCounts {
  const counts: ToolFilterCounts = { all: tools.length, view: 0, modify: 0, delete: 0 };
  for (const t of tools) counts[toolCategory(serviceId, t.tool, t.purpose)]++;
  return counts;
}

/** The tools that belong to the selected category. */
export function filterToolsByCategory<T extends Tool>(serviceId: string, tools: readonly T[], filter: ToolFilter): T[] {
  if (filter === 'all') return [...tools];
  return tools.filter((t) => toolCategory(serviceId, t.tool, t.purpose) === filter);
}

export function toolFilterLabel(filter: ToolFilter): string {
  return filter === 'all' ? 'All Tools' : TOOL_CATEGORY_LABELS[filter];
}
