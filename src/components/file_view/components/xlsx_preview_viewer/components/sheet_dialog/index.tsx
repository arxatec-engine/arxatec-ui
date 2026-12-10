import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Label } from "@/components/label";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/dialog";
import { SpreadsheetDialogContent as DialogContent } from "../dialog_content";
import type { useSheetActions } from "../../hooks/use_sheet_actions";
interface Props {
  actions: ReturnType<typeof useSheetActions>;
}
export const SpreadsheetSheetDialog = ({ actions }: Props) => {
  const labels = actions.editor?.labels;
  if (!labels) return null;
  const title =
    actions.action === "add"
      ? labels.addSheet
      : actions.action === "duplicate"
        ? labels.duplicateSheet
        : actions.action === "delete"
          ? labels.deleteSheet
          : labels.renameSheet;
  const Icon =
    actions.action === "add"
      ? Plus
      : actions.action === "duplicate"
        ? Copy
        : actions.action === "delete"
          ? Trash2
          : Pencil;
  return (
    <Dialog
      open={actions.action !== null}
      onOpenChange={(open) => {
        if (!open) actions.setAction(null);
      }}
    >
      <DialogContent className="spreadsheet-popover w-[calc(100vw-2rem)] max-w-[434px] gap-4 rounded-xl p-[18px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Icon className="size-4" />
            </span>
            {title}
          </DialogTitle>
          <DialogDescription
            className={actions.action === "delete" ? undefined : "sr-only"}
          >
            {actions.action === "delete"
              ? labels.deleteSheetDescription
              : labels.sheetName}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void actions.submit();
          }}
        >
          {actions.action !== "delete" && (
            <Label className="grid gap-2 text-xs">
              {labels.sheetName}
              <Input
                autoFocus
                onFocus={(event) => event.target.select()}
                maxLength={31}
                required
                disabled={actions.submitting}
                value={actions.name}
                onChange={(event) => actions.setName(event.target.value)}
                className="h-9 rounded-lg"
              />
            </Label>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actions.submitting}
              onClick={() => actions.setAction(null)}
            >
              {labels.cancel}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={actions.submitting}
              variant={actions.action === "delete" ? "destructive" : "default"}
            >
              {actions.action === "add" ? labels.addSheet : labels.apply}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
