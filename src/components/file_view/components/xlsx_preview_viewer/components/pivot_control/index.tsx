import { useState } from "react";
import { TableProperties } from "lucide-react";
import { Button } from "@/components/button";
import { Dialog, DialogHeader, DialogTitle } from "@/components/dialog";
import { SpreadsheetDialogContent as DialogContent } from "../dialog_content";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { WorkbookPivot } from "../../engine/domain/types.js";
import { SpreadsheetPivotForm } from "../pivot_form";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
  pivot?: WorkbookPivot;
  onClose?: () => void;
}

export const SpreadsheetPivotControl = ({
  sheet,
  selection,
  pivot,
  onClose,
}: Props) => {
  const editor = useSpreadsheetAdvanced();
  const [open, setOpen] = useState(Boolean(pivot));
  if (!editor || editor.readOnly) return null;
  const close = () => {
    setOpen(false);
    onClose?.();
  };
  return (
    <>
      {!pivot && (
        <Button
          variant="ghost"
          size="sm"
          className="h-auto min-w-28 flex-col gap-2 px-3 py-2"
          disabled={!selection}
          aria-label={editor.labels.pivot}
          onClick={() => setOpen(true)}
        >
          <TableProperties className="size-5" aria-hidden />
          {editor.labels.pivotShort ?? editor.labels.pivot}
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent className="spreadsheet-popover max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editor.labels.pivot}</DialogTitle>
          </DialogHeader>
          {open && (
            <SpreadsheetPivotForm
              sheet={sheet}
              selection={selection}
              pivot={pivot}
              onClose={close}
            />
          )}
          {pivot && (
            <div className="flex gap-2 border-t pt-3">
              <Button
                variant="outline"
                onClick={() => {
                  void editor
                    .apply({
                      operations: [{ kind: "pivot_refresh", id: pivot.id }],
                    })
                    .then((ok) => {
                      if (ok) close();
                    });
                }}
              >
                {editor.labels.refreshPivot}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  void editor
                    .apply({
                      operations: [{ kind: "pivot_remove", id: pivot.id }],
                    })
                    .then((ok) => {
                      if (ok) close();
                    });
                }}
              >
                {editor.labels.remove}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
