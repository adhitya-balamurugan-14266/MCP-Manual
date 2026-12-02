import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TOOL_CATEGORIES, TOOL_CATEGORY_LABELS, toolFilterLabel, type ToolFilter, type ToolFilterCounts } from '@/lib/toolCategory';

/**
 * The Tool List heading: "Filter Tool List (N)" when showing everything, or the picked
 * category, e.g. "Delete Tools (88)". Opens a menu of All / View / Create and Modify / Delete.
 */
export function ToolFilterMenu({
  value,
  onChange,
  counts,
  shown,
}: {
  value: ToolFilter;
  onChange: (filter: ToolFilter) => void;
  counts: ToolFilterCounts;
  /** Rows actually on screen (differs from the category count while a search is active). */
  shown: number;
}) {
  const heading = value === 'all' ? 'Filter Tool List' : TOOL_CATEGORY_LABELS[value];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid="tool-filter-trigger"
        aria-label={`Filter tool list. Showing ${toolFilterLabel(value)}, ${shown} tools.`}
        className="group/filter inline-flex min-w-0 items-center gap-1.5 h-8 px-3 rounded-md border border-input bg-background text-left text-sm font-semibold text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 data-[popup-open]:bg-accent transition-colors cursor-pointer"
      >
        <span className="truncate">
          {heading} <span className="tabular-nums">({shown})</span>
        </span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[popup-open]/filter:rotate-180" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64" data-testid="tool-filter-menu">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as ToolFilter)}>
          <DropdownMenuRadioItem value="all" closeOnClick className="cursor-pointer">
            <span className="flex-1">All Tools</span>
            <span className="tabular-nums text-xs text-muted-foreground">{counts.all}</span>
          </DropdownMenuRadioItem>
          <DropdownMenuSeparator />
          {TOOL_CATEGORIES.map((c) => (
            <DropdownMenuRadioItem key={c} value={c} closeOnClick className="cursor-pointer">
              <span className="flex-1">{TOOL_CATEGORY_LABELS[c]}</span>
              <span className="tabular-nums text-xs text-muted-foreground">{counts[c]}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
