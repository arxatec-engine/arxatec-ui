import JSZip from "jszip";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  openSpreadsheet,
  parseWorkbookTransaction,
  restoreSpreadsheet,
} from "../engine/index.js";
import type { WorkbookOperation } from "../engine/domain/operations.js";
import type { WorkbookPivot } from "../engine/domain/types.js";
import type { WorkbookSheetView } from "../engine/domain/view.js";
import type {
  SpreadsheetBatch,
  SpreadsheetSynchronization,
} from "../types/collaboration";
import type { SpreadsheetEdit } from "../types/editing";
import type { SpreadsheetEngineResult } from "../types/engine";
import { legacyEditorOperation } from "../utilities/editor/operation";
import {
  openWithExcel,
  pngFixture,
  readPart,
  relatedParts,
  workbookFixture,
  worksheetPart,
  xmlElements,
} from "../engine/test/fixtures.js";
import { SpreadsheetWorkerSession } from "./session";

beforeAll(async () => {
  await import("../engine/formulas/runtime.js");
});

const initialState = (): SpreadsheetSynchronization => ({
  generation: "generation-one",
  sequence: 0,
  snapshotSequence: 0,
  updates: [],
});

const viewResult = (result: SpreadsheetEngineResult) => {
  if (result.kind !== "view") throw new Error("Expected a workbook view");
  return result;
};

const exportBytes = (
  result: SpreadsheetEngineResult,
): Uint8Array<ArrayBuffer> => {
  if (result.kind !== "export")
    throw new Error("Expected an exported workbook");
  return result.bytes;
};

const fullSheet = (
  result: ReturnType<typeof viewResult>,
  name: string,
): WorkbookSheetView => {
  const sheet = result.view.full?.sheets.find((item) => item.name === name);
  if (!sheet) throw new Error(`Missing full view of sheet: ${name}`);
  return sheet;
};

const address = (sheet: WorkbookSheetView, row: number, column: number) => ({
  sheetId: sheet.id,
  rowId: sheet.rows[row],
  columnId: sheet.columns[column],
});

const anchoredRange = (
  sheet: WorkbookSheetView,
  startRow: number,
  endRow: number,
  startColumn: number,
  endColumn: number,
) => ({
  sheetId: sheet.id,
  startRow,
  endRow,
  startColumn,
  endColumn,
  anchor: {
    startRowId: sheet.rows[startRow],
    endRowId: sheet.rows[endRow],
    startColumnId: sheet.columns[startColumn],
    endColumnId: sheet.columns[endColumn],
  },
});

