import { describe, expect, it } from "vitest";

import { SPREADSHEET_EDITOR_LIMITS } from "../constants/editor";
import type {
  SpreadsheetCell,
  SpreadsheetSelection,
  SpreadsheetSheet,
} from "../types";
import { spreadsheetAutoSum } from "./autosum";

const number = (value: number): SpreadsheetCell => ({
  text: String(value),
  value,
  style: {},
});

const sheet = (cells: Record<string, SpreadsheetCell> = {}): SpreadsheetSheet => ({
  id: "data",
  name: "Data",
  rowCount: 20,
  columnCount: 10,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: {},
  columns: {},
  merges: [],
  cells,
});

const select = (
  row: number,
  column: number,
  endRow = row,
  endColumn = column,
): SpreadsheetSelection => ({
  anchor: { row, column },
  focus: { row: endRow, column: endColumn },
});

describe("spreadsheetAutoSum", () => {
  it("prepares the full selected rectangle in an empty cell below it without changing the sheet", () => {
    const data = sheet({
      "1:1": number(2),
      "1:2": number(3),
      "2:1": number(4),
      "2:2": number(5),
    });
    const before = structuredClone(data);

    expect(spreadsheetAutoSum(data, select(1, 1, 2, 2))).toEqual({
      row: 3,
      column: 1,
      input: "=SUM(B2:C3)",
    });
    expect(data).toEqual(before);
  });

  it("normalizes a reversed vertical selection", () => {
    const data = sheet({ "1:1": number(2), "2:1": number(3) });

    expect(spreadsheetAutoSum(data, select(2, 1, 1, 1))).toEqual({
      row: 3,
      column: 1,
      input: "=SUM(B2:B3)",
    });
  });

  it("uses the first column of a reversed rectangle for the result", () => {
    const data = sheet({
      "1:1": number(2),
      "1:2": number(3),
      "2:1": number(4),
      "2:2": number(5),
    });

    expect(spreadsheetAutoSum(data, select(2, 2, 1, 1))).toEqual({
      row: 3,
      column: 1,
      input: "=SUM(B2:C3)",
    });
  });

  it("treats a single occupied cell as the range and keeps its value", () => {
    const data = sheet({ "1:1": number(2) });
    const before = structuredClone(data);

    expect(spreadsheetAutoSum(data, select(1, 1))).toEqual({
      row: 2,
      column: 1,
      input: "=SUM(B2)",
    });
    expect(data).toEqual(before);
  });

  it("skips occupied cells, formulas without displayed results and merged destinations", () => {
    const data = sheet({
      "1:1": number(2),
      "2:1": number(3),
      "3:1": { text: "Do not replace", value: "Do not replace", style: {} },
      "4:1": { text: "", formula: "A1", missingResult: true, style: {} },
      "5:1": { text: "", value: 0, style: {} },
    });
    data.merges = [{ startRow: 6, endRow: 7, startColumn: 1, endColumn: 2 }];
    const before = structuredClone(data);

    expect(spreadsheetAutoSum(data, select(1, 1, 2, 1))).toEqual({
      row: 8,
      column: 1,
      input: "=SUM(B2:B3)",
    });
    expect(data).toEqual(before);
  });

  it("accepts a styled blank as a destination", () => {
    const data = sheet({
      "1:1": number(2),
      "2:1": number(3),
      "3:1": { text: "", style: { fontWeight: "bold" } },
    });

    expect(spreadsheetAutoSum(data, select(1, 1, 2, 1))).toEqual({
      row: 3,
      column: 1,
      input: "=SUM(B2:B3)",
    });
  });

  it("infers the contiguous numbers above an empty result cell, including zero", () => {
    const data = sheet({
      "0:1": { text: "Header", value: "Header", style: {} },
      "1:1": number(0),
      "2:1": number(-4),
    });

    expect(spreadsheetAutoSum(data, select(3, 1))).toEqual({
      row: 3,
      column: 1,
      input: "=SUM(B2:B3)",
    });
  });

  it("infers the contiguous numbers to the left when there are none above", () => {
    const data = sheet({
      "1:0": { text: "Header", value: "Header", style: {} },
      "1:1": number(7),
      "1:2": number(9),
    });

    expect(spreadsheetAutoSum(data, select(1, 3))).toEqual({
      row: 1,
      column: 3,
      input: "=SUM(B2:C2)",
    });
  });

  it("stops an inferred range at a blank instead of including distant numbers", () => {
    const data = sheet({
      "0:1": number(50),
      "2:1": number(8),
      "3:1": number(9),
    });

    expect(spreadsheetAutoSum(data, select(4, 1))).toEqual({
      row: 4,
      column: 1,
      input: "=SUM(B3:B4)",
    });
  });

  it("returns null for an empty cell without adjacent numbers", () => {
    const data = sheet({ "0:0": number(50) });

    expect(spreadsheetAutoSum(data, select(2, 2))).toBeNull();
  });

  it("does not infer numeric-looking text as a number", () => {
    const data = sheet({ "1:1": { text: "42", value: "42", style: {} } });

    expect(spreadsheetAutoSum(data, select(2, 1))).toBeNull();
  });

  it("does not infer through a merged cell", () => {
    const data = sheet({ "1:1": number(8) });
    data.merges = [{ startRow: 2, endRow: 2, startColumn: 1, endColumn: 2 }];

    expect(spreadsheetAutoSum(data, select(3, 1))).toBeNull();
  });

  it("does not use a merged blank as the result cell", () => {
    const data = sheet({ "0:1": number(4), "1:1": number(8) });
    data.merges = [{ startRow: 2, endRow: 2, startColumn: 1, endColumn: 2 }];

    expect(spreadsheetAutoSum(data, select(2, 1))).toBeNull();
  });

  it("returns null if the selected source ends at the last editable row", () => {
    const last = SPREADSHEET_EDITOR_LIMITS.rows - 1;
    const data = sheet({ [`${last}:1`]: number(1) });

    expect(spreadsheetAutoSum(data, select(last, 1))).toBeNull();
  });
});
