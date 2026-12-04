import type { EngineState } from "../domain/state.js";
import type {
  CellValue,
  WorkbookPivot,
  CellRange,
  PivotMeasure,
} from "../domain/types.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import { resolveAddress, extendAxis } from "../workbook/identity.js";
import { pivotData, pivotRecordVisible, type PivotData } from "./data.js";
import { assertPivotOutput, clearPivotOutput } from "./ranges.js";
import type { WorkbookJournal } from "../workbook/journal.js";

export interface PivotReport {
  range: CellRange;
  values: CellValue[][];
  rowKeys: CellValue[][];
  columnKeys: CellValue[][];
}

function aggregate(records: CellValue[][], measure: PivotMeasure): CellValue {
  const present = records
    .map((row) => row[measure.field])
    .filter((value) => value !== null && value !== "");
  const numbers = present.filter(
    (value): value is number => typeof value === "number",
  );
  if (measure.aggregation === "count") return present.length;
  if (!numbers.length) return measure.aggregation === "sum" ? 0 : null;
  if (measure.aggregation === "min")
    return numbers.reduce((min, value) => Math.min(min, value), Infinity);
  if (measure.aggregation === "max")
    return numbers.reduce((max, value) => Math.max(max, value), -Infinity);
  const sum = numbers.reduce((total, value) => total + value, 0);
  return measure.aggregation === "average" ? sum / numbers.length : sum;
}

export function buildPivotReport(
  state: EngineState,
  pivot: WorkbookPivot,
  data: PivotData = pivotData(state, pivot),
): PivotReport {
  const records = data.records.filter((record) =>
    pivotRecordVisible(pivot, record),
  );
  const tuples = (fields: number[]) => {
    const result = new Map<string, CellValue[]>();
    for (const record of records) {
      const values = fields.map((field) => record[field]);
      result.set(JSON.stringify(values), values);
    }
    return fields.length ? [...result.values()] : [[]];
  };
  const rowKeys = tuples(pivot.rows);
  const columnKeys = tuples(pivot.columns);
  const groups = new Map<string, CellValue[][]>();
  for (const record of records) {
    const row = pivot.rows.map((field) => record[field]);
    const column = pivot.columns.map((field) => record[field]);
    const key = JSON.stringify([row, column]);
    const group = groups.get(key) ?? [];
    group.push(record);
    groups.set(key, group);
  }
  const headers: CellValue[] = pivot.rows.map((field) => data.headers[field]);
  if (!headers.length) headers.push("Values");
  for (const column of columnKeys)
    for (const measure of pivot.values)
      headers.push([...column, measure.name].join(" / "));
  const values: CellValue[][] = [headers];
  for (const row of rowKeys) {
    const line: CellValue[] = row.length ? [...row] : ["Total"];
    for (const column of columnKeys) {
      const group = groups.get(JSON.stringify([row, column])) ?? [];
      for (const measure of pivot.values) line.push(aggregate(group, measure));
    }
    values.push(line);
  }
  if (pivot.rows.length) {
    const total: CellValue[] = [
      "Grand Total",
      ...pivot.rows.slice(1).map(() => null),
    ];
    for (const column of columnKeys) {
      const subset = records.filter((record) =>
        pivot.columns.every((field, index) => record[field] === column[index]),
      );
      for (const measure of pivot.values)
        total.push(aggregate(subset, measure));
    }
    values.push(total);
  }
  const address = resolveAddress(state.workbook, state.sheets, pivot.target);
  const range = {
    sheetId: pivot.target.sheetId,
    startRow: address.row,
    endRow: address.row + values.length - 1,
    startColumn: address.column,
    endColumn: address.column + headers.length - 1,
  };
  if (
    range.endRow >= WORKBOOK_LIMITS.rows ||
    range.endColumn >= WORKBOOK_LIMITS.columns ||
    values.length * headers.length > WORKBOOK_LIMITS.cells
  )
    throw new Error("SPREADSHEET_PIVOT_LIMIT");
  return { range, values, rowKeys, columnKeys };
}

export function refreshWorkbookPivots(
  state: EngineState,
  journal?: WorkbookJournal,
): boolean {
  const sources = state.objects.pivots.reduce(
    (total, pivot) =>
      total +
      (pivot.source.endRow - pivot.source.startRow + 1) *
        (pivot.source.endColumn - pivot.source.startColumn + 1),
    0,
  );
  if (sources > WORKBOOK_LIMITS.pivotSourceCells)
    throw new Error("SPREADSHEET_PIVOT_LIMIT");
  const reports = state.objects.pivots.map((pivot) => {
    const data = pivotData(state, pivot);
    return { pivot, data, report: buildPivotReport(state, pivot, data) };
  });
  const ranges = new Map(
    reports.map(({ pivot, report }) => [pivot.id, report.range]),
  );
  let cells = 0;
  for (const { pivot, report } of reports) {
    cells += report.values.length * report.values[0].length;
    if (cells > WORKBOOK_LIMITS.cells)
      throw new Error("SPREADSHEET_PIVOT_LIMIT");
    assertPivotOutput(state, pivot, report.range, ranges);
  }
  const changed = reports.filter(({ pivot, report }) => {
    const previous = state.pivotRanges.get(pivot.id);
    if (JSON.stringify(previous) !== JSON.stringify(report.range)) return true;
    const { sheet } = resolveAddress(
      state.workbook,
      state.sheets,
      pivot.target,
    );
    return report.values.some((row, r) =>
      row.some(
        (value, c) =>
          sheet.getCell(
            report.range.startRow + r + 1,
            report.range.startColumn + c + 1,
          ).value !== value,
      ),
    );
  });
  for (const { pivot } of changed) clearPivotOutput(state, pivot.id, journal);
  for (const { pivot, report } of changed) {
    const { sheet, identity } = resolveAddress(
      state.workbook,
      state.sheets,
      pivot.target,
    );
    extendAxis(
      identity,
      "row",
      Math.max(identity.rows.length, report.range.endRow + 1),
    );
    extendAxis(
      identity,
      "column",
      Math.max(identity.columns.length, report.range.endColumn + 1),
    );
    for (let row = 0; row < report.values.length; row++)
      for (let column = 0; column < report.values[row].length; column++) {
        const cell = sheet.getCell(
          report.range.startRow + row + 1,
          report.range.startColumn + column + 1,
        );
        journal?.cell(
          sheet.id,
          report.range.startRow + row,
          report.range.startColumn + column,
        );
        cell.value = report.values[row][column];
        if (!journal)
          state.dirtyCells.add(
            `${sheet.id}:${report.range.startRow + row}:${report.range.startColumn + column}`,
          );
        if (!row || (row === report.values.length - 1 && pivot.rows.length))
          cell.font = { ...cell.font, bold: true };
      }
    state.pivotRanges.set(pivot.id, report.range);
  }
  for (const { pivot, report, data } of reports) {
    state.pivotReports.set(pivot.id, report);
    state.pivotCaches.set(pivot.id, data);
  }
  return changed.length > 0;
}
