import { Eraser, Merge, Split } from "lucide-react";
import { Button } from "@/components/button";
import { useSpreadsheetEditing } from "../../contexts/editing";
import type { SpreadsheetMerge, SpreadsheetSheet } from "../../types";

interface Props {
  sheet: SpreadsheetSheet;
  range: SpreadsheetMerge | null;
}

export const SpreadsheetCellActions = ({ sheet, range }: Props) => {
  const editor = useSpreadsheetEditing();
  if (!editor) return null;
  const merge = (merge: boolean) => {
    if (range) editor.apply({ kind: "merge", sheet: sheet.name, range, merge });
  };
  return (
    <div className="grid min-w-36 gap-1">
      <Button
        variant="ghost"
        size="sm"
        className="justify-start"
        disabled={
          !range ||
          (range.startRow === range.endRow &&
            range.startColumn === range.endColumn)
        }
        onClick={() => merge(true)}
      >
        <Merge className="size-4" aria-hidden />
        {editor.labels.merge}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="justify-start"
        disabled={!range}
        onClick={() => merge(false)}
      >
        <Split className="size-4" aria-hidden />
        {editor.labels.unmerge}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="justify-start"
        disabled={!range}
        onClick={() => {
          if (range) editor.apply({ kind: "clear", sheet: sheet.name, range });
        }}
      >
        <Eraser className="size-4" aria-hidden />
        {editor.labels.clear}
      </Button>
    </div>
  );
};
