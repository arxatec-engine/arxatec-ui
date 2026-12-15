import { Plus } from "lucide-react";
import { Button } from "@/components/button";
import { useSheetActions } from "../../hooks/use_sheet_actions";
import { useSpreadsheetEditing } from "../../contexts/editing";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { selectionLabel, selectionRange } from "../../utilities/selection";
import { SpreadsheetSheetDialog } from "../sheet_dialog";
import { SpreadsheetSheetMenu } from "../sheet_menu";
interface Props {
  sheet: SpreadsheetSheet;
  selection?: SpreadsheetSelection | null;
}
export const SpreadsheetSheetManager = ({ sheet, selection }: Props) => {
  const actions = useSheetActions(sheet);
  const editing = useSpreadsheetEditing();
  const { editor, identity } = actions;
  if (!editor || !identity || editor.readOnly) return null;
  const address = selection
    ? selectionLabel(selectionRange(selection, sheet.merges))
    : null;
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 shrink-0"
        aria-label={editor.labels.addSheet}
        onClick={() => actions.request("add")}
      >
        <Plus className="size-4" />
      </Button>
      <div className="ml-auto flex min-w-0 items-center gap-2">
        {address && (
          <span className="border-r pr-2 text-[11px] text-muted-foreground">
            {editing?.labels.cell ?? "Cell"} {address}
          </span>
        )}
        <SpreadsheetSheetMenu actions={actions} />
      </div>
      <SpreadsheetSheetDialog actions={actions} />
    </>
  );
};
