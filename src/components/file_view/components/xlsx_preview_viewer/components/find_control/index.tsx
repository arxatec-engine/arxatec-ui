import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Popover, PopoverTrigger } from "@/components/popover";
import { SpreadsheetPopoverContent as PopoverContent } from "../popover_content";
import { useSheetSearch } from "../../hooks/use_sheet_search";
import { useSpreadsheetNavigation } from "../../contexts/navigation";
import type {
  SpreadsheetPosition,
  SpreadsheetSheet,
  FileXlsxPreviewViewerLabels,
} from "../../types";
interface Props {
  sheet: SpreadsheetSheet;
  sheetKey?: string;
  iconOnly?: boolean;
  label?: string;
  labels?: Partial<FileXlsxPreviewViewerLabels>;
}
export const SpreadsheetFindControl = ({
  sheet,
  sheetKey,
  iconOnly,
  label,
  labels,
}: Props) => {
  const [open, setOpen] = useState(false);
  const search = useSheetSearch(sheet);
  const navigation = useSpreadsheetNavigation();
  const title = label ?? labels?.search ?? "Find in sheet";
  const navigate = (point: SpreadsheetPosition | null) => {
    if (point)
      navigation?.navigate(
        sheetKey ?? sheet.id ?? "0",
        point.row,
        point.column,
      );
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size={iconOnly ? "icon" : "sm"}
          aria-label={title}
          className="shrink-0"
        >
          <Search className="size-4" aria-hidden />
          {!iconOnly && <span className="hidden sm:inline">{title}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="spreadsheet-popover w-80 rounded-lg p-2"
        aria-label={title}
      >
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            navigate(search.first());
          }}
        >
          <Input
            autoFocus
            aria-label={title}
            placeholder={labels?.searchPlaceholder ?? title}
            value={search.query}
            onChange={(event) => search.change(event.target.value)}
            className="h-8 min-w-0 flex-1"
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label={labels?.previousMatch ?? "Previous match"}
            disabled={!search.matches.length}
            onClick={() => navigate(search.move(-1))}
          >
            <ChevronUp className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label={labels?.nextMatch ?? "Next match"}
            disabled={!search.matches.length}
            onClick={() => navigate(search.move(1))}
          >
            <ChevronDown className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7"
            aria-label={labels?.closeSearch ?? "Close search"}
            onClick={() => setOpen(false)}
          >
            <X className="size-4" />
          </Button>
        </form>
        <p
          role="status"
          className="px-1 pt-2 text-[11px] text-muted-foreground"
        >
          {search.matches.length
            ? `${search.current + 1} / ${search.matches.length}`
            : search.query
              ? (labels?.noMatches ?? "No matches")
              : title}
        </p>
      </PopoverContent>
    </Popover>
  );
};
