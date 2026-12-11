import type { CellRange } from "../../engine/domain/types.js";
export { formulaIdentityAddress as spreadsheetAddress } from "../../engine/workbook/intent_address.js";

export function spreadsheetRangesOverlap(
  first: CellRange,
  second: CellRange,
): boolean {
  return (
    first.sheetId === second.sheetId &&
    first.startRow <= second.endRow &&
    first.endRow >= second.startRow &&
    first.startColumn <= second.endColumn &&
    first.endColumn >= second.startColumn
  );
}

export function spreadsheetAxisPosition(
  ids: string[],
  next: number,
  prefix: string,
  id: string,
): number {
  const index = ids.indexOf(id);
  if (index >= 0) return index;
  const sequence = Number(id.slice(prefix.length));
  return id.startsWith(prefix) &&
    Number.isSafeInteger(sequence) &&
    sequence >= next
    ? ids.length + sequence - next
    : -1;
}
