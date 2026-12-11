import { useState } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import { Button } from "@/components/button";
import { Dialog, DialogHeader, DialogTitle } from "@/components/dialog";
import { SpreadsheetDialogContent as DialogContent } from "../dialog_content";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { WorkbookChart } from "../../engine/domain/types.js";
import { SpreadsheetChartForm } from "../chart_form";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
  chart?: WorkbookChart;
  onClose?: () => void;
}

export const SpreadsheetChartControl = ({
  sheet,
  selection,
  chart,
  onClose,
}: Props) => {
  const editor = useSpreadsheetAdvanced();
  const [open, setOpen] = useState(Boolean(chart));
  if (!editor || editor.readOnly) return null;
  const close = () => {
    setOpen(false);
    onClose?.();
  };
  return (
    <>
      {!chart && (
        <Button
          variant="ghost"
          size="sm"
          className="h-auto min-w-28 flex-col gap-2 px-3 py-2"
          disabled={!selection}
          aria-label={editor.labels.chart}
          onClick={() => setOpen(true)}
        >
          <ChartNoAxesCombined className="size-5" aria-hidden />
          {editor.labels.chartShort ?? editor.labels.chart}
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent className="spreadsheet-popover">
          <DialogHeader>
            <DialogTitle>{editor.labels.chart}</DialogTitle>
          </DialogHeader>
          {open && (
            <SpreadsheetChartForm
              sheet={sheet}
              selection={selection}
              chart={chart}
              onClose={close}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