describe("spreadsheet worker session", () => {
  it("converts legacy edits into strict operations without legacy fields", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes: await workbookFixture(),
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const range = { startRow: 0, endRow: 0, startColumn: 0, endColumn: 1 };
    const empty = { startRow: 8, endRow: 8, startColumn: 0, endColumn: 1 };
    const cases: Array<{
      edit: SpreadsheetEdit;
      operation: WorkbookOperation;
    }> = [
      {
        edit: {
          kind: "cell",
          sheet: "Datos",
          row: 4,
          column: 0,
          input: "legacy",
        },
        operation: {
          kind: "cell",
          address: address(data, 4, 0),
          input: "legacy",
        },
      },
      {
        edit: {
          kind: "paste",
          sheet: "Datos",
          row: 4,
          column: 1,
          values: [["0", "text"]],
        },
        operation: {
          kind: "paste",
          address: address(data, 4, 1),
          values: [["0", "text"]],
          rowIds: [data.rows[4]],
          columnIds: [data.columns[1], data.columns[2]],
          references: [[null, null]],
        },
      },
      {
        edit: {
          kind: "dimension",
          sheet: "Datos",
          axis: "row",
          index: 7,
          size: 48,
        },
        operation: {
          kind: "dimension",
          sheetId: data.id,
          axis: "row",
          id: data.rows[7],
          size: 48,
        },
      },
      {
        edit: { kind: "format", sheet: "Datos", range, format: { bold: true } },
        operation: {
          kind: "format",
          range: anchoredRange(data, 0, 0, 0, 1),
          format: { bold: true },
        },
      },
      {
        edit: { kind: "clear", sheet: "Datos", range: empty },
        operation: { kind: "clear", range: anchoredRange(data, 8, 8, 0, 1) },
      },
      {
        edit: { kind: "merge", sheet: "Datos", range: empty, merge: true },
        operation: {
          kind: "merge",
          range: anchoredRange(data, 8, 8, 0, 1),
          merge: true,
        },
      },
    ];
    const pending: string[] = [];
    for (const [index, item] of cases.entries()) {
      const id = `legacy-${index}`;
      const result = viewResult(
        await session.execute({
          kind: "edit",
          id,
          edit: item.edit,
          shared: true,
        }),
      );
      pending.push(id);
      expect(result.batch).toEqual({
        after: 0,
        transaction: { id, operations: [item.operation] },
        media: [],
      });
      expect(parseWorkbookTransaction(result.batch!.transaction)).toEqual(
        result.batch!.transaction,
      );
      expect(result.pending).toEqual(pending);
    }
  });

  it("marks shared edits with the latest confirmed sequence while other edits are pending", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes: await workbookFixture(),
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const remote: SpreadsheetBatch = {
      transaction: {
        id: "remote-before-local",
        operations: [
          { kind: "cell", address: address(data, 4, 0), input: "Remote" },
        ],
      },
      media: [],
    };
    await session.execute({
      kind: "synchronize",
      state: {
        ...initialState(),
        sequence: 1,
        updates: [{ sequence: 1, batch: remote }],
      },
    });

    const first = viewResult(
      await session.execute({
        kind: "edit",
        id: "first-local",
        shared: true,
        edit: {
          kind: "cell",
          sheet: "Datos",
          row: 4,
          column: 1,
          input: "First",
        },
      }),
    );
    expect(first.batch).toEqual({
      after: 1,
      transaction: {
        id: "first-local",
        operations: [
          { kind: "cell", address: address(data, 4, 1), input: "First" },
        ],
      },
      media: [],
    });
    const second: SpreadsheetBatch = {
      transaction: {
        id: "second-local",
        operations: [
          { kind: "cell", address: address(data, 4, 2), input: "Second" },
        ],
      },
      media: [],
    };
    const applied = viewResult(
      await session.execute({ kind: "apply", batch: second, shared: true }),
    );
    expect(applied.batch).toEqual({
      after: 1,
      transaction: {
        id: "second-local",
        operations: [
          { kind: "cell", address: address(data, 4, 2), input: "Second" },
        ],
      },
      media: [],
    });
    expect(applied.pending).toEqual(["first-local", "second-local"]);

    const confirmed = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 2,
          updates: [{ sequence: 2, batch: first.batch! }],
        },
      }),
    );
    expect(confirmed.pending).toEqual(["second-local"]);
    const third = viewResult(
      await session.execute({
        kind: "edit",
        id: "third-local",
        shared: true,
        edit: {
          kind: "cell",
          sheet: "Datos",
          row: 4,
          column: 3,
          input: "Third",
        },
      }),
    );
    expect(third.batch).toEqual({
      after: 2,
      transaction: {
        id: "third-local",
        operations: [
          { kind: "cell", address: address(data, 4, 3), input: "Third" },
        ],
      },
      media: [],
    });
    expect(third.pending).toEqual(["second-local", "third-local"]);
  });

  it("accepts its canonical ACK once and recalculates with the confirmed context", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes: await workbookFixture(),
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const summary = fullSheet(opened, "Resumen");
    const local: SpreadsheetBatch = {
      transaction: {
        id: "local-ack",
        operations: [
          {
            kind: "axis_insert",
            sheetId: data.id,
            axis: "row",
            beforeId: data.rows[1],
            ids: ["ack-row"],
          },
          { kind: "cell", address: address(summary, 4, 0), input: "=NOW()" },
        ],
      },
      media: [],
    };
    const pending = viewResult(
      await session.execute({ kind: "apply", batch: local, shared: true }),
    );
    expect(pending.pending).toEqual(["local-ack"]);
    const context = {
      timestamp: Date.UTC(2026, 10, 12, 12),
      seed: 12345,
      timeZone: "UTC",
    };
    const canonical: SpreadsheetBatch = {
      ...local,
      transaction: { ...local.transaction, calculationContext: context },
    };
    const ack = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 1,
          updates: [{ sequence: 1, batch: canonical }],
        },
      }),
    );
    expect(ack.pending).toEqual([]);
    const captured = viewResult(await session.execute({ kind: "capture" }));
    expect(
      fullSheet(captured, "Datos").rows.filter((id) => id === "ack-row"),
    ).toHaveLength(1);
    const volatile = fullSheet(captured, "Resumen").cells["4:0"];
    expect(volatile.formula).toBe("NOW()");
    expect(typeof volatile.value).toBe("number");
    if (typeof volatile.value !== "number")
      throw new Error("Expected a numeric NOW result");
    expect(volatile.value).toBeCloseTo(
      context.timestamp / 86_400_000 + 25_569,
      8,
    );
  });

  it("acknowledges a format-only batch promptly when a nonvolatile workbook receives a new context", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes: await workbookFixture(),
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const initialSummary = fullSheet(opened, "Resumen");
    expect(initialSummary.cells["0:0"]).toMatchObject({
      formula: "Datos!B2*Datos!C2",
      value: 8,
    });
    const local: SpreadsheetBatch = {
      transaction: {
        id: "format-ack",
        operations: [
          {
            kind: "format",
            range: anchoredRange(data, 0, 0, 0, 0),
            format: { bold: true },
          },
        ],
      },
      media: [],
    };
    const pending = viewResult(
      await session.execute({ kind: "apply", batch: local, shared: true }),
    );
    expect(pending.pending).toEqual(["format-ack"]);
    const subsequent = viewResult(
      await session.execute({
        kind: "edit",
        id: "recalculate-before-ack",
        shared: true,
        edit: { kind: "cell", sheet: "Datos", row: 1, column: 1, input: "7" },
      }),
    );
    expect(subsequent.pending).toEqual([
      "format-ack",
      "recalculate-before-ack",
    ]);
    expect(
      fullSheet(
        viewResult(await session.execute({ kind: "capture" })),
        "Resumen",
      ).cells["0:0"].value,
    ).toBe(28);
    const canonical: SpreadsheetBatch = {
      ...local,
      transaction: {
        ...local.transaction,
        calculationContext: {
          timestamp: Date.UTC(2026, 10, 12),
          seed: 123,
          timeZone: "UTC",
        },
      },
    };
    const { FFormula } = await import("@univerjs/engine-formula/facade");
    // No new formula result is available for a context-only confirmation.
    const noResult = vi
      .spyOn(FFormula.prototype, "onCalculationResultApplied")
      .mockImplementation(() => new Promise<void>(() => {}));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(new Error("Format ACK did not complete within 2 seconds")),
          2000,
        );
      });
      const ack = viewResult(
        await Promise.race([
          session.execute({
            kind: "synchronize",
            state: {
              ...initialState(),
              sequence: 1,
              updates: [{ sequence: 1, batch: canonical }],
            },
          }),
          deadline,
        ]),
      );
      expect(ack.pending).toEqual(["recalculate-before-ack"]);
      expect(ack.calculationError).toBeUndefined();
      const captured = viewResult(await session.execute({ kind: "capture" }));
      expect(fullSheet(captured, "Datos").cells["0:0"].format.bold).toBe(true);
      expect(fullSheet(captured, "Resumen").cells["0:0"]).toMatchObject({
        formula: "Datos!B2*Datos!C2",
        value: 28,
      });
    } finally {
      if (timer) clearTimeout(timer);
      noResult.mockRestore();
    }
  });

  it("rebases a pending local edit over a remote update and converges after its ACK", async () => {
    const bytes = await workbookFixture();
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes,
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const local: SpreadsheetBatch = {
      transaction: {
        id: "pending-local",
        operations: [
          { kind: "cell", address: address(data, 1, 1), input: "5" },
        ],
      },
      media: [],
    };
    const remote: SpreadsheetBatch = {
      transaction: {
        id: "remote-first",
        operations: [
          { kind: "cell", address: address(data, 1, 1), input: "7" },
          { kind: "cell", address: address(data, 1, 2), input: "10" },
        ],
      },
      media: [],
    };
    await session.execute({ kind: "apply", batch: local, shared: true });
    const rebased = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 1,
          updates: [{ sequence: 1, batch: remote }],
        },
      }),
    );
    expect(rebased.pending).toEqual(["pending-local"]);
    const afterRemote = viewResult(await session.execute({ kind: "capture" }));
    expect(fullSheet(afterRemote, "Datos").cells["1:1"].value).toBe(5);
    expect(fullSheet(afterRemote, "Datos").cells["1:2"].value).toBe(10);
    expect(fullSheet(afterRemote, "Resumen").cells["0:0"].value).toBe(50);

    const canonical: SpreadsheetBatch = {
      ...local,
      transaction: {
        ...local.transaction,
        calculationContext: {
          timestamp: Date.UTC(2026, 10, 12),
          seed: 2,
          timeZone: "UTC",
        },
      },
    };
    const confirmed = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 2,
          updates: [{ sequence: 2, batch: canonical }],
        },
      }),
    );
    expect(confirmed.pending).toEqual([]);
    const other = new SpreadsheetWorkerSession();
    const observer = viewResult(
      await other.execute({
        kind: "open",
        bytes,
        collaboration: {
          ...initialState(),
          sequence: 2,
          updates: [
            { sequence: 1, batch: remote },
            { sequence: 2, batch: canonical },
          ],
        },
      }),
    );
    const current = viewResult(await session.execute({ kind: "capture" }));
    for (const result of [current, observer]) {
      expect(fullSheet(result, "Datos").cells["1:1"].value).toBe(5);
      expect(fullSheet(result, "Datos").cells["1:2"].value).toBe(10);
      expect(fullSheet(result, "Resumen").cells["0:0"].value).toBe(50);
    }
  });

  it("rebases an anchored range after a remote insertion and converges with a second session", async () => {
    const bytes = await workbookFixture();
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes,
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    if (!opened.view.full)
      throw new Error("Expected the initial workbook view");
    const operation = legacyEditorOperation(
      {
        kind: "clear",
        sheet: "Datos",
        range: { startRow: 1, endRow: 2, startColumn: 0, endColumn: 0 },
      },
      opened.view.full.sheets,
    );
    expect(operation).toEqual({
      kind: "clear",
      range: anchoredRange(data, 1, 2, 0, 0),
    });
    const local: SpreadsheetBatch = {
      transaction: { id: "anchored-local", operations: [operation] },
      media: [],
    };
    const remote: SpreadsheetBatch = {
      transaction: {
        id: "remote-insert-row",
        operations: [
          {
            kind: "axis_insert",
            sheetId: data.id,
            axis: "row",
            beforeId: data.rows[1],
            ids: ["remote-row"],
          },
          {
            kind: "cell",
            address: {
              sheetId: data.id,
              rowId: "remote-row",
              columnId: data.columns[0],
            },
            input: "Remote row",
          },
        ],
      },
      media: [],
    };
    await session.execute({ kind: "apply", batch: local, shared: true });
    const rebased = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 1,
          updates: [{ sequence: 1, batch: remote }],
        },
      }),
    );
    expect(rebased.pending).toEqual(["anchored-local"]);
    const captured = viewResult(await session.execute({ kind: "capture" }));
    const check = (result: ReturnType<typeof viewResult>) => {
      const sheet = fullSheet(result, "Datos");
      expect(sheet.rows.slice(1, 4)).toEqual([
        "remote-row",
        data.rows[1],
        data.rows[2],
      ]);
      expect(sheet.cells["1:0"].value).toBe("Remote row");
      expect(sheet.cells["2:0"]?.value ?? null).toBeNull();
      expect(sheet.cells["3:0"]?.value ?? null).toBeNull();
      expect(sheet.cells["4:0"].value).toBe("Paper");
    };
    check(captured);
    const ack = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 2,
          updates: [{ sequence: 2, batch: local }],
        },
      }),
    );
    expect(ack.pending).toEqual([]);
    const other = new SpreadsheetWorkerSession();
    const observer = viewResult(
      await other.execute({
        kind: "open",
        bytes,
        collaboration: {
          ...initialState(),
          sequence: 2,
          updates: [
            { sequence: 1, batch: remote },
            { sequence: 2, batch: local },
          ],
        },
      }),
    );
    check(viewResult(await session.execute({ kind: "capture" })));
    check(observer);
  });

  it("rebases a prepared legacy formula after a remote row insertion", async () => {
    const bytes = await workbookFixture();
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes,
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const local = viewResult(
      await session.execute({
        kind: "edit",
        id: "legacy-formula",
        shared: true,
        edit: { kind: "cell", sheet: "Datos", row: 0, column: 3, input: "=B2" },
      }),
    );
    expect(local.pending).toEqual(["legacy-formula"]);
    expect(local.batch).toEqual({
      after: 0,
      transaction: {
        id: "legacy-formula",
        operations: [
          {
            kind: "cell",
            address: address(data, 0, 3),
            input: "=B2",
            references: [
              { start: 1, token: "B2", range: anchoredRange(data, 1, 1, 1, 1) },
            ],
          },
        ],
      },
      media: [],
    });
    const batch = local.batch!;
    const remote: SpreadsheetBatch = {
      transaction: {
        id: "formula-remote-row",
        operations: [
          {
            kind: "axis_insert",
            sheetId: data.id,
            axis: "row",
            beforeId: data.rows[1],
            ids: ["formula-remote-row"],
          },
          {
            kind: "cell",
            address: {
              sheetId: data.id,
              rowId: "formula-remote-row",
              columnId: data.columns[1],
            },
            input: "100",
          },
        ],
      },
      media: [],
    };
    const rebased = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 1,
          updates: [{ sequence: 1, batch: remote }],
        },
      }),
    );
    expect(rebased.pending).toEqual(["legacy-formula"]);
    const check = (result: ReturnType<typeof viewResult>) => {
      const sheet = fullSheet(result, "Datos");
      expect(sheet.cells["0:3"]).toMatchObject({ formula: "B3", value: 2 });
      expect(sheet.cells["1:1"].value).toBe(100);
      expect(sheet.cells["2:1"].value).toBe(2);
    };
    check(viewResult(await session.execute({ kind: "capture" })));
    const confirmed = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 2,
          updates: [{ sequence: 2, batch }],
        },
      }),
    );
    expect(confirmed.pending).toEqual([]);
    const other = new SpreadsheetWorkerSession();
    const observer = viewResult(
      await other.execute({
        kind: "open",
        bytes,
        collaboration: {
          ...initialState(),
          sequence: 2,
          updates: [
            { sequence: 1, batch: remote },
            { sequence: 2, batch },
          ],
        },
      }),
    );
    check(viewResult(await session.execute({ kind: "capture" })));
    check(observer);
  });

  it("drops confirmed pending IDs when a compact snapshot already contains their row insertion", async () => {
    const bytes = await workbookFixture();
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes,
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const batch: SpreadsheetBatch = {
      transaction: {
        id: "snapshot-row-transaction",
        operations: [
          {
            kind: "axis_insert",
            sheetId: data.id,
            axis: "row",
            beforeId: data.rows[1],
            ids: ["snapshot-row"],
          },
        ],
      },
      media: [],
    };
    await session.execute({ kind: "apply", batch, shared: true });

    const server = await openSpreadsheet(bytes);
    server.apply(batch.transaction);
    const materialized = await server.export();
    const compact = await openSpreadsheet(materialized);
    const snapshot = compact.snapshot();
    server.destroy();
    compact.destroy();
    const result = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 1,
          snapshotSequence: 1,
          snapshot,
          confirmed: [batch.transaction.id],
          updates: [],
        },
      }),
    );
    expect(result.pending).toEqual([]);
    const captured = viewResult(await session.execute({ kind: "capture" }));
    const sheet = fullSheet(captured, "Datos");
    expect(sheet.rows.filter((id) => id === "snapshot-row")).toHaveLength(1);
    expect(sheet.cells["2:0"].value).toBe("Pencil");
  });

  it("rejects repeated rebases over a deleted target and keeps the draft recoverable", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes: await workbookFixture(),
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const local: SpreadsheetBatch = {
      transaction: {
        id: "pending-on-deleted-row",
        operations: [
          { kind: "cell", address: address(data, 1, 0), input: "Local draft" },
        ],
      },
      media: [],
    };
    const remote: SpreadsheetBatch = {
      transaction: {
        id: "delete-pending-row",
        operations: [
          {
            kind: "axis_remove",
            sheetId: data.id,
            axis: "row",
            ids: [data.rows[1]],
          },
        ],
      },
      media: [],
    };
    const state: SpreadsheetSynchronization = {
      ...initialState(),
      sequence: 1,
      updates: [{ sequence: 1, batch: remote }],
    };
    await session.execute({ kind: "apply", batch: local, shared: true });

    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(
        session.execute({ kind: "synchronize", state }),
      ).rejects.toThrow("SPREADSHEET_CELL_MISSING");
      const captured = viewResult(await session.execute({ kind: "capture" }));
      expect(captured.pending).toEqual(["pending-on-deleted-row"]);
      expect(fullSheet(captured, "Datos").rows[1]).toBe(data.rows[1]);
      expect(fullSheet(captured, "Datos").cells["1:0"].value).toBe(
        "Local draft",
      );
      const recovery = await openWithExcel(
        exportBytes(await session.execute({ kind: "exportRecovery" })),
      );
      expect(recovery.getWorksheet("Datos")?.getCell("A2").value).toBe(
        "Local draft",
      );
    }

    await session.execute({ kind: "discard" });
    await session.execute({ kind: "synchronize", state });
    const afterDiscard = viewResult(await session.execute({ kind: "capture" }));
    expect(afterDiscard.pending).toEqual([]);
    expect(fullSheet(afterDiscard, "Datos").rows).not.toContain(data.rows[1]);
    expect(fullSheet(afterDiscard, "Datos").cells["1:0"].value).toBe("Pen");
  });

  it("rolls back earlier updates when a later entry in the same frame fails", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes: await workbookFixture(),
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const first: SpreadsheetBatch = {
      transaction: {
        id: "frame-first",
        operations: [
          { kind: "cell", address: address(data, 0, 0), input: "Remote first" },
        ],
      },
      media: [],
    };
    const invalid: SpreadsheetBatch = {
      transaction: {
        id: "frame-invalid",
        operations: [
          {
            kind: "cell",
            address: { ...address(data, 1, 0), rowId: "missing-row" },
            input: "Invalid",
          },
        ],
      },
      media: [],
    };
    const failed: SpreadsheetSynchronization = {
      ...initialState(),
      sequence: 2,
      updates: [
        { sequence: 1, batch: first },
        { sequence: 2, batch: invalid },
      ],
    };

    await expect(
      session.execute({ kind: "synchronize", state: failed }),
    ).rejects.toThrow("SPREADSHEET_CELL_MISSING");
    const unchanged = viewResult(await session.execute({ kind: "capture" }));
    expect(unchanged.pending).toEqual([]);
    expect(fullSheet(unchanged, "Datos").cells["0:0"].value).toBe("Item");
    await expect(
      session.execute({ kind: "synchronize", state: failed }),
    ).rejects.toThrow("SPREADSHEET_CELL_MISSING");

    const second: SpreadsheetBatch = {
      transaction: {
        id: "frame-corrected",
        operations: [
          {
            kind: "cell",
            address: address(data, 2, 0),
            input: "Remote second",
          },
        ],
      },
      media: [],
    };
    await session.execute({
      kind: "synchronize",
      state: {
        ...initialState(),
        sequence: 1,
        updates: [{ sequence: 1, batch: first }],
      },
    });
    await session.execute({
      kind: "synchronize",
      state: {
        ...initialState(),
        sequence: 2,
        updates: [{ sequence: 2, batch: second }],
      },
    });
    const recovered = fullSheet(
      viewResult(await session.execute({ kind: "capture" })),
      "Datos",
    );
    expect(recovered.cells["0:0"].value).toBe("Remote first");
    expect(recovered.cells["2:0"].value).toBe("Remote second");
  });

  it("does not acknowledge a pending edit when a later frame entry fails", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes: await workbookFixture(),
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const local: SpreadsheetBatch = {
      transaction: {
        id: "frame-local-ack",
        operations: [
          { kind: "cell", address: address(data, 1, 0), input: "Local value" },
        ],
      },
      media: [],
    };
    const invalid: SpreadsheetBatch = {
      transaction: {
        id: "frame-after-ack-invalid",
        operations: [
          {
            kind: "cell",
            address: { ...address(data, 2, 0), rowId: "missing-row" },
            input: "Invalid",
          },
        ],
      },
      media: [],
    };
    await session.execute({ kind: "apply", batch: local, shared: true });
    await expect(
      session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 2,
          updates: [
            { sequence: 1, batch: local },
            { sequence: 2, batch: invalid },
          ],
        },
      }),
    ).rejects.toThrow("SPREADSHEET_CELL_MISSING");
    const captured = viewResult(await session.execute({ kind: "capture" }));
    expect(captured.pending).toEqual(["frame-local-ack"]);
    expect(fullSheet(captured, "Datos").cells["1:0"].value).toBe("Local value");

    const ack = viewResult(
      await session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          sequence: 1,
          updates: [{ sequence: 1, batch: local }],
        },
      }),
    );
    expect(ack.pending).toEqual([]);
    expect(
      fullSheet(viewResult(await session.execute({ kind: "capture" })), "Datos")
        .cells["1:0"].value,
    ).toBe("Local value");
  });

  it("rejects a new generation while retaining an exportable local draft", async () => {
    const session = new SpreadsheetWorkerSession();
    await session.execute({
      kind: "open",
      bytes: await workbookFixture(),
      collaboration: initialState(),
    });
    await session.execute({
      kind: "edit",
      id: "unsent-draft",
      shared: true,
      edit: {
        kind: "cell",
        sheet: "Datos",
        row: 4,
        column: 0,
        input: "Local draft",
      },
    });
    await expect(
      session.execute({
        kind: "synchronize",
        state: {
          ...initialState(),
          generation: "generation-two",
        },
      }),
    ).rejects.toThrow("SPREADSHEET_GENERATION_CONFLICT");
    const captured = viewResult(await session.execute({ kind: "capture" }));
    expect(captured.pending).toEqual(["unsent-draft"]);
    expect(fullSheet(captured, "Datos").cells["4:0"].value).toBe("Local draft");
    const saved = await openWithExcel(
      exportBytes(await session.execute({ kind: "export" })),
    );
    expect(saved.getWorksheet("Datos")?.getCell("A5").value).toBe(
      "Local draft",
    );
  });

  it("recovers from a pivot growth conflict without losing pending edits or protected data", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({
        kind: "open",
        bytes: await workbookFixture(),
        collaboration: initialState(),
      }),
    );
    const data = fullSheet(opened, "Datos");
    const summary = fullSheet(opened, "Resumen");
    await session.execute({
      kind: "edit",
      id: "two-pivot-groups",
      shared: false,
      edit: {
        kind: "cell",
        sheet: "Datos",
        row: 3,
        column: 0,
        input: "Pencil",
      },
    });
    await session.execute({
      kind: "edit",
      id: "protected-neighbor",
      shared: false,
      edit: {
        kind: "cell",
        sheet: "Resumen",
        row: 5,
        column: 4,
        input: "Keep me",
      },
    });
    const pivot: WorkbookPivot = {
      id: "recovery-pivot",
      name: "RecoveryPivot",
      source: {
        sheetId: data.id,
        startRow: 0,
        endRow: 3,
        startColumn: 0,
        endColumn: 2,
      },
      target: address(summary, 1, 4),
      rows: [0],
      columns: [],
      values: [{ field: 1, aggregation: "sum", name: "Total Qty" }],
      filters: [],
    };
    const created = viewResult(
      await session.execute({
        kind: "apply",
        shared: false,
        batch: {
          transaction: {
            id: "create-recovery-pivot",
            operations: [{ kind: "pivot_set", pivot }],
          },
          media: [],
        },
      }),
    );
    expect(created.calculationError).toBeUndefined();
    const before = viewResult(await session.execute({ kind: "capture" }));
    const priorSheet = fullSheet(before, "Resumen");
    const priorOutput = Array.from({ length: 4 }, (_, row) =>
      Array.from(
        { length: 2 },
        (_, column) =>
          priorSheet.cells[`${row + 1}:${column + 4}`]?.value ?? null,
      ),
    );
    expect(priorOutput[3][0]).toBe("Grand Total");
    expect(priorSheet.cells["5:4"].value).toBe("Keep me");

    const failed = viewResult(
      await session.execute({
        kind: "edit",
        id: "third-pivot-group",
        shared: true,
        edit: {
          kind: "cell",
          sheet: "Datos",
          row: 3,
          column: 0,
          input: "Paper",
        },
      }),
    );
    expect(failed.calculationError).toBe("SPREADSHEET_PIVOT_OUTPUT_HAS_VALUES");
    expect(failed.view.calculationPending).toBe(true);
    expect(failed.pending).toEqual(["third-pivot-group"]);
    expect(failed.batch).toEqual({
      after: 0,
      transaction: {
        id: "third-pivot-group",
        operations: [
          { kind: "cell", address: address(data, 3, 0), input: "Paper" },
        ],
      },
      media: [],
    });
    const afterFailure = viewResult(await session.execute({ kind: "capture" }));
    const failedSummary = fullSheet(afterFailure, "Resumen");
    expect(fullSheet(afterFailure, "Datos").cells["3:0"].value).toBe("Paper");
    expect(failedSummary.cells["5:4"].value).toBe("Keep me");
    expect(
      Array.from({ length: 4 }, (_, row) =>
        Array.from(
          { length: 2 },
          (_, column) =>
            failedSummary.cells[`${row + 1}:${column + 4}`]?.value ?? null,
        ),
      ),
    ).toEqual(priorOutput);
    await expect(session.execute({ kind: "export" })).rejects.toThrow(
      "SPREADSHEET_PIVOT_OUTPUT_HAS_VALUES",
    );

    const recoveryBytes = exportBytes(
      await session.execute({ kind: "exportRecovery" }),
    );
    const recoveredBook = await openWithExcel(recoveryBytes);
    expect(recoveredBook.getWorksheet("Datos")?.getCell("A4").value).toBe(
      "Paper",
    );
    expect(recoveredBook.getWorksheet("Resumen")?.getCell("E6").value).toBe(
      "Keep me",
    );
    expect(recoveredBook.getWorksheet("Resumen")?.getCell("E5").value).toBe(
      "Grand Total",
    );
    const recoveredEngine = await openSpreadsheet(recoveryBytes);
    expect(recoveredEngine.objects.pivots).toContainEqual(pivot);
    expect(recoveredEngine.getCell(address(summary, 5, 4)).value).toBe(
      "Keep me",
    );
    const reopenedRecoveryBytes = await recoveredEngine.export({
      calculate: false,
    });
    const restored = await restoreSpreadsheet(recoveredEngine.snapshot());
    const snapshotRecoveryBytes = await restored.export({ calculate: false });
    restored.destroy();
    recoveredEngine.destroy();

    const movedPivot = { ...pivot, target: address(summary, 1, 9) };
    const moved = viewResult(
      await session.execute({
        kind: "apply",
        shared: true,
        batch: {
          transaction: {
            id: "move-recovery-pivot",
            operations: [{ kind: "pivot_set", pivot: movedPivot }],
          },
          media: [],
        },
      }),
    );
    expect(moved.calculationError).toBeUndefined();
    expect(moved.view.calculationPending).toBe(false);
    expect(moved.pending).toEqual(["third-pivot-group", "move-recovery-pivot"]);
    const repaired = viewResult(await session.execute({ kind: "capture" }));
    const repairedSummary = fullSheet(repaired, "Resumen");
    expect(repairedSummary.cells["5:4"].value).toBe("Keep me");
    expect(repairedSummary.cells["1:4"]?.value ?? null).toBeNull();
    expect(repairedSummary.cells["4:9"].value).toBe("Paper");
    expect(repairedSummary.cells["5:10"].value).toBe(9);
    expect(repaired.view.protectedRanges).toContainEqual({
      sheetId: summary.id,
      startRow: 1,
      endRow: 5,
      startColumn: 9,
      endColumn: 10,
    });
    const saved = await openWithExcel(
      exportBytes(await session.execute({ kind: "export" })),
    );
    expect(saved.getWorksheet("Datos")?.getCell("A4").value).toBe("Paper");
    expect(saved.getWorksheet("Resumen")?.getCell("E6").value).toBe("Keep me");
    expect(saved.getWorksheet("Resumen")?.getCell("J5").value).toBe("Paper");
    expect(saved.getWorksheet("Resumen")?.getCell("K6").value).toBe(9);

    for (const bytes of [
      recoveryBytes,
      reopenedRecoveryBytes,
      snapshotRecoveryBytes,
    ]) {
      const zip = await JSZip.loadAsync(bytes);
      const sheetPart = await worksheetPart(zip, "Resumen");
      const pivots = await relatedParts(zip, sheetPart, "pivotTable");
      expect(pivots).toHaveLength(1);
      const pivotXml = await readPart(zip, pivots[0]);
      expect(
        xmlElements(pivotXml, "location")[0]
          ?.getAttribute("ref")
          ?.replace(/\$/g, ""),
      ).toBe("E2:F5");
      expect(xmlElements(pivotXml, "rowItems")[0]?.getAttribute("count")).toBe(
        "3",
      );
      const caches = await relatedParts(zip, pivots[0], "pivotCacheDefinition");
      expect(caches).toHaveLength(1);
      const cacheXml = await readPart(zip, caches[0]);
      expect(
        xmlElements(cacheXml, "pivotCacheDefinition")[0]?.getAttribute(
          "refreshOnLoad",
        ),
      ).toBe("0");
      const fields = xmlElements(cacheXml, "cacheField");
      expect(fields.map((field) => field.getAttribute("name"))).toEqual([
        "Item",
        "Qty",
        "Price",
      ]);
      const names = Array.from(fields[0].getElementsByTagNameNS("*", "s")).map(
        (item) => item.getAttribute("v"),
      );
      const records = await relatedParts(zip, caches[0], "pivotCacheRecords");
      expect(records).toHaveLength(1);
      const categories = xmlElements(await readPart(zip, records[0]), "r").map(
        (row) => {
          const index = Array.from(
            row.getElementsByTagNameNS("*", "x"),
          )[0]?.getAttribute("v");
          return names[Number(index)];
        },
      );
      expect(categories).toEqual(["Pencil", "Pen", "Pencil"]);
      const recovered = await openWithExcel(bytes);
      expect(recovered.getWorksheet("Datos")?.getCell("A4").value).toBe(
        "Paper",
      );
      expect(recovered.getWorksheet("Resumen")?.getCell("E6").value).toBe(
        "Keep me",
      );
    }
  });

  it("starts with a full view, emits touched and dependent cells, and sends image media once", async () => {
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(
      await session.execute({ kind: "open", bytes: await workbookFixture() }),
    );
    const data = fullSheet(opened, "Datos");
    const summary = fullSheet(opened, "Resumen");
    expect(opened.view.cells).toEqual([]);
    expect(data.cells["1:1"].value).toBe(2);
    expect(summary.cells["0:0"].value).toBe(8);

    const edited = viewResult(
      await session.execute({
        kind: "edit",
        id: "change-source",
        shared: false,
        edit: { kind: "cell", sheet: "Datos", row: 1, column: 1, input: "5" },
      }),
    );
    expect(edited.view.full).toBeUndefined();
    expect(
      new Set(
        edited.view.cells.map(
          (cell) => `${cell.sheetId}:${cell.row}:${cell.column}`,
        ),
      ),
    ).toEqual(new Set([`${data.id}:1:1`, `${summary.id}:0:0`]));
    expect(
      edited.view.cells.find(
        (cell) =>
          cell.sheetId === data.id && cell.row === 1 && cell.column === 1,
      )?.cell.value,
    ).toBe(5);
    expect(
      edited.view.cells.find(
        (cell) =>
          cell.sheetId === summary.id && cell.row === 0 && cell.column === 0,
      )?.cell.value,
    ).toBe(20);

    const media = pngFixture();
    const image = {
      id: "view-image",
      sheetId: data.id,
      mediaId: media.id,
      rowId: data.rows[4],
      columnId: data.columns[2],
      width: 40,
      height: 24,
      description: "A pixel",
    };
    const added = viewResult(
      await session.execute({
        kind: "apply",
        shared: false,
        batch: {
          transaction: {
            id: "add-view-image",
            operations: [{ kind: "image_set", image }],
          },
          media: [media],
        },
      }),
    );
    expect(added.view.objects.images).toContainEqual(image);
    expect(added.media).toEqual([media]);
    const next = viewResult(
      await session.execute({
        kind: "edit",
        id: "subsequent-edit",
        shared: false,
        edit: {
          kind: "cell",
          sheet: "Datos",
          row: 1,
          column: 0,
          input: "Renamed item",
        },
      }),
    );
    expect(next.view.objects.images).toContainEqual(image);
    expect(next.media).toEqual([]);
    const fullAgain = viewResult(await session.execute({ kind: "capture" }));
    expect(fullSheet(fullAgain, "Datos").cells["1:0"].value).toBe(
      "Renamed item",
    );
    expect(fullAgain.view.objects.images).toContainEqual(image);
    expect(fullAgain.media).toEqual([]);
  });

  it("reads existing cell styles in full and incremental views", async () => {
    const workbook = await openWithExcel(await workbookFixture());
    const cell = workbook.getWorksheet("Datos")!.getCell("B2");
    cell.font = {
      name: "Arial",
      size: 14,
      bold: true,
      color: { argb: "FF123456" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFA1B2C3" },
    };
    cell.alignment = {
      horizontal: "right",
      vertical: "middle",
      wrapText: true,
    };
    cell.numFmt = "0.00";
    const bytes = Uint8Array.from(
      new Uint8Array(await workbook.xlsx.writeBuffer()),
    );
    const session = new SpreadsheetWorkerSession();
    const opened = viewResult(await session.execute({ kind: "open", bytes }));
    const data = fullSheet(opened, "Datos");
    const expected = {
      format: {
        fontName: "Arial",
        fontSize: 14,
        bold: true,
        color: "#123456",
        fill: "#a1b2c3",
        horizontal: "right",
        vertical: "middle",
        wrap: true,
        numberFormat: "0.00",
      },
      appearance: {
        fontFamily: '"Arial", Arial, sans-serif',
        fontSize: "14pt",
        fontWeight: 700,
        color: "rgb(18, 52, 86)",
        backgroundColor: "rgb(161, 178, 195)",
        textAlign: "right",
        whiteSpace: "pre-wrap",
        alignItems: "center",
      },
    };
    expect(data.cells["1:1"]).toMatchObject({
      value: 2,
      text: "2.00",
      ...expected,
    });

    const edited = viewResult(
      await session.execute({
        kind: "edit",
        id: "styled-cell-edit",
        shared: false,
        edit: { kind: "cell", sheet: "Datos", row: 1, column: 1, input: "5" },
      }),
    );
    expect(edited.view.full).toBeUndefined();
    const changed = edited.view.cells.find(
      (item) => item.sheetId === data.id && item.row === 1 && item.column === 1,
    );
    expect(changed?.cell).toMatchObject({
      value: 5,
      text: "5.00",
      ...expected,
    });
    const saved = await openWithExcel(
      exportBytes(await session.execute({ kind: "export" })),
    );
    expect(saved.getWorksheet("Datos")!.getCell("B2").font).toMatchObject({
      name: "Arial",
      size: 14,
      bold: true,
    });
    expect(saved.getWorksheet("Datos")!.getCell("B2").numFmt).toBe("0.00");
  });
});
