import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SpreadsheetEditingCell } from "../../components/editing_cell";
import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import { SPREADSHEET_LABELS } from "../../constants/labels";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type { SpreadsheetGridView, SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { SpreadsheetEditorController } from "../../types/interaction";
import { createSpreadsheetCellDraft } from "../../utilities/editor/draft";
import type { SpreadsheetProjection } from "../../utilities/editor/projection";
import { axis } from "../../utilities/grid_layout";
import { useGridEditing } from ".";

const selectionAt = (row: number): SpreadsheetSelection => ({
  anchor: { row, column: 0 },
  focus: { row, column: 0 },
});

const sheet = (name: string, values: Record<string, number>): SpreadsheetSheet => ({
  id: "data",
  name,
  rowCount: 5,
  columnCount: 2,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: {},
  columns: {},
  merges: [],
  cells: Object.fromEntries(Object.entries(values).map(([key, value]) => [
    key, { value, text: String(value), style: {} },
  ])),
});

const projection = (): SpreadsheetProjection => ({
  identities: [{
    id: "data", name: "Datos", state: "visible",
    rows: ["r1", "r2", "r3", "r4", "r5"], columns: ["a", "b"],
    nextRow: 5, nextColumn: 2, rowCount: 5, columnCount: 2,
    defaultRowHeight: 20, defaultColumnWidth: 80, merges: [],
  }],
  workbook: { basic: false, sheets: [sheet("Datos", { "1:0": 12, "1:1": 5, "2:0": 99 })] },
  objects: { charts: [], images: [], pivots: [] },
  protectedRanges: [],
});

function GridHarness({ sheet, selection, select }: {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection;
  select: (selection: SpreadsheetSelection | null) => void;
}) {
  const editor = useGridEditing(sheet, selection, select);
  const rows = axis(6, sheet.rows, sheet.defaultRowHeight, 1);
  const columns = axis(2, sheet.columns, sheet.defaultColumnWidth, 1);
  const grid: SpreadsheetGridView = {
    id: "test-grid", sheet, scale: 1, range: null, labels: SPREADSHEET_LABELS,
    editing: editor.editing,
    layout: { rows, columns, rowCount: 6, columnCount: 2,
      virtualRows: [], virtualColumns: [], visibleMerges: [], renderedRows: [] },
  };
  return (
    <div role="grid" tabIndex={0} onKeyDown={(event) => editor.onKeyDown(event)}>
      <SpreadsheetEditingCell grid={grid} />
    </div>
  );
}

function setup() {
  let current = projection();
  const apply = vi.fn(() => true);
  const fallbackApply = vi.fn(() => true);
  const reportError = vi.fn();
  const select = vi.fn();
  const controller: SpreadsheetEditorController = {
    beginCell: (sheet, row, column) => createSpreadsheetCellDraft({
      projection: () => current, sheet, row, column, apply, reportError,
    }),
    apply: fallbackApply,
    registerDraft: vi.fn(),
    labels: SPREADSHEET_EDITOR_LABELS,
  };
  const view = (selectedRow: number) => (
    <SpreadsheetEditingContext.Provider value={controller}>
      <GridHarness sheet={current.workbook.sheets[0]} selection={selectionAt(selectedRow)} select={select} />
    </SpreadsheetEditingContext.Provider>
  );
  const rendered = render(view(1));
  return {
    apply, fallbackApply, reportError, select,
    current: () => current,
    update: (next: SpreadsheetProjection, selectedRow: number) => {
      current = next;
      rendered.rerender(view(selectedRow));
    },
  };
}

describe("grid editing with a stable cell draft", () => {
  it("keeps the same textarea and commits A2 at A3 after a remote insert and rename", () => {
    const harness = setup();
    fireEvent.keyDown(screen.getByRole("grid"), { key: "F2" });
    const input = screen.getByRole("textbox", { name: "Edit cell" });
    expect(input).toHaveValue("12");
    expect(input).toHaveFocus();
    expect(input.closest('[data-slot="spreadsheet-editing-cell"]')).toHaveStyle({ top: "48px" });
    fireEvent.change(input, { target: { value: "=B2+1" } });

    const old = harness.current();
    const data = old.identities[0];
    harness.update({
      ...old,
      identities: [{ ...data, name: "Ventas", rows: ["r1", "remote-row", ...data.rows.slice(1)] }],
      workbook: { ...old.workbook, sheets: [sheet("Ventas", { "1:0": 88, "2:0": 12, "2:1": 5 })] },
    }, 2);

    expect(screen.getByRole("textbox", { name: "Edit cell" })).toBe(input);
    expect(input).toHaveFocus();
    expect(input).toHaveValue("=B2+1");
    expect(input.closest('[data-slot="spreadsheet-editing-cell"]')).toHaveStyle({ top: "68px" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(harness.apply).toHaveBeenCalledOnce();
    expect(harness.apply).toHaveBeenCalledWith(
      { kind: "cell", sheet: "Ventas", row: 2, column: 0, input: "=B2+1" },
      expect.objectContaining({
        kind: "cell",
        address: { sheetId: "data", rowId: "r2", columnId: "a" },
        input: "=B2+1",
        references: [expect.objectContaining({ token: "B2", range: expect.objectContaining({
          anchor: { startRowId: "r2", endRowId: "r2", startColumnId: "b", endColumnId: "b" },
        }) })],
      }),
    );
    expect(harness.fallbackApply).not.toHaveBeenCalled();
    expect(harness.reportError).not.toHaveBeenCalled();
    expect(harness.select).toHaveBeenCalledWith(selectionAt(3));
  });

  it("retains the draft and rejects Enter when the target row is deleted", () => {
    const harness = setup();
    fireEvent.keyDown(screen.getByRole("grid"), { key: "F2" });
    const input = screen.getByRole("textbox", { name: "Edit cell" });
    fireEvent.change(input, { target: { value: "Unsent value" } });
    const old = harness.current();
    const data = old.identities[0];
    harness.update({
      ...old,
      identities: [{ ...data, rows: data.rows.filter((id) => id !== "r2") }],
      workbook: { ...old.workbook, sheets: [sheet("Datos", { "1:0": 99 })] },
    }, 1);

    expect(screen.getByRole("textbox", { name: "Edit cell" })).toBe(input);
    expect(input).toHaveValue("Unsent value");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(harness.reportError).toHaveBeenCalledWith(expect.objectContaining({ message: "SPREADSHEET_CELL_MISSING" }));
    expect(harness.apply).not.toHaveBeenCalled();
    expect(harness.fallbackApply).not.toHaveBeenCalled();
    expect(harness.select).not.toHaveBeenCalled();
    expect(input).toHaveValue("Unsent value");
    expect(input).toHaveFocus();
  });
});
