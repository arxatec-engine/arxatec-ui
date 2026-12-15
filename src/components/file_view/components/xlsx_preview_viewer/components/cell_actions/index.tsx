import { Eraser, Grid2X2, Split } from "lucide-react";
import { Button } from "@/components/button";
import { useSpreadsheetEditing } from "../../contexts/editing";
import type { SpreadsheetMerge, SpreadsheetSheet } from "../../types";
import type { SpreadsheetCellFormat } from "../../types/editing";
import { SpreadsheetFormatSelect } from "../format_select";
interface Props {
  sheet: SpreadsheetSheet;
  range: SpreadsheetMerge | null;
  format?: SpreadsheetCellFormat;
  onFormat?: (value: SpreadsheetCellFormat) => void;
}
export const SpreadsheetCellActions = ({
  sheet,
  range,
  format,
  onFormat,
}: Props) => {
  const editor = useSpreadsheetEditing();
  if (!editor) return null;
  const merge = (merge: boolean) => {
    if (range) editor.apply({ kind: "merge", sheet: sheet.name, range, merge });
  };
  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-1">
        <fieldset disabled={!range}>
          <SpreadsheetFormatSelect
            compact
            label={editor.labels.borders}
            value={format?.border ?? "none"}
            options={(
              [
                "none",
                "thin",
                "medium",
                "thick",
                "dotted",
                "dashed",
                "double",
              ] as const
            ).map((value) => ({ value, label: editor.labels[value] }))}
            onChange={(border) => {
              if (
                border === "none" ||
                border === "thin" ||
                border === "medium" ||
                border === "thick" ||
                border === "dotted" ||
                border === "dashed" ||
                border === "double"
              )
                onFormat?.({ border });
            }}
            className="w-32"
          />
        </fieldset>
        <Button
          variant="ghost"
          size="sm"
          disabled={
            !range ||
            (range.startRow === range.endRow &&
              range.startColumn === range.endColumn)
          }
          onClick={() => merge(true)}
        >
          <Grid2X2 className="size-4" />
          {editor.labels.merge}
        </Button>
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          disabled={!range}
          onClick={() => merge(false)}
        >
          <Split className="size-4" />
          {editor.labels.unmerge}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={!range}
          onClick={() => {
            if (range)
              editor.apply({ kind: "clear", sheet: sheet.name, range });
          }}
        >
          <Eraser className="size-4" />
          {editor.labels.clear}
        </Button>
      </div>
    </div>
  );
};
