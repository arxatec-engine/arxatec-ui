import { Textarea } from "@/components/text_area";
import { cn } from "@/utilities/class";

import { useCellInput } from "../../hooks/use_cell_input";
import { useFormulaReference } from "../../hooks/use_formula_reference";
import type { SpreadsheetCellEditing } from "../../types/interaction";

interface Props {
  className?: string;
  editing: SpreadsheetCellEditing;
  sheet: string;
}

export const SpreadsheetCellInput = ({ editing, sheet, className }: Props) => {
  const { inputRef, value, change, commit, onKeyDown, captureReference } =
    useCellInput(editing, sheet);
  const reference = useFormulaReference({
    input: inputRef,
    value,
    sheet,
    enabled: !editing.readOnly,
    change,
    captureReference,
  });
  return (
    <Textarea
      ref={inputRef}
      data-slot="spreadsheet-cell-input"
      aria-label={editing.controller.labels.editCell}
      value={value}
      readOnly={editing.readOnly}
      maxLength={32767}
      style={{ font: "inherit", textAlign: "inherit" }}
      className={cn(
        "absolute inset-0 z-20 h-full min-h-0 resize-none rounded-none border-2 border-primary bg-background px-1 py-0 text-inherit focus-visible:ring-0",
        className,
      )}
      onChange={(event) => {
        const edit = reference.change(event.target.value);
        change(event.target.value, edit);
      }}
      onFocus={reference.focus}
      onBlur={() => {
        const accepted = commit();
        if (typeof accepted === "boolean") {
          if (accepted) reference.release();
        } else
          void accepted.then((saved) => {
            if (saved) reference.release();
          });
      }}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    />
  );
};
