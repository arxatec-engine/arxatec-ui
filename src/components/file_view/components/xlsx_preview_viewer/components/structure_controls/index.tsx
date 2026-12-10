import { ChevronDown, Grid2X2 } from "lucide-react";
import { Button } from "@/components/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/dropdown_menu";
import { SpreadsheetDropdownMenuContent as DropdownMenuContent } from "../dropdown_content";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { selectionRange } from "../../utilities/selection";
import { buildAxisOperation } from "../../utilities/advanced/axis";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
}

export const SpreadsheetStructureControls = ({ sheet, selection }: Props) => {
  const editor = useSpreadsheetAdvanced();
  const identity = editor?.identities.find(
    (identity) => identity.id === sheet.id,
  );
  if (!editor || !identity || editor.readOnly) return null;
  const range = selection
    ? { ...selectionRange(selection, sheet.merges), sheetId: identity.id }
    : null;
  const axis = (axis: "row" | "column", remove: boolean) => {
    if (!range) return;
    void editor.apply({
      operations: [buildAxisOperation({ identity, range, axis, remove })],
    });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={!range}
          aria-label={editor.labels.dimensions ?? editor.labels.fields}
        >
          <Grid2X2 className="size-4" aria-hidden />
          {editor.labels.dimensions}
          <ChevronDown className="size-3" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="spreadsheet-popover rounded-lg"
      >
        <DropdownMenuItem onSelect={() => axis("row", false)}>
          {editor.labels.insertRow}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => axis("row", true)}>
          {editor.labels.deleteRow}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => axis("column", false)}>
          {editor.labels.insertColumn}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => axis("column", true)}>
          {editor.labels.deleteColumn}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            if (range)
              void editor.apply({
                operations: [
                  {
                    kind: "sort",
                    range,
                    column: range.startColumn,
                    direction: "asc",
                  },
                ],
              });
          }}
        >
          {editor.labels.sortAscending}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            if (range)
              void editor.apply({
                operations: [
                  {
                    kind: "sort",
                    range,
                    column: range.startColumn,
                    direction: "desc",
                  },
                ],
              });
          }}
        >
          {editor.labels.sortDescending}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
