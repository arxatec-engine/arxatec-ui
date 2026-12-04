import { Ellipsis, Plus } from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Label } from "@/components/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/dropdown_menu";
import { useSheetActions } from "../../hooks/use_sheet_actions";
import type { SpreadsheetSheet } from "../../types";

interface Props {
  sheet: SpreadsheetSheet;
}

export const SpreadsheetSheetManager = ({ sheet }: Props) => {
  const actions = useSheetActions(sheet);
  const { editor, identity } = actions;
  if (!editor || !identity || editor.readOnly) return null;
  const { labels } = editor;
  const title =
    actions.action === "add"
      ? labels.addSheet
      : actions.action === "duplicate"
        ? labels.duplicateSheet
        : actions.action === "delete"
          ? labels.deleteSheet
          : labels.renameSheet;
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        aria-label={labels.addSheet}
        onClick={() => actions.request("add")}
      >
        <Plus className="size-4" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label={labels.sheets}
          >
            <Ellipsis className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => actions.request("rename")}>
            {labels.renameSheet}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.request("duplicate")}>
            {labels.duplicateSheet}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.move(-1)}>
            {labels.moveLeft}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.move(1)}>
            {labels.moveRight}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {editor.identities
            .filter((sheet) => sheet.state !== "visible")
            .map((hidden) => (
              <DropdownMenuItem
                key={hidden.id}
                onSelect={() =>
                  void editor.apply({
                    operations: [
                      {
                        kind: "sheet_visibility",
                        sheetId: hidden.id,
                        state: "visible",
                      },
                    ],
                  })
                }
              >
                {hidden.name}
              </DropdownMenuItem>
            ))}
          <DropdownMenuItem
            disabled={
              editor.workbook.sheets.filter(
                (sheet) => !sheet.state || sheet.state === "visible",
              ).length < 2
            }
            onSelect={() => actions.request("delete")}
          >
            {labels.deleteSheet}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={actions.action !== null}
        onOpenChange={(open) => {
          if (!open) actions.setAction(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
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
              <Label className="grid gap-2">
                {labels.sheetName}
                <Input
                  autoFocus
                  maxLength={31}
                  required
                  value={actions.name}
                  onChange={(event) => actions.setName(event.target.value)}
                />
              </Label>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => actions.setAction(null)}
              >
                {labels.cancel}
              </Button>
              <Button
                type="submit"
                variant={
                  actions.action === "delete" ? "destructive" : "default"
                }
              >
                {labels.apply}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};
