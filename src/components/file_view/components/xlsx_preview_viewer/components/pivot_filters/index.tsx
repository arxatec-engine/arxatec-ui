import { Label } from "@/components/label";
import type { WorkbookPivot, CellValue } from "../../engine/domain/types.js";
import type { SpreadsheetAdvancedLabels } from "../../constants/advanced";
import { SpreadsheetPivotFields } from "../pivot_fields";
import { pivotFilterValueLabel } from "../../utilities/advanced/pivot_fields";

interface Props {
  headers: string[];
  filters: WorkbookPivot["filters"];
  choices: CellValue[][];
  labels: SpreadsheetAdvancedLabels;
  onToggle: (field: number) => void;
  onChange: (field: number, values: CellValue[]) => void;
}

export const SpreadsheetPivotFilters = ({
  headers,
  filters,
  choices,
  labels,
  onToggle,
  onChange,
}: Props) =>
  headers.length ? (
    <div className="grid gap-2">
      <SpreadsheetPivotFields
        title={labels.filters}
        headers={headers}
        selected={filters.map((filter) => filter.field)}
        onToggle={onToggle}
      />
      {filters.map((filter, index) => {
        const available = [
          ...new Map(
            [...filter.values, ...(choices[index] ?? [])].map((value) => [
              JSON.stringify(value),
              value,
            ]),
          ).values(),
        ];
        return (
          <Label key={filter.field} className="grid gap-1 text-xs">
            {headers[filter.field]} — {labels.filters}
            <select
              multiple
              size={Math.min(5, available.length + 1)}
              className="rounded-md border bg-background p-2 text-foreground"
              value={
                filter.values.length
                  ? filter.values.map((value) => JSON.stringify(value))
                  : ["all"]
              }
              onChange={(event) => {
                const selected = Array.from(
                  event.currentTarget.selectedOptions,
                  (option) => option.value,
                );
                onChange(
                  filter.field,
                  selected.includes("all")
                    ? []
                    : available
                        .filter((value) =>
                          selected.includes(JSON.stringify(value)),
                        )
                        .slice(0, 1000),
                );
              }}
            >
              <option value="all">{labels.allValues}</option>
              {available.slice(0, 1000).map((value) => (
                <option
                  key={JSON.stringify(value)}
                  value={JSON.stringify(value)}
                >
                  {pivotFilterValueLabel(value, labels)}
                </option>
              ))}
            </select>
            {available.length > 1000 && <span>{labels.filterValuesLimit}</span>}
          </Label>
        );
      })}
    </div>
  ) : null;
