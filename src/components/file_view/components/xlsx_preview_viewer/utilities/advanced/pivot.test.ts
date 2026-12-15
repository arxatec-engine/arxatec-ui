import { describe, expect, it, vi } from "vitest";

import { SPREADSHEET_ADVANCED_LABELS } from "../../constants/advanced";
import type { SpreadsheetAdvancedController } from "../../contexts/advanced";
import type { CellRange, WorkbookPivot } from "../../engine/domain/types.js";
import { spreadsheetAddress } from "../editor/address";
import type { SpreadsheetIdentity } from "../editor/projection";
import { buildPivotOperations } from "./pivot";
import { remapPivotFields, type PivotFieldSelection } from "./pivot_fields";

const identity = (id: string, name: string): SpreadsheetIdentity => ({
  id, name, state: "visible",
  rows: [`${id}-r1`, `${id}-r2`, `${id}-r3`, `${id}-r4`],
  columns: [`${id}-a`, `${id}-b`, `${id}-c`],
  nextRow: 4, nextColumn: 3, rowCount: 4, columnCount: 3,
  defaultRowHeight: 20, defaultColumnWidth: 80, merges: [],
});

describe("pivot operation intent", () => {
  it("keeps baseline source, field and destination identities after remote axis changes", () => {
    const data = identity("data", "Datos");
    const summary = identity("summary", "Informe");
    const baseline: SpreadsheetAdvancedController = {
      identities: [data, summary], workbook: { basic: false, sheets: [] },
      objects: { charts: [], images: [], pivots: [] }, protectedRanges: [],
      readOnly: false, labels: SPREADSHEET_ADVANCED_LABELS, media: {}, peers: [],
      apply: vi.fn(async () => true), address: spreadsheetAddress, reportError: vi.fn(),
    };
    const editor: SpreadsheetAdvancedController = {
      ...baseline,
      identities: [
        { ...data, name: "Ventas", rows: ["remote-row", ...data.rows], columns: ["remote-column", ...data.columns] },
        { ...summary, rows: ["remote-summary-row", ...summary.rows], columns: ["remote-summary-column", ...summary.columns] },
      ],
    };
    const existing: WorkbookPivot = {
      id: "pivot-existing", name: "Existing",
      source: { sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 2 },
      target: { sheetId: summary.id, rowId: summary.rows[2], columnId: summary.columns[1] },
      rows: [0], columns: [], values: [{ field: 1, name: "Total", aggregation: "sum" }],
      filters: [{ field: 2, values: [1, "1", false, null] }],
    };
    const result = buildPivotOperations({
      editor, baseline, identity: data, range: existing.source,
      headers: ["Region", "Amount", "Status"], name: "Existing", pivot: existing,
      rows: existing.rows, columns: existing.columns, values: existing.values, filters: existing.filters,
      newSheet: false, target: "'Informe'!B3",
    });
    expect(result.targetSheetId).toBe("summary");
    expect(result.operations).toEqual([{ kind: "pivot_set", pivot: {
      ...existing,
      source: { ...existing.source, anchor: {
        startRowId: "data-r1", endRowId: "data-r4", startColumnId: "data-a", endColumnId: "data-c",
      } },
      fieldIds: ["data-a", "data-b", "data-c"],
      target: { sheetId: "summary", rowId: "summary-r3", columnId: "summary-b" },
    } }]);
  });
});

describe("pivot field remapping", () => {
  const source: CellRange = { sheetId: "data", startRow: 0, endRow: 6, startColumn: 0, endColumn: 2 };
  const fields: PivotFieldSelection = {
    rows: [0], columns: [1], values: [{ field: 1, name: "Total", aggregation: "sum" }],
    filters: [{ field: 2, values: [1, "1", false, null, ""] }],
  };

  it("preserves every role and typed filter when only the row bounds change", () => {
    expect(remapPivotFields(source, { ...source, startRow: 1, endRow: 4 }, fields)).toEqual(fields);
  });

  it("remaps surviving columns on shrink and expansion without restoring removed fields", () => {
    const narrowed: CellRange = { ...source, startColumn: 1 };
    const afterNarrowing = remapPivotFields(source, narrowed, fields);
    expect(afterNarrowing).toEqual({
      rows: [], columns: [0], values: [{ field: 0, name: "Total", aggregation: "sum" }],
      filters: [{ field: 1, values: [1, "1", false, null, ""] }],
    });
    expect(remapPivotFields(narrowed, source, afterNarrowing)).toEqual({
      rows: [], columns: [1], values: [{ field: 1, name: "Total", aggregation: "sum" }],
      filters: [{ field: 2, values: [1, "1", false, null, ""] }],
    });
  });

  it.each([undefined, { ...source, sheetId: "other" }])(
    "clears all roles when the previous range is missing or belongs to another sheet",
    (previous) => {
      expect(remapPivotFields(previous, source, fields)).toEqual({ rows: [], columns: [], values: [], filters: [] });
    },
  );
});
