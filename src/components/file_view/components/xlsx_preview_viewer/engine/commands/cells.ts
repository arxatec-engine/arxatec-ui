import { applyAnchoredPaste } from "./paste.js";
import type { CellRange } from "../domain/types.js";
import type { WorkbookOperation } from "../domain/operations.js";
import type { EngineState } from "../domain/state.js";
import type { WorkbookJournal } from "../workbook/journal.js";
import {
  extendAxis,
  resolveAddress,
  resolveSheet,
} from "../workbook/identity.js";
import { setCellInput } from "../workbook/cell.js";
import { writeSpreadsheetFormat } from "../workbook/write_format.js";
import { cellName } from "../package/xml.js";
import { assertWritableRange } from "../pivots/ranges.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";

function eachRange(
  state: EngineState,
  range: CellRange,
  journal: WorkbookJournal,
  action: (row: number, column: number) => void,
): void {
  if (
    range.endRow >= WORKBOOK_LIMITS.rows ||
    range.endColumn >= WORKBOOK_LIMITS.columns ||
    (range.endRow - range.startRow + 1) *
      (range.endColumn - range.startColumn + 1) >
      WORKBOOK_LIMITS.cells
  )
    throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
  assertWritableRange(state, range);
  const { sheet, identity } = resolveSheet(
    state.workbook,
    state.sheets,
    range.sheetId,
  );
  extendAxis(identity, "row", Math.max(identity.rows.length, range.endRow + 1));
  extendAxis(
    identity,
    "column",
    Math.max(identity.columns.length, range.endColumn + 1),
  );
  for (let row = range.startRow; row <= range.endRow; row++)
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      journal.cell(sheet.id, row, column);
      action(row, column);
    }
}

export function applyCellOperation(
  state: EngineState,
  operation: WorkbookOperation,
  journal: WorkbookJournal,
): boolean {
  const { workbook, sheets } = state;
  if (
    operation.kind === "cell" ||
    operation.kind === "hyperlink" ||
    operation.kind === "paste"
  ) {
    const { sheet, identity, row, column, cell } = resolveAddress(
      workbook,
      sheets,
      operation.address,
    );
    if (
      operation.kind === "paste" &&
      applyAnchoredPaste(state, operation, journal)
    ) {
      state.calculationPending = true;
      return true;
    }
    if (operation.kind === "paste") {
      const range = {
        sheetId: identity.id,
        startRow: row,
        endRow: row + operation.values.length - 1,
        startColumn: column,
        endColumn:
          column +
          Math.max(...operation.values.map((values) => values.length)) -
          1,
      };
      eachRange(state, range, journal, (r, c) => {
        const target = sheet.getCell(r + 1, c + 1);
        if (target.isMerged) throw new Error("SPREADSHEET_PASTE_MERGE");
        setCellInput(target, operation.values[r - row][c - column] ?? "");
      });
    } else {
      assertWritableRange(state, {
        sheetId: identity.id,
        startRow: row,
        endRow: row,
        startColumn: column,
        endColumn: column,
      });
      journal.cell(sheet.id, row, column);
      if (cell.isMerged && cell.master.address !== cell.address)
        throw new Error("SPREADSHEET_MERGE_COVERED");
      if (operation.kind === "cell") setCellInput(cell, operation.input);
      else {
        if (operation.url && !/^(?:https?:\/\/|mailto:|#)/i.test(operation.url))
          throw new Error("SPREADSHEET_LINK_INVALID");
        cell.value = operation.url
          ? { text: operation.text ?? cell.text, hyperlink: operation.url }
          : cell.text;
      }
    }
    state.calculationPending = true;
    return true;
  }
  if (operation.kind === "format" || operation.kind === "clear") {
    const { sheet } = resolveSheet(workbook, sheets, operation.range.sheetId);
    eachRange(state, operation.range, journal, (row, column) => {
      const cell = sheet.getCell(row + 1, column + 1);
      if (operation.kind === "format")
        writeSpreadsheetFormat(cell, operation.format);
      else if (!cell.isMerged || cell.master.address === cell.address)
        cell.value = null;
    });
    if (operation.kind === "clear") state.calculationPending = true;
    return true;
  }
  if (operation.kind === "dimension") {
    journal.structure();
    const { identity, sheet } = resolveSheet(
      workbook,
      sheets,
      operation.sheetId,
    );
    const index = (
      operation.axis === "row" ? identity.rows : identity.columns
    ).indexOf(operation.id);
    if (index < 0) throw new Error("SPREADSHEET_AXIS_MISSING");
    if (operation.axis === "row")
      sheet.getRow(index + 1).height = (operation.size * 3) / 4;
    else
      sheet.getColumn(index + 1).width = Math.max(1, (operation.size - 5) / 7);
    return true;
  }
  if (operation.kind === "merge" || operation.kind === "filter") {
    journal.structure();
    const { sheet } = resolveSheet(workbook, sheets, operation.range.sheetId);
    const { startRow, endRow, startColumn, endColumn } = operation.range;
    const address = `${cellName(startRow, startColumn)}:${cellName(endRow, endColumn)}`;
    if (operation.kind === "filter")
      sheet.autoFilter = operation.enabled ? address : undefined;
    else if (!operation.merge) sheet.unMergeCells(address);
    else {
      for (let row = startRow; row <= endRow; row++)
        for (let column = startColumn; column <= endColumn; column++)
          if (
            (row !== startRow || column !== startColumn) &&
            sheet.getCell(row + 1, column + 1).value !== null
          )
            throw new Error("SPREADSHEET_MERGE_HAS_VALUES");
      sheet.mergeCells(address);
    }
    return true;
  }
  if (operation.kind === "freeze") {
    journal.structure();
    const { sheet } = resolveSheet(workbook, sheets, operation.sheetId);
    sheet.views =
      operation.columns || operation.rows
        ? [
            {
              state: "frozen",
              xSplit: operation.columns,
              ySplit: operation.rows,
            },
          ]
        : [{ state: "normal" }];
    return true;
  }
  return false;
}
