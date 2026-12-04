import { useLayoutEffect, useRef, useState } from "react";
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
  const navigate = (id: string, row?: number, column?: number) => {
    if (!sheets.some((sheet) => key(sheet) === id)) return;
    setRequested(id);
    anchored.current = null;
    const point =
      row === undefined || column === undefined ? null : { row, column };
    clipboard.select(point ? { anchor: point, focus: point } : null);
    editor?.onSelectionChange?.(null);
  };
  useLayoutEffect(() => {
    const selection = anchored.current;
    if (!identity || !selection || selection.anchor.sheetId !== identity.id)
      return;
    const anchor = {
      row: identity.rows.indexOf(selection.anchor.rowId),
      column: identity.columns.indexOf(selection.anchor.columnId),
    };
    const focus = {
      row: identity.rows.indexOf(selection.focus.rowId),
      column: identity.columns.indexOf(selection.focus.columnId),
    };
    if (
      [anchor.row, anchor.column, focus.row, focus.column].some(
        (index) => index < 0,
      )
    )
      return;
    clipboard.select({ anchor, focus });
  }, [identity, clipboard.select]);
  return { sheet, sheets, activeSheet, clipboard, select, navigate };
};
