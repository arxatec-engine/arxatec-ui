import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Popover, PopoverTrigger } from "@/components/popover";
import { SpreadsheetPopoverContent as PopoverContent } from "../popover_content";
import { useSpreadsheetNavigation } from "../../contexts/navigation";
import { columnLabel } from "../../utilities/column_label";
import { MAX_ROWS, MAX_COLUMNS } from "../../constants/grid";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { SPREADSHEET_EDITOR_LIMITS } from "../../constants/editor";
import { spreadsheetSelectionAddress } from "../../utilities/formula_reference";
import type { SpreadsheetSelection } from "../../types";
interface Props {
  sheetKey: string;
  row: number;
  column: number;
  label: string;
  selection?: SpreadsheetSelection | null;
}
export const SpreadsheetCellAddress = ({
  sheetKey,
  row,
  column,
  label,
  selection,
}: Props) => {
  const [open, setOpen] = useState(false),
    [value, setValue] = useState(""),
    [invalid, setInvalid] = useState(false);
  const navigation = useSpreadsheetNavigation();
  const editing = useSpreadsheetAdvanced();
  const address = selection
    ? spreadsheetSelectionAddress(selection)
    : `${columnLabel(column)}${row + 1}`;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setValue(address);
        setInvalid(false);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="w-[84px] justify-between bg-muted/20 font-mono"
          aria-label={label}
        >
          {address}
          <ChevronDown className="size-3 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="spreadsheet-popover w-48 rounded-lg p-2"
        align="start"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const match = /^([A-Z]{1,3})([1-9][0-9]*)$/i.exec(value.trim());
            if (!match) {
              setInvalid(true);
              return;
            }
            const column =
              [...match[1].toUpperCase()].reduce(
                (count, char) => count * 26 + char.charCodeAt(0) - 64,
                0,
              ) - 1;
            const row = Number(match[2]) - 1;
            if (
              row >= (editing ? SPREADSHEET_EDITOR_LIMITS.rows : MAX_ROWS) ||
              column >=
                (editing ? SPREADSHEET_EDITOR_LIMITS.columns : MAX_COLUMNS)
            ) {
              setInvalid(true);
              return;
            }
            navigation?.navigate(sheetKey, row, column);
            setOpen(false);
          }}
        >
          <Input
            autoFocus
            aria-label={label}
            aria-invalid={invalid}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setInvalid(false);
            }}
          />
        </form>
      </PopoverContent>
    </Popover>
  );
};
