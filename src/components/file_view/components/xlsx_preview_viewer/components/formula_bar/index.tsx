import { Check, X } from "lucide-react";
import { Input } from "@/components/input";
import { Button } from "@/components/button";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useFormulaInput } from "../../hooks/use_formula_input";
import type {
  FileXlsxPreviewViewerLabels,
  SpreadsheetSelection,
  SpreadsheetSheet,
} from "../../types";
import { SpreadsheetCellAddress } from "../cell_address";
interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
  sheetKey?: string;
  labels?: Partial<FileXlsxPreviewViewerLabels>;
}
export const SpreadsheetFormulaBar = ({
  sheet,
  selection,
  sheetKey,
  labels,
}: Props) => {
  const advanced = useSpreadsheetAdvanced();
  const form = useFormulaInput(sheet, selection);
  return (
    <form
      data-slot="spreadsheet-formula-bar"
      data-formula-editable={form.canEdit || undefined}
      onBlur={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        )
          form.blur();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && form.canEdit) {
          event.preventDefault();
          event.stopPropagation();
          if (form.cancel())
            event.currentTarget
              .closest('[data-slot="file-xlsx-document-editor"]')
              ?.querySelector<HTMLElement>('[role="grid"]')
              ?.focus();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void form.commit();
      }}
    >
      <SpreadsheetCellAddress
        sheetKey={sheetKey ?? sheet.id ?? "0"}
        row={form.row}
        column={form.column}
        label={labels?.cellAddress ?? "Cell address"}
      />
      {form.canEdit && (
        <div className="flex items-center gap-1 border-r pr-2">
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className="size-5"
            disabled={form.input === form.value}
            aria-label={labels?.cancelEdit ?? "Cancel cell edit"}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => form.cancel()}
          >
            <X className="size-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            type="submit"
            className="size-5"
            disabled={form.input === form.value}
            aria-label={labels?.confirmEdit ?? "Confirm cell edit"}
            onPointerDown={(event) => event.preventDefault()}
          >
            <Check className="size-3" />
          </Button>
        </div>
      )}
      <span
        aria-hidden
        className="shrink-0 font-serif text-sm italic text-muted-foreground"
      >
        fx
      </span>
      <Input
        aria-label={
          advanced?.labels.formula ?? labels?.formula ?? "Value or formula"
        }
        placeholder={advanced?.labels.formulaPlaceholder}
        className="min-w-0 flex-1 font-mono"
        value={form.input}
        readOnly={!form.canEdit}
        onChange={(event) => form.change(event.target.value)}
        onFocus={form.focus}
      />
      {form.canEdit && (
        <Button size="sm" type="submit" disabled={form.input === form.value}>
          {advanced?.labels.apply ?? "Apply"}
        </Button>
      )}
    </form>
  );
};
