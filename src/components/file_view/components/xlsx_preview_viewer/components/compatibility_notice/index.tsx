import { Info } from "lucide-react";
import type { SpreadsheetWorkbook } from "../../types";
import type { SpreadsheetEditorLabels } from "../../types/editing";
interface Props {
  workbook: SpreadsheetWorkbook;
  labels: SpreadsheetEditorLabels;
  calculationError?: boolean;
}
export const SpreadsheetCompatibilityNotice = ({
  workbook,
  labels,
  calculationError,
}: Props) => {
  const messages: string[] = [];
  if (
    workbook.capabilities?.features.some(
      (feature) =>
        feature.code === "drawing_shapes" && feature.support === "preserved",
    )
  )
    messages.push(labels.preservedDrawingNotice ?? "");
  if (
    !calculationError &&
    (workbook.calculationPending ||
      workbook.capabilities?.calculation === "cached_external")
  )
    messages.push(
      workbook.capabilities?.calculation === "cached_external"
        ? (labels.externalCalculationPending ?? labels.calculationPending)
        : labels.calculationPending,
    );
  if (!messages.some(Boolean)) return null;
  return (
    <div
      data-slot="spreadsheet-compatibility"
      role="status"
      className="flex min-h-8 shrink-0 items-center gap-3 overflow-x-auto border-b bg-muted/30 px-4 py-2 text-[11px]"
    >
      <Info className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="shrink-0 border-r pr-3 text-foreground">
        {labels.compatibility ?? "Workbook compatibility"}
      </span>
      <span className="text-muted-foreground">
        {messages.filter(Boolean).join("  •  ")}
      </span>
    </div>
  );
};
