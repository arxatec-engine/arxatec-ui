import { describe, expect, it, vi } from "vitest";

import type { WorkbookOperation } from "../../engine/domain/operations";
import type { SpreadsheetEdit } from "../../types/editing";
import type {
  SpreadsheetCellDraft,
  SpreadsheetInputChange,
} from "../../types/interaction";
import { createSpreadsheetCellDraft } from "./draft";
import type { SpreadsheetIdentity, SpreadsheetProjection } from "./projection";

const identity: SpreadsheetIdentity = {
  id: "data",
  name: "Datos",
  state: "visible",
  rows: ["row-1", "row-2", "row-3"],
  columns: ["column-a", "column-b"],
  nextRow: 3,
  nextColumn: 2,
  rowCount: 3,
  columnCount: 2,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  merges: [],
};

function setup() {
  let current: SpreadsheetProjection = {
    identities: [identity],
    workbook: { basic: false, sheets: [] },
    objects: { charts: [], images: [], pivots: [] },
    protectedRanges: [],
  };
  const apply = vi.fn<(edit: SpreadsheetEdit, intent: WorkbookOperation) => boolean>(
    () => true,
  );
  const applyAsync = vi.fn<
    (edit: SpreadsheetEdit, intent: WorkbookOperation) => Promise<boolean>
  >(async () => true);
  const reportError = vi.fn<(error: unknown) => void>();
  const draft = createSpreadsheetCellDraft({
    projection: () => current,
    sheet: "Datos",
    row: 1,
    column: 0,
    apply,
    applyAsync,
    reportError,
  });
  if (!draft) throw new Error("Expected a draft for A2");
  const insertRemoteFirstRow = () => {
    current = {
      ...current,
      identities: [{
        ...identity,
        rows: ["remote-row", ...identity.rows],
        rowCount: identity.rowCount + 1,
      }],
    };
  };
  return { draft, apply, applyAsync, reportError, insertRemoteFirstRow };
}

function change(
  draft: SpreadsheetCellDraft,
  input: string,
  span?: SpreadsheetInputChange,
) {
  if (!draft.updateInput) throw new Error("Draft cannot track input changes");
  draft.updateInput(input, span);
}

function capture(draft: SpreadsheetCellDraft, input: string, start: number, end: number) {
  if (!draft.captureReference) throw new Error("Draft cannot capture a reference");
  change(draft, input);
  draft.captureReference(input, start, end);
}

function reference(start: number, rowId: string) {
  return {
    start,
    token: "A2",
    range: {
      sheetId: "data",
      startRow: 1,
      endRow: 1,
      startColumn: 0,
      endColumn: 0,
      anchor: {
        startRowId: rowId,
        endRowId: rowId,
        startColumnId: "column-a",
        endColumnId: "column-a",
      },
    },
  };
}

function expectedEdit(input: string) {
  return { kind: "cell", sheet: "Datos", row: 2, column: 0, input };
}

function expectedIntent(input: string, references: ReturnType<typeof reference>[]) {
  return {
    kind: "cell",
    address: { sheetId: "data", rowId: "row-2", columnId: "column-a" },
    input,
    references,
  };
}

function captureBeforeAndAfterInsertion(
  draft: SpreadsheetCellDraft,
  insertRemoteFirstRow: () => void,
) {
  change(draft, "=");
  capture(draft, "=A2", 1, 3);
  insertRemoteFirstRow();
  change(draft, "=A2+");
  capture(draft, "=A2+A2", 4, 6);
}

