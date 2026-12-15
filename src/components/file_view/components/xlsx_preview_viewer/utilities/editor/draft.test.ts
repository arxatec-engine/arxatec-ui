import { describe, expect, it, vi } from "vitest";

import type { SpreadsheetIdentity, SpreadsheetProjection } from "./projection";
import { createSpreadsheetCellDraft } from "./draft";

const identity = (id: string, name: string): SpreadsheetIdentity => ({
  id,
  name,
  state: "visible",
  rows: [`${id}-row-1`, `${id}-row-2`, `${id}-row-3`],
  columns: [`${id}-column-a`, `${id}-column-b`],
  nextRow: 3,
  nextColumn: 2,
  rowCount: 3,
  columnCount: 2,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  merges: [],
});

const projection = (): SpreadsheetProjection => ({
  identities: [identity("data", "Datos"), identity("summary", "Resumen")],
  workbook: { basic: false, sheets: [] },
  objects: { charts: [], images: [], pivots: [] },
  protectedRanges: [],
});

describe("spreadsheet cell draft", () => {
  it("keeps the target and formula references from A2 after a row insertion and sheet rename", () => {
    const baseline = projection();
    let current = baseline;
    const apply = vi.fn(() => true);
    const reportError = vi.fn();
    const draft = createSpreadsheetCellDraft({
      projection: () => current,
      sheet: "Datos",
      row: 1,
      column: 0,
      apply,
      reportError,
    });
    expect(draft).not.toBeNull();
    if (!draft) throw new Error("Expected an A2 draft");
    const originalId = draft.id;
    expect(draft.position()).toEqual({ sheet: "Datos", row: 1, column: 0 });

    current = {
      ...baseline,
      identities: baseline.identities.map((sheet) => sheet.id === "data"
        ? { ...sheet, name: "Ventas", rows: [sheet.rows[0], "remote-row", ...sheet.rows.slice(1)] }
        : sheet),
    };
    expect(draft.id).toBe(originalId);
    expect(draft.position()).toEqual({ sheet: "Ventas", row: 2, column: 0 });
    expect(draft.commit("=B2+Resumen!$A$1")).toBe(true);
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith(
      { kind: "cell", sheet: "Ventas", row: 2, column: 0, input: "=B2+Resumen!$A$1" },
      {
        kind: "cell",
        address: { sheetId: "data", rowId: "data-row-2", columnId: "data-column-a" },
        input: "=B2+Resumen!$A$1",
        references: [
          { start: 1, token: "B2", range: {
            sheetId: "data", startRow: 1, endRow: 1, startColumn: 1, endColumn: 1,
            anchor: { startRowId: "data-row-2", endRowId: "data-row-2",
              startColumnId: "data-column-b", endColumnId: "data-column-b" },
          } },
          { start: 4, token: "Resumen!$A$1", range: {
            sheetId: "summary", startRow: 0, endRow: 0, startColumn: 0, endColumn: 0,
            anchor: { startRowId: "summary-row-1", endRowId: "summary-row-1",
              startColumnId: "summary-column-a", endColumnId: "summary-column-a" },
          } },
        ],
      },
    );
    expect(reportError).not.toHaveBeenCalled();
  });

  it.each(["row", "column", "sheet"] as const)(
    "rejects a draft when its target %s is removed without applying to another cell",
    (removed) => {
      const baseline = projection();
      let current = baseline;
      const apply = vi.fn(() => true);
      const reportError = vi.fn();
      const draft = createSpreadsheetCellDraft({
        projection: () => current,
        sheet: "Datos",
        row: 1,
        column: 0,
        apply,
        reportError,
      });
      if (!draft) throw new Error("Expected an A2 draft");
      current = {
        ...baseline,
        identities: baseline.identities.flatMap((sheet) => {
          if (sheet.id !== "data") return [sheet];
          if (removed === "sheet") return [];
          return [{
            ...sheet,
            rows: removed === "row" ? sheet.rows.filter((id) => id !== "data-row-2") : sheet.rows,
            columns: removed === "column" ? sheet.columns.filter((id) => id !== "data-column-a") : sheet.columns,
          }];
        }),
      };
      expect(draft.position()).toBeNull();
      expect(draft.commit("Local draft")).toBe(false);
      expect(apply).not.toHaveBeenCalled();
      expect(reportError).toHaveBeenCalledOnce();
      expect(reportError).toHaveBeenCalledWith(expect.objectContaining({ message: "SPREADSHEET_CELL_MISSING" }));
    },
  );
});
