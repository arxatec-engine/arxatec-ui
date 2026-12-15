import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Ellipsis,
  Grid2X2,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/dropdown_menu";
import { SpreadsheetDropdownMenuContent as DropdownMenuContent } from "../dropdown_content";
import type { useSheetActions } from "../../hooks/use_sheet_actions";
interface Props {
  actions: ReturnType<typeof useSheetActions>;
}
export const SpreadsheetSheetMenu = ({ actions }: Props) => {
  const { editor, identity } = actions;
  if (!editor || !identity) return null;
  const { labels } = editor;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 shrink-0 rounded-lg data-[state=open]:bg-blue-50 data-[state=open]:text-blue-600"
          aria-label={labels.sheets}
        >
          <Ellipsis className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side="top"
        sideOffset={8}
        className="spreadsheet-popover w-[230px] rounded-lg p-1"
      >
        <DropdownMenuLabel className="flex items-center gap-2 px-2 py-1.5 text-[11px] font-normal text-muted-foreground">
          <Grid2X2 className="size-3.5" />
          {identity.name}
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => actions.request("rename")}>
          <Pencil className="size-4" />
          {labels.renameSheet}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.request("duplicate")}>
          <Copy className="size-4" />
          {labels.duplicateSheet}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!actions.canMoveLeft || actions.submitting}
          onSelect={() => actions.move(-1)}
        >
          <ArrowLeft className="size-4" />
          {labels.moveLeft}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!actions.canMoveRight || actions.submitting}
          onSelect={() => actions.move(1)}
        >
          <ArrowRight className="size-4" />
          {labels.moveRight}
        </DropdownMenuItem>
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
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          disabled={
            actions.submitting ||
            editor.workbook.sheets.filter(
              (sheet) => !sheet.state || sheet.state === "visible",
            ).length < 2
          }
          onSelect={() => actions.request("delete")}
        >
          <Trash2 className="size-4" />
          {labels.deleteSheet}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