describe("spreadsheet draft reference capture", () => {
  it.each(["sync", "async"] as const)(
    "anchors identical tokens at each selection time and preserves the target (%s)",
    async (mode) => {
      const { draft, apply, applyAsync, reportError, insertRemoteFirstRow } = setup();
      expect(draft.position()).toEqual({ sheet: "Datos", row: 1, column: 0 });
      captureBeforeAndAfterInsertion(draft, insertRemoteFirstRow);
      expect(draft.position()).toEqual({ sheet: "Datos", row: 2, column: 0 });
      const input = "=A2+A2";
      const accepted = mode === "async"
        ? await draft.commitAsync!(input)
        : draft.commit(input);
      expect(accepted).toBe(true);
      const called = mode === "async" ? applyAsync : apply;
      const notCalled = mode === "async" ? apply : applyAsync;
      expect(called).toHaveBeenCalledExactlyOnceWith(
        expectedEdit(input),
        expectedIntent(input, [reference(1, "row-2"), reference(4, "row-1")]),
      );
      expect(notCalled).not.toHaveBeenCalled();
      expect(reportError).not.toHaveBeenCalled();
    },
  );

  it("moves captured spans after text is inserted before them", () => {
    const { draft, apply, insertRemoteFirstRow } = setup();
    captureBeforeAndAfterInsertion(draft, insertRemoteFirstRow);
    const input = "=1+A2+A2";
    change(draft, input);
    expect(draft.commit(input)).toBe(true);
    expect(apply).toHaveBeenCalledExactlyOnceWith(
      expectedEdit(input),
      expectedIntent(input, [reference(3, "row-2"), reference(6, "row-1")]),
    );
  });

  it("preserves untouched references when text changes on both sides", () => {
    const { draft, apply, insertRemoteFirstRow } = setup();
    captureBeforeAndAfterInsertion(draft, insertRemoteFirstRow);
    change(draft, "=1+A2+A2");
    const input = "=1+A2+A2+10";
    change(draft, input);
    expect(draft.commit(input)).toBe(true);
    expect(apply).toHaveBeenCalledExactlyOnceWith(
      expectedEdit(input),
      expectedIntent(input, [reference(3, "row-2"), reference(6, "row-1")]),
    );
  });

  it("drops a deleted reference and keeps the other identical token's original anchor", () => {
    const { draft, apply, insertRemoteFirstRow } = setup();
    capture(draft, "=A2", 1, 3);
    insertRemoteFirstRow();
    change(draft, "=A2+2*");
    capture(draft, "=A2+2*A2", 6, 8);
    const input = "=2*A2";
    change(draft, input);
    expect(draft.commit(input)).toBe(true);
    expect(apply).toHaveBeenCalledExactlyOnceWith(
      expectedEdit(input),
      expectedIntent(input, [reference(3, "row-1")]),
    );
  });

  it.each([
    { deleted: "first", span: { start: 1, end: 4 }, remaining: "row-1" },
    { deleted: "second", span: { start: 3, end: 6 }, remaining: "row-2" },
  ])(
    "keeps the correct anchor when the $deleted identical reference is deleted",
    ({ span, remaining }) => {
      const { draft, apply, applyAsync, reportError, insertRemoteFirstRow } = setup();
      captureBeforeAndAfterInsertion(draft, insertRemoteFirstRow);
      const input = "=A2";
      change(draft, input, span);
      expect(draft.commit(input)).toBe(true);
      expect(apply).toHaveBeenCalledExactlyOnceWith(
        expectedEdit(input),
        expectedIntent(input, [reference(1, remaining)]),
      );
      expect(applyAsync).not.toHaveBeenCalled();
      expect(reportError).not.toHaveBeenCalled();
    },
  );

  it("rejects an ambiguous deletion without applying either possible anchor", async () => {
    const { draft, apply, applyAsync, reportError, insertRemoteFirstRow } = setup();
    captureBeforeAndAfterInsertion(draft, insertRemoteFirstRow);
    const input = "=A2";
    change(draft, input);
    expect(draft.commit(input)).toBe(false);
    await expect(draft.commitAsync!(input)).resolves.toBe(false);
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalledTimes(2);
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "SPREADSHEET_FORMULA_REFERENCE_INVALID" }),
    );
  });

  it("drops a captured anchor when its reference is replaced by typed text", () => {
    const { draft, apply, insertRemoteFirstRow } = setup();
    captureBeforeAndAfterInsertion(draft, insertRemoteFirstRow);
    const input = "=A2+B2";
    change(draft, input);
    expect(draft.commit(input)).toBe(true);
    expect(apply).toHaveBeenCalledExactlyOnceWith(
      expectedEdit(input),
      expectedIntent(input, [
        reference(1, "row-2"),
        {
          start: 4,
          token: "B2",
          range: {
            sheetId: "data",
            startRow: 1,
            endRow: 1,
            startColumn: 1,
            endColumn: 1,
            anchor: {
              startRowId: "row-2",
              endRowId: "row-2",
              startColumnId: "column-b",
              endColumnId: "column-b",
            },
          },
        },
      ]),
    );
  });
});
