import { Input } from "@/components/input";
import { Button } from "@/components/button";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useFormulaInput } from "../../hooks/use_formula_input";
import { columnLabel } from "../../utilities/column_label";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
}

export const SpreadsheetFormulaBar = ({ sheet, selection }: Props) => {
  const advanced = useSpreadsheetAdvanced();
  const form = useFormulaInput(sheet, selection);
  if (!advanced) return null;
  return (
    <form
      className="flex shrink-0 items-center gap-2 border-b px-3 py-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        form.commit();
      }}
    >
      <span className="min-w-14 text-center font-mono text-xs text-muted-foreground">
        {columnLabel(form.column)}
        {form.row + 1}
      </span>
      <Input
        aria-label={advanced.labels.formula}
        placeholder={advanced.labels.formulaPlaceholder}
        className="h-8 font-mono text-xs"
        value={form.input}
        readOnly={!form.canEdit}
        onChange={(event) => form.change(event.target.value)}
        onFocus={form.focus}
        onBlur={form.blur}
      />
      {form.canEdit && (
        <Button size="sm" type="submit" disabled={form.input === form.value}>
          {advanced.labels.apply}
        </Button>
      )}
    </form>
  );
};
