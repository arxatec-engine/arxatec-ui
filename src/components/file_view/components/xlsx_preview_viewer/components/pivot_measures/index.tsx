import { Label } from "@/components/label";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/select";
import { SpreadsheetSelectContent as SelectContent } from "../select_content";
import type { WorkbookPivot } from "../../engine/domain/types.js";
import type { SpreadsheetAdvancedLabels } from "../../constants/advanced";

interface Props {
  headers: string[];
  values: WorkbookPivot["values"];
  labels: SpreadsheetAdvancedLabels;
  onChange: (
    field: number,
    aggregation: WorkbookPivot["values"][number]["aggregation"],
  ) => void;
}
const aggregations = ["sum", "count", "average", "min", "max"] as const;

export const SpreadsheetPivotMeasures = ({
  headers,
  values,
  labels,
  onChange,
}: Props) => (
  <div className="grid gap-2">
    {values
      .filter((value) => value.field < headers.length)
      .map((measure) => (
        <Label
          key={measure.field}
          className="grid grid-cols-2 items-center gap-3 text-xs"
        >
          {headers[measure.field]}
          <Select
            value={measure.aggregation}
            onValueChange={(value) => {
              const aggregation = aggregations.find(
                (option) => option === value,
              );
              if (aggregation) onChange(measure.field, aggregation);
            }}
          >
            <SelectTrigger
              aria-label={`${labels.aggregation} ${headers[measure.field]}`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {aggregations.map((value) => (
                <SelectItem key={value} value={value}>
                  {labels[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Label>
      ))}
  </div>
);
