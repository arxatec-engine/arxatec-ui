import type { SpreadsheetSelection } from "../types";
import { columnLabel } from "./column_label";

export function spreadsheetSelectionAddress(
  selection: SpreadsheetSelection,
): string {
  const { anchor, focus } = selection;
  const start = `${columnLabel(Math.min(anchor.column, focus.column))}${Math.min(anchor.row, focus.row) + 1}`;
  const end = `${columnLabel(Math.max(anchor.column, focus.column))}${Math.max(anchor.row, focus.row) + 1}`;
  return start === end ? start : `${start}:${end}`;
}

export function spreadsheetReferenceAllowed(
  value: string,
  caret: number,
): boolean {
  if (!value.startsWith("=")) return false;
  const prefix = value.slice(0, caret);
  let quoted = false;
  for (let index = 0; index < prefix.length; index++) {
    if (prefix[index] !== '"') continue;
    if (quoted && prefix[index + 1] === '"') index++;
    else quoted = !quoted;
  }
  return !quoted && /[=+\-*/^&<>(:,;]\s*$/.test(prefix);
}
