import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Label } from "@/components/label";
import { DialogFooter } from "@/components/dialog";
import { usePivotForm } from "../../hooks/use_pivot_form";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { WorkbookPivot } from "../../engine/domain/types.js";
import { SpreadsheetPivotFields } from "../pivot_fields";
import { SpreadsheetPivotMeasures } from "../pivot_measures";
import { SpreadsheetPivotFilters } from "../pivot_filters";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
  pivot?: WorkbookPivot;
  onClose: () => void;
}

export const SpreadsheetPivotForm = ({
  sheet,
  selection,
  pivot,
  onClose,
}: Props) => {
  const form = usePivotForm(sheet, selection, pivot);
  if (!form.editor) return null;
  const { labels } = form.editor;
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit().then((ok) => {
          if (ok) onClose();
        });
      }}
    >
      <Label className="grid gap-1">
        {labels.title}
        <Input
          required
          maxLength={31}
          value={form.name}
          onChange={(event) => form.setName(event.target.value)}
        />
      </Label>
      <Label className="grid gap-1">
        {labels.source}
        <Input
          required
          value={form.source}
          onChange={(event) => form.setSource(event.target.value)}
        />
      </Label>
      <div className="grid grid-cols-3 gap-2">
        <SpreadsheetPivotFields
          title={labels.rows}
          headers={form.headers}
          selected={form.rows}
          onToggle={form.toggleRow}
        />
        <SpreadsheetPivotFields
          title={labels.columns}
          headers={form.headers}
          selected={form.columns}
          onToggle={form.toggleColumn}
        />
        <SpreadsheetPivotFields
          title={labels.values}
          headers={form.headers}
          selected={form.values.map((value) => value.field)}
          onToggle={form.toggleValue}
        />
      </div>
      <SpreadsheetPivotMeasures
        headers={form.headers}
        values={form.values}
        labels={labels}
        onChange={form.setMeasure}
      />
      <SpreadsheetPivotFilters
        headers={form.headers}
        filters={form.filters}
        choices={form.filterChoices}
        labels={labels}
        onToggle={form.toggleFilter}
        onChange={form.setFilterValues}
      />
      <Label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={form.newSheet}
          onChange={(event) => form.setNewSheet(event.target.checked)}
        />
        {labels.addSheet}
      </Label>
      {!form.newSheet && (
        <Label className="grid gap-1">
          {labels.target}
          <Input
            required
            value={form.target}
            onChange={(event) => form.setTarget(event.target.value)}
          />
        </Label>
      )}
      {form.error && (
        <p role="alert" className="text-sm text-destructive">
          {labels.invalidRange}
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" type="button" onClick={onClose}>
          {labels.cancel}
        </Button>
        <Button
          type="submit"
          disabled={!form.values.length || !form.headers.length}
        >
          {labels.apply}
        </Button>
      </DialogFooter>
    </form>
  );
};
