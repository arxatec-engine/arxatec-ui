import { useId } from "react";
import { Check, Sigma, X } from "lucide-react";
import { Input } from "@/components/input";
import { Button } from "@/components/button";
import { useFormulaBar } from "../../hooks/use_formula_bar";
import type {
  FileXlsxPreviewViewerLabels,
  SpreadsheetSelection,
  SpreadsheetSheet,
} from "../../types";
import { columnLabel } from "../../utilities/column_label";
import { SpreadsheetCellAddress } from "../cell_address";
import { SpreadsheetFormulaFunctions } from "../formula_functions";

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
  const {
    advanced,
    form,
    input,
    reference,
    sum,
    drafting,
    circular,
    incomplete,
    commit,
    cancel,
    prepare,
    onInputKeyDown,
  } = useFormulaBar(sheet, selection, sheetKey);
  const hint = useId();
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
          if (cancel())
            event.currentTarget
              .closest('[data-slot="file-xlsx-document-editor"]')
              ?.querySelector<HTMLElement>('[role="grid"]')
              ?.focus();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void commit();
      }}
    >
      <SpreadsheetCellAddress
        sheetKey={sheetKey ?? sheet.id ?? "0"}
        row={form.row}
        column={form.column}
        selection={selection}
        label={labels?.cellAddress ?? "Cell address"}
      />
      {form.canEdit && (
        <div className="flex items-center gap-1 border-r pr-2">
          <Button
            variant="ghost"
            size="icon"
            type="button"
            className="size-5"
            disabled={!form.dirty}
            aria-label={labels?.cancelEdit ?? "Cancel cell edit"}
            onPointerDown={(event) => event.preventDefault()}
            onClick={cancel}
          >
            <X className="size-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            type="submit"
            className="size-5"
            disabled={circular || incomplete || !form.dirty}
            aria-label={labels?.confirmEdit ?? "Confirm cell edit"}
            onPointerDown={(event) => event.preventDefault()}
          >
            <Check className="size-3" />
          </Button>
        </div>
      )}
      {form.canEdit ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!sum || drafting}
            aria-label={labels?.autoSum ?? "AutoSum"}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => {
              if (sum) prepare(sum.input, sum);
            }}
          >
            <Sigma className="size-4" />
            <span className="hidden sm:inline">
              {labels?.autoSum ?? "AutoSum"}
            </span>
          </Button>
          <SpreadsheetFormulaFunctions
            label={labels?.insertFunction ?? "Insert function"}
            disabled={!form.canEdit || drafting}
            onChoose={(name) => prepare(`=${name}(`)}
          />
        </>
      ) : (
        <span
          aria-hidden
          className="shrink-0 font-serif italic text-muted-foreground"
        >
          fx
        </span>
      )}
      <Input
        ref={input}
        aria-label={
          advanced?.labels.formula ?? labels?.formula ?? "Value or formula"
        }
        placeholder={advanced?.labels.formulaPlaceholder}
        className="min-w-0 flex-1 font-mono"
        aria-describedby={form.editing ? hint : undefined}
        aria-invalid={circular || undefined}
        value={form.input}
        readOnly={!form.canEdit}
        onChange={(event) => {
          form.change(event.target.value, reference.change(event.target.value));
        }}
        onFocus={() => {
          form.focus();
          reference.focus();
        }}
        onKeyDown={onInputKeyDown}
      />
      {form.canEdit && (
        <Button
          size="sm"
          type="submit"
          disabled={circular || incomplete || !form.dirty}
        >
          {advanced?.labels.apply ?? "Apply"}
        </Button>
      )}
      {form.editing && form.input.startsWith("=") && (
        <div
          id={hint}
          data-slot="spreadsheet-formula-help"
          role={circular ? "alert" : "status"}
          aria-live="polite"
        >
          <strong className="font-medium">
            {labels?.formulaResult ?? "Result cell"}:{" "}
            {form.sheet !== sheet.name ? `${form.sheet}!` : ""}
            {columnLabel(form.column)}
            {form.row + 1}
          </strong>
          <span className="font-mono">{form.input}</span>
          <span>
            {circular
              ? (labels?.circularReference ??
                "This formula includes its own result cell. Choose another result cell.")
              : (labels?.formulaHelp ??
                "Choose cells or ranges. Use + to add another reference, then press Enter.")}
          </span>
        </div>
      )}
    </form>
  );
};
