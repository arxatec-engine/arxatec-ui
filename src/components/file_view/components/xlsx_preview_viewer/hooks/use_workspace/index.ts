import { useLayoutEffect, useRef, useState } from "react";
import { spreadsheetAxisPosition } from "../../utilities/editor/address";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useSpreadsheetClipboard } from "../use_spreadsheet_clipboard";
import type {
  FileXlsxPreviewViewerLabels,
  SpreadsheetSelection,
  SpreadsheetWorkbook,
} from "../../types";
import type { SpreadsheetPeer } from "../../types/collaboration";

export const useSpreadsheetWorkspace = (
  workbook: SpreadsheetWorkbook,
  labels: FileXlsxPreviewViewerLabels,
) => {
  const editor = useSpreadsheetAdvanced();
  const sheets = workbook.sheets.filter(
    (sheet) => !sheet.state || sheet.state === "visible",
  );
  const [navigationTarget, setNavigationTarget] = useState<{
    row: number;
    column: number;
  }>();
  const [requested, setRequested] = useState<string>();
  const key = (sheet: (typeof sheets)[number]) =>
    sheet.id ?? String(workbook.sheets.indexOf(sheet));
  const sheet = sheets.find((sheet) => key(sheet) === requested) ?? sheets[0];
  const activeSheet = sheet ? key(sheet) : "";
  const clipboard = useSpreadsheetClipboard(sheet, labels);
  const anchored = useRef<SpreadsheetPeer["selection"]>(null);
  const identity = editor?.identities.find((entry) => entry.id === sheet?.id);
  const select = (selection: SpreadsheetSelection | null) => {
    clipboard.select(selection);
    anchored.current =
      selection && identity && editor
        ? {
            anchor: editor.address(
              identity,
              selection.anchor.row,
              selection.anchor.column,
            ),
            focus: editor.address(
              identity,
              selection.focus.row,
              selection.focus.column,
            ),
          }
        : null;
    editor?.onSelectionChange?.(anchored.current);
  };
  const navigate = (
    id: string,
    row?: number,
    column?: number,
    options?: { allowPending?: boolean },
  ) => {
    if (!options?.allowPending && !sheets.some((sheet) => key(sheet) === id))
      return;
    setRequested(id);
    const point =
      row === undefined || column === undefined ? null : { row, column };
    const target = editor?.identities.find((entry) => entry.id === id);
    const selected = point ? { anchor: point, focus: point } : null;
    clipboard.select(selected);
    anchored.current =
      selected && target && editor
        ? {
            anchor: editor.address(
              target,
              selected.anchor.row,
              selected.anchor.column,
            ),
            focus: editor.address(
              target,
              selected.focus.row,
              selected.focus.column,
            ),
          }
        : null;
    setNavigationTarget(point ?? undefined);
    editor?.onSelectionChange?.(anchored.current);
  };
  useLayoutEffect(() => {
    const selection = anchored.current;
    if (!identity || !selection || selection.anchor.sheetId !== identity.id)
      return;
    const anchor = {
      row: spreadsheetAxisPosition(
        identity.rows,
        identity.nextRow,
        `seed:${identity.id}:row:`,
        selection.anchor.rowId,
      ),
      column: spreadsheetAxisPosition(
        identity.columns,
        identity.nextColumn,
        `seed:${identity.id}:column:`,
        selection.anchor.columnId,
      ),
    };
    const focus = {
      row: spreadsheetAxisPosition(
        identity.rows,
        identity.nextRow,
        `seed:${identity.id}:row:`,
        selection.focus.rowId,
      ),
      column: spreadsheetAxisPosition(
        identity.columns,
        identity.nextColumn,
        `seed:${identity.id}:column:`,
        selection.focus.columnId,
      ),
    };
    if (
      [anchor.row, anchor.column, focus.row, focus.column].some(
        (index) => index < 0,
      )
    )
      return;
    clipboard.select({ anchor, focus });
  }, [identity, clipboard.select]);
  return {
    sheet,
    sheets,
    activeSheet,
    clipboard,
    select,
    navigate,
    navigationTarget,
  };
};
