import { beforeAll, describe, expect, it } from "vitest";

import { openSpreadsheet, restoreSpreadsheet } from "../index.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import type { WorkbookOperation, WorkbookTransaction } from "../domain/operations.js";
import type { CellAddress, WorkbookPivot } from "../domain/types.js";
import { openWithExcel, sheetNamed, workbookFixture } from "./fixtures.js";

beforeAll(async () => { await import("../formulas/runtime.js"); });

const pivotFor = (sheetId: string, target: CellAddress): WorkbookPivot => ({
  id: "protected-pivot",
  name: "ProtectedPivot",
  source: { sheetId, startRow: 0, endRow: 3, startColumn: 0, endColumn: 2 },
  target,
  rows: [0],
  columns: [],
  values: [{ field: 1, aggregation: "sum", name: "Total Qty" }],
  filters: [],
});

describe("workbook transactions", () => {
  it("rejects a whole transaction when a later operation is invalid", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const address = engine.address(data.id, 1, 1);
    const before = JSON.stringify(engine.getCell(address));
    const names = engine.sheets.map((sheet) => sheet.name);
    const transaction: WorkbookTransaction = {
      id: "atomic-failure",
      operations: [
        { kind: "cell", address, input: "99" },
        { kind: "sheet_rename", sheetId: data.id, name: "Resumen" },
      ],
    };

    expect(() => engine.apply(transaction)).toThrow();
    expect(JSON.stringify(engine.getCell(address))).toBe(before);
    expect(engine.sheets.map((sheet) => sheet.name)).toEqual(names);
    const exported = await openWithExcel(await engine.export());
    expect(exported.getWorksheet("Datos")?.getCell("B2").value).toBe(2);

    const retry = engine.apply({ id: transaction.id, operations: [transaction.operations[0]] });
    expect(retry.transactionId).toBe(transaction.id);
    expect((await openWithExcel(await engine.export()))
      .getWorksheet("Datos")?.getCell("B2").value).toBe(99);
  });

  it("rolls back a mixed batch that edits and removes a newly added sheet", async () => {
    const bytes = await workbookFixture();
    const [engine, probe] = await Promise.all([openSpreadsheet(bytes), openSpreadsheet(bytes)]);
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const add = { kind: "sheet_add" as const, sheetId: "temporary-sheet", name: "Temporal" };
    probe.apply({ id: "probe-add", operations: [add] });
    const temporary = probe.address(add.sheetId, 0, 0);
    probe.apply({ id: "probe-edit", operations: [
      { kind: "cell", address: temporary, input: "Provisional" },
    ] });
    expect(probe.getCell(temporary).value).toBe("Provisional");
    probe.apply({ id: "probe-remove", operations: [
      { kind: "sheet_remove", sheetId: add.sheetId },
    ] });
    expect(probe.sheets.some((sheet) => sheet.id === add.sheetId)).toBe(false);

    const existing = engine.address(data.id, 1, 1);
    const formula = engine.address(summary.id, 0, 0);
    const originalSheets = engine.sheets;
    const originalCell = engine.getCell(existing);
    const originalFormula = engine.getCell(formula);
    const originalObjects = engine.objects;
    expect(() => engine.apply({ id: "rollback-mixed-structure", operations: [
      { kind: "cell", address: existing, input: "999" },
      add,
      { kind: "cell", address: temporary, input: "Provisional" },
      { kind: "sheet_remove", sheetId: add.sheetId },
      { kind: "sheet_rename", sheetId: data.id, name: "Resumen" },
    ] })).toThrow("SPREADSHEET_SHEET_NAME_EXISTS");

    expect(engine.sheets).toEqual(originalSheets);
    expect(engine.getCell(existing)).toEqual(originalCell);
    expect(engine.getCell(formula)).toEqual(originalFormula);
    expect(engine.objects).toEqual(originalObjects);
    expect(sheetNamed(engine.sheets, "Oculta").state).toBe("hidden");
  });

  it("applies a repeated transaction only once, including structural edits", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const transaction: WorkbookTransaction = {
      id: "insert-once",
      operations: [{
        kind: "axis_insert",
        sheetId: data.id,
        axis: "row",
        beforeId: data.rows[1],
        ids: ["inserted-row"],
      }],
    };
    const first = engine.apply(transaction);
    const second = engine.apply(transaction);

    expect(first.transactionId).toBe(transaction.id);
    expect(second.revision).toBe(first.revision);
    expect(sheetNamed(engine.sheets, "Datos").rows.filter((id) => id === "inserted-row"))
      .toHaveLength(1);
    const sheet = (await openWithExcel(await engine.export())).getWorksheet("Datos")!;
    expect(sheet.getCell("A2").value).toBeNull();
    expect(sheet.getCell("A3").value).toBe("Pencil");
  });

  it("rejects transactions exceeding the input and operation limits without partial writes", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const address = engine.address(data.id, 1, 1);
    const before = JSON.stringify(engine.getCell(address));
    expect(() => engine.apply({
      id: "too-long-input",
      operations: [
        { kind: "cell", address, input: "4" },
        { kind: "cell", address, input: "x".repeat(WORKBOOK_LIMITS.inputLength + 1) },
      ],
    })).toThrow();
    expect(() => engine.apply({
      id: "too-many-operations",
      operations: Array.from({ length: WORKBOOK_LIMITS.transactionOperations + 1 }, () => ({
        kind: "cell" as const, address, input: "4",
      })),
    })).toThrow();
    expect(JSON.stringify(engine.getCell(address))).toBe(before);
    expect((await openWithExcel(await engine.export())).getWorksheet("Datos")?.getCell("B2").value)
      .toBe(2);
  });

  it("rejects a ragged paste when its enclosing rectangle exceeds the cell budget", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const anchor = engine.address(data.id, 0, 0);
    const before = engine.getCell(anchor);
    const sheets = engine.sheets;
    const values = Array.from({ length: 201 }, (_, row) =>
      row === 0 ? Array.from({ length: 500 }, () => "new") : ["new"],
    );

    expect(() => engine.apply({
      id: "ragged-paste-over-budget",
      operations: [{ kind: "paste", address: anchor, values }],
    })).toThrow();
    expect(engine.getCell(anchor)).toEqual(before);
    expect(engine.getCell(engine.address(data.id, 1, 0)).value).toBe("Pencil");
    expect(engine.sheets).toEqual(sheets);
  });

  it("rejects a transaction whose two ranges exceed the aggregate cell budget", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const anchor = engine.address(data.id, 0, 0);
    const before = engine.getCell(anchor);
    const sheets = engine.sheets;

    expect(() => engine.apply({
      id: "aggregate-ranges-over-budget",
      operations: [
        { kind: "clear", range: { sheetId: data.id, startRow: 0, endRow: 199, startColumn: 0, endColumn: 250 } },
        { kind: "clear", range: { sheetId: data.id, startRow: 200, endRow: 399, startColumn: 0, endColumn: 250 } },
      ],
    })).toThrow();
    expect(engine.getCell(anchor)).toEqual(before);
    expect(engine.getCell(engine.address(data.id, 1, 0)).value).toBe("Pencil");
    expect(engine.sheets).toEqual(sheets);
  });

  it("keeps existing cells intact when a pivot output would overlap them", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const target = engine.address(summary.id, 1, 4);
    const occupied = engine.address(summary.id, 3, 5);
    engine.apply({ id: "existing-cell", operations: [
      { kind: "cell", address: occupied, input: "Do not overwrite" },
    ] });
    const before = engine.getCell(occupied);

    expect(() => engine.apply({ id: "overlapping-pivot", operations: [
      { kind: "pivot_set", pivot: pivotFor(data.id, target) },
    ] })).toThrow();
    expect(engine.getCell(occupied)).toEqual(before);
    expect(engine.getCell(target).value).toBeNull();
    expect(engine.objects.pivots).toHaveLength(0);
  });

  it("protects pivot output from cell, clear and paste edits until removal", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const target = engine.address(summary.id, 1, 4);
    const outside = engine.address(summary.id, 1, 3);
    engine.apply({ id: "outside-pivot", operations: [
      { kind: "cell", address: outside, input: "Keep me" },
    ] });
    const pivot = pivotFor(data.id, target);
    engine.apply({ id: "protected-pivot-create", operations: [{ kind: "pivot_set", pivot }] });
    const output = Array.from({ length: 5 }, (_, row) =>
      Array.from({ length: 2 }, (_, column) => engine.address(summary.id, row + 1, column + 4)),
    ).flat();
    const before = output.map((address) => engine.getCell(address));
    expect(before.some((cell) => cell.value !== null)).toBe(true);

    const attempts: WorkbookTransaction[] = [
      { id: "overwrite-pivot-cell", operations: [{ kind: "cell", address: target, input: "overwrite" }] },
      { id: "clear-pivot-cell", operations: [{
        kind: "clear", range: { sheetId: summary.id, startRow: 1, endRow: 1, startColumn: 3, endColumn: 4 },
      }] },
      { id: "paste-into-pivot", operations: [{
        kind: "paste", address: outside, values: [["overwrite outside", "overwrite pivot"]],
      }] },
    ];
    for (const transaction of attempts) {
      expect(() => engine.apply(transaction)).toThrow();
      expect(output.map((address) => engine.getCell(address))).toEqual(before);
      expect(engine.getCell(outside).value).toBe("Keep me");
    }

    engine.apply({ id: "protected-pivot-remove", operations: [{ kind: "pivot_remove", id: pivot.id }] });
    expect(engine.objects.pivots).toHaveLength(0);
    expect(output.map((address) => engine.getCell(address).value)).toEqual(output.map(() => null));
    expect(engine.getCell(outside).value).toBe("Keep me");
    engine.apply({ id: "write-after-pivot", operations: [{ kind: "cell", address: target, input: "Free" }] });
    expect(engine.getCell(target).value).toBe("Free");
  });

  it("rejects row and column insertions or removals inside pivot output", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const target = engine.address(summary.id, 1, 4);
    engine.apply({ id: "pivot-for-axis-protection", operations: [
      { kind: "pivot_set", pivot: pivotFor(data.id, target) },
    ] });
    const sheets = engine.sheets;
    const objects = engine.objects;
    const value = engine.getCell(target);
    const attempts: WorkbookOperation[] = [
      { kind: "axis_insert", sheetId: summary.id, axis: "row", beforeId: summary.rows[2], ids: ["insert-pivot-row"] },
      { kind: "axis_remove", sheetId: summary.id, axis: "row", ids: [summary.rows[2]] },
      { kind: "axis_insert", sheetId: summary.id, axis: "column", beforeId: summary.columns[5], ids: ["insert-pivot-column"] },
      { kind: "axis_remove", sheetId: summary.id, axis: "column", ids: [summary.columns[5]] },
    ];
    for (const [index, operation] of attempts.entries()) {
      expect(() => engine.apply({ id: `protected-axis-${index}`, operations: [operation] }))
        .toThrow("SPREADSHEET_PIVOT_OUTPUT_READONLY");
      expect(engine.sheets).toEqual(sheets);
      expect(engine.objects).toEqual(objects);
      expect(engine.getCell(target)).toEqual(value);
    }
  });

  it("rejects pivot sources whose aggregate area exceeds the budget atomically", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const first = pivotFor(data.id, engine.address(summary.id, 1, 4));
    engine.apply({ id: "first-source", operations: [{ kind: "pivot_set", pivot: first }] });
    const sourceCell = engine.address(data.id, 1, 1);
    const originalCell = engine.getCell(sourceCell);
    const sheets = engine.sheets;
    const objects = engine.objects;
    expect(11_111 * 9).toBe(WORKBOOK_LIMITS.pivotSourceCells - 1);
    const second: WorkbookPivot = {
      ...first,
      id: "large-second-pivot",
      name: "LargeSecondPivot",
      source: { sheetId: data.id, startRow: 0, endRow: 11_110, startColumn: 0, endColumn: 8 },
      target: engine.address(summary.id, 1, 9),
    };

    expect(() => engine.apply({ id: "exceed-source-budget", operations: [
      { kind: "cell", address: sourceCell, input: "999" },
      { kind: "pivot_set", pivot: second },
    ] })).toThrow("SPREADSHEET_PIVOT_LIMIT");
    expect(engine.getCell(sourceCell)).toEqual(originalCell);
    expect(engine.sheets).toEqual(sheets);
    expect(engine.objects).toEqual(objects);
    expect(engine.objects.pivots).toContainEqual(first);
  });

  it("moves pivot protection with inserted rows and rejects removing its target row", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const target = engine.address(summary.id, 1, 4);
    const pivot = pivotFor(data.id, target);
    engine.apply({ id: "pivot-before-row-insert", operations: [{ kind: "pivot_set", pivot }] });
    const targetValue = engine.getCell(target).value;

    engine.apply({ id: "row-before-pivot", operations: [{
      kind: "axis_insert", sheetId: summary.id, axis: "row",
      beforeId: target.rowId, ids: ["row-before-pivot"],
    }] });
    expect(engine.address(summary.id, 2, 4)).toEqual(target);
    expect(engine.getCell(target).value).toBe(targetValue);
    const previousPosition = engine.address(summary.id, 1, 4);
    engine.apply({ id: "write-old-position", operations: [
      { kind: "cell", address: previousPosition, input: "Free row" },
    ] });
    expect(engine.getCell(previousPosition).value).toBe("Free row");
    expect(() => engine.apply({ id: "overwrite-moved-pivot", operations: [
      { kind: "cell", address: target, input: "overwrite" },
    ] })).toThrow();
    expect(() => engine.apply({ id: "clear-moved-pivot", operations: [{
      kind: "clear", range: { sheetId: summary.id, startRow: 2, endRow: 2, startColumn: 4, endColumn: 4 },
    }] })).toThrow();
    expect(() => engine.apply({ id: "remove-pivot-target-row", operations: [{
      kind: "axis_remove", sheetId: summary.id, axis: "row", ids: [target.rowId],
    }] })).toThrow();
    expect(engine.address(summary.id, 2, 4)).toEqual(target);
    expect(engine.getCell(target).value).toBe(targetValue);
    expect(engine.getCell(previousPosition).value).toBe("Free row");
    expect(engine.objects.pivots).toHaveLength(1);
  });

  it("adds, renames, moves, duplicates and removes sheets while updating references", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    engine.apply({ id: "add-sheet", operations: [
      { kind: "sheet_add", sheetId: "temporary-sheet", name: "Temporal", afterId: data.id },
    ] });
    engine.apply({ id: "duplicate-sheet", operations: [
      { kind: "sheet_duplicate", sheetId: data.id, newId: "copy-sheet", name: "Copia" },
    ] });
    engine.apply({ id: "rename-sheet", operations: [
      { kind: "sheet_rename", sheetId: data.id, name: "Ventas" },
    ] });
    engine.apply({ id: "move-sheet", operations: [
      { kind: "sheet_move", sheetId: "copy-sheet", afterId: null },
    ] });
    engine.apply({ id: "remove-sheet", operations: [
      { kind: "sheet_remove", sheetId: "temporary-sheet" },
    ] });

    expect(engine.sheets.map((sheet) => sheet.name)).toEqual([
      "Copia", "Ventas", "Resumen", "Oculta",
    ]);
    expect(sheetNamed(engine.sheets, "Ventas").id).toBe(data.id);
    await engine.calculate();
    const exported = await openWithExcel(await engine.export());
    expect(exported.worksheets.map((sheet) => sheet.name)).toEqual([
      "Copia", "Ventas", "Resumen", "Oculta",
    ]);
    expect(exported.getWorksheet("Copia")?.getCell("B2").value).toBe(2);
    expect(exported.getWorksheet("Oculta")?.state).toBe("hidden");
    const formula = exported.getWorksheet("Resumen")!.getCell("A1");
    expect(formula.formula?.replace(/['$]/g, "")).toBe("Ventas!B2*Ventas!C2");
    expect(formula.result).toBe(8);
  });

  it("changes sheet visibility but rejects hiding the last visible sheet", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    engine.apply({ id: "hide-data", operations: [
      { kind: "sheet_visibility", sheetId: data.id, state: "hidden" },
    ] });
    expect(sheetNamed(engine.sheets, "Datos").state).toBe("hidden");
    expect(() => engine.apply({ id: "hide-last", operations: [
      { kind: "sheet_visibility", sheetId: summary.id, state: "veryHidden" },
    ] })).toThrow("SPREADSHEET_LAST_VISIBLE_SHEET");
    expect(sheetNamed(engine.sheets, "Resumen").state).toBe("visible");
    const hiddenBook = await openWithExcel(await engine.export());
    expect(hiddenBook.getWorksheet("Datos")?.state).toBe("hidden");
    expect(hiddenBook.getWorksheet("Resumen")?.state).toBe("visible");

    engine.apply({ id: "show-data", operations: [
      { kind: "sheet_visibility", sheetId: data.id, state: "visible" },
    ] });
    engine.apply({ id: "very-hide-summary", operations: [
      { kind: "sheet_visibility", sheetId: summary.id, state: "veryHidden" },
    ] });
    engine.apply({ id: "show-summary", operations: [
      { kind: "sheet_visibility", sheetId: summary.id, state: "visible" },
    ] });
    const reopened = await openSpreadsheet(await engine.export());
    expect(sheetNamed(reopened.sheets, "Datos").state).toBe("visible");
    expect(sheetNamed(reopened.sheets, "Resumen").state).toBe("visible");
    expect(sheetNamed(reopened.sheets, "Oculta").state).toBe("hidden");
  });

  it("keeps cell identities and adjusts cross-sheet references through row and column edits", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const original = engine.address(data.id, 1, 1);
    engine.apply({
      id: "insert-axes",
      operations: [
        { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[1], ids: ["new-row"] },
        { kind: "axis_insert", sheetId: data.id, axis: "column", beforeId: data.columns[1], ids: ["new-column"] },
      ],
    });
    expect(engine.address(data.id, 2, 2)).toEqual(original);
    await engine.calculate();
    let exported = await openWithExcel(await engine.export());
    expect(exported.getWorksheet("Datos")?.getCell("C3").value).toBe(2);
    let formula = exported.getWorksheet("Resumen")!.getCell("A1");
    expect(formula.formula?.replace(/['$]/g, "")).toBe("Datos!C3*Datos!D3");
    expect(formula.result).toBe(8);

    engine.apply({
      id: "remove-axes",
      operations: [
        { kind: "axis_remove", sheetId: data.id, axis: "row", ids: ["new-row"] },
        { kind: "axis_remove", sheetId: data.id, axis: "column", ids: ["new-column"] },
      ],
    });
    expect(engine.address(data.id, 1, 1)).toEqual(original);
    await engine.calculate();
    exported = await openWithExcel(await engine.export());
    expect(exported.getWorksheet("Datos")?.getCell("B2").value).toBe(2);
    formula = exported.getWorksheet("Resumen")!.getCell("A1");
    expect(formula.formula?.replace(/['$]/g, "")).toBe("Datos!B2*Datos!C2");
    expect(formula.result).toBe(8);
  });

  it("keeps anchored clear and format on the intended rows after a remote insertion", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const clearRange = engine.range(data.id, 1, 2, 0, 0);
    const formatRange = engine.range(data.id, 1, 2, 1, 1);
    expect(clearRange.anchor).toEqual({
      startRowId: data.rows[1], endRowId: data.rows[2],
      startColumnId: data.columns[0], endColumnId: data.columns[0],
    });
    const local: WorkbookTransaction = { id: "anchored-clear-format", operations: [
      { kind: "clear", range: clearRange },
      { kind: "format", range: formatRange, format: { bold: true, fill: "#123456" } },
    ] };
    engine.apply({ id: "remote-row", operations: [{
      kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[1], ids: ["remote-row"],
    }] });
    engine.apply({ id: "remote-row-content", operations: [{
      kind: "paste", address: engine.address(data.id, 1, 0), values: [["Remote", "99"]],
    }] });
    engine.apply(local);

    const check = (workbook: typeof engine) => {
      expect(workbook.getCell(workbook.address(data.id, 1, 0)).value).toBe("Remote");
      expect(workbook.getCell(workbook.address(data.id, 1, 1))).toMatchObject({ value: 99, format: { bold: false } });
      expect(workbook.getCell(workbook.address(data.id, 2, 0)).value).toBeNull();
      expect(workbook.getCell(workbook.address(data.id, 3, 0)).value).toBeNull();
      expect(workbook.getCell(workbook.address(data.id, 2, 1))).toMatchObject({ value: 2, format: { bold: true, fill: "#123456" } });
      expect(workbook.getCell(workbook.address(data.id, 3, 1))).toMatchObject({ value: 3, format: { bold: true, fill: "#123456" } });
      expect(workbook.getCell(workbook.address(data.id, 4, 0)).value).toBe("Paper");
    };
    check(engine);
    expect(local.operations[0]).toEqual({ kind: "clear", range: clearRange });
    expect(local.operations[1]).toEqual({ kind: "format", range: formatRange, format: { bold: true, fill: "#123456" } });
    const restored = await restoreSpreadsheet(engine.snapshot());
    check(restored);
    const saved = await openWithExcel(await restored.export());
    expect(saved.getWorksheet("Datos")?.getCell("A2").value).toBe("Remote");
    expect(saved.getWorksheet("Datos")?.getCell("A3").value).toBeNull();
    expect(saved.getWorksheet("Datos")?.getCell("B4").font.bold).toBe(true);
  });

  it("keeps prepared formula references, absolutes and literals after remote edits", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const simpleAddress = engine.address(data.id, 0, 3);
    const complexAddress = engine.address(data.id, 0, 5);
    const simple = engine.prepareOperation({ kind: "cell", address: simpleAddress, input: "=B2" });
    const complex = engine.prepareOperation({ kind: "cell", address: complexAddress,
      input: '=IF("B2"="B2",B2+$B$2+Resumen!$A$2,0)',
    });
    if (simple.kind !== "cell" || complex.kind !== "cell") throw new Error("Expected prepared cell operations");
    expect(simple.references?.map((reference) => reference.token)).toEqual(["B2"]);
    expect(complex.references?.map((reference) => reference.token)).toEqual(["B2", "$B$2", "Resumen!$A$2"]);
    expect(simple.references?.[0].range.anchor).toEqual({
      startRowId: data.rows[1], endRowId: data.rows[1],
      startColumnId: data.columns[1], endColumnId: data.columns[1],
    });

    engine.apply({ id: "remote-before-formulas", operations: [
      { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[1], ids: ["remote-formula-row"] },
      { kind: "sheet_rename", sheetId: summary.id, name: "Informe 2026" },
    ] });
    engine.apply({ id: "remote-formula-value", operations: [
      { kind: "cell", address: engine.address(data.id, 1, 1), input: "100" },
    ] });
    engine.apply({ id: "prepared-formulas", operations: [simple, complex] });
    await engine.calculate();

    const check = (workbook: typeof engine) => {
      expect(workbook.getCell(simpleAddress)).toMatchObject({ formula: "B3", value: 2 });
      expect(workbook.getCell(complexAddress)).toMatchObject({
        formula: 'IF("B2"="B2",B3+$B$3+\'Informe 2026\'!$A$2,0)', value: 4,
      });
      expect(workbook.getCell(workbook.address(data.id, 1, 1)).value).toBe(100);
    };
    check(engine);
    const restored = await restoreSpreadsheet(engine.snapshot());
    await restored.calculate();
    check(restored);
    const saved = await openWithExcel(await restored.export());
    expect(saved.getWorksheet("Datos")?.getCell("D1").formula).toBe("B3");
    expect(saved.getWorksheet("Datos")?.getCell("F1").result).toBe(4);
  });

  it("keeps prepared paste targets and references across inserted rows and columns", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const targets = [
      [engine.address(data.id, 4, 3), engine.address(data.id, 4, 4)],
      [engine.address(data.id, 5, 3), engine.address(data.id, 5, 4)],
    ];
    const paste = engine.prepareOperation({ kind: "paste", address: targets[0][0], values: [
      ["=B2", "'B2"], ["=$B$2", "=Resumen!$A$2"],
    ] });
    if (paste.kind !== "paste") throw new Error("Expected a prepared paste operation");
    expect(paste.rowIds).toEqual([data.rows[4], data.rows[5]]);
    expect(paste.columnIds).toEqual([data.columns[3], data.columns[4]]);
    expect(paste.references?.[0][0]?.map((reference) => reference.token)).toEqual(["B2"]);
    expect(paste.references?.[0][1]).toBeNull();
    expect(paste.references?.[1][0]?.map((reference) => reference.token)).toEqual(["$B$2"]);
    expect(paste.references?.[1][1]?.map((reference) => reference.token)).toEqual(["Resumen!$A$2"]);

    engine.apply({ id: "remote-inside-paste", operations: [
      { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[1], ids: ["remote-before-paste"] },
      { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[5], ids: ["remote-inside-paste"] },
      { kind: "axis_insert", sheetId: data.id, axis: "column", beforeId: data.columns[4], ids: ["remote-paste-column"] },
      { kind: "sheet_rename", sheetId: summary.id, name: "Informe 2026" },
    ] });
    const insertedRow = { sheetId: data.id, rowId: "remote-inside-paste", columnId: data.columns[3] };
    const insertedColumn = { sheetId: data.id, rowId: data.rows[4], columnId: "remote-paste-column" };
    const intersection = { sheetId: data.id, rowId: "remote-inside-paste", columnId: "remote-paste-column" };
    engine.apply({ id: "remote-paste-sentinels", operations: [
      { kind: "cell", address: insertedRow, input: "Remote row" },
      { kind: "cell", address: insertedColumn, input: "Remote column" },
      { kind: "cell", address: intersection, input: "Intersection" },
    ] });
    engine.apply({ id: "prepared-paste", operations: [paste] });
    await engine.calculate();

    const check = (workbook: typeof engine) => {
      expect(workbook.getCell(targets[0][0])).toMatchObject({ formula: "B3", value: 2 });
      expect(workbook.getCell(targets[0][1])).toMatchObject({ value: "B2" });
      expect(workbook.getCell(targets[0][1]).formula).toBeUndefined();
      expect(workbook.getCell(targets[1][0])).toMatchObject({ formula: "$B$3", value: 2 });
      expect(workbook.getCell(targets[1][1])).toMatchObject({ formula: "'Informe 2026'!$A$2", value: 0 });
      expect(workbook.getCell(insertedRow).value).toBe("Remote row");
      expect(workbook.getCell(insertedColumn).value).toBe("Remote column");
      expect(workbook.getCell(intersection).value).toBe("Intersection");
    };
    check(engine);
    const restored = await restoreSpreadsheet(engine.snapshot());
    await restored.calculate();
    check(restored);
    const saved = await openWithExcel(await restored.export());
    const sheet = saved.getWorksheet("Datos")!;
    const identity = sheetNamed(restored.sheets, "Datos");
    const valueAt = (target: typeof targets[0][0]) =>
      sheet.getCell(identity.rows.indexOf(target.rowId) + 1, identity.columns.indexOf(target.columnId) + 1);
    expect(valueAt(targets[0][0]).formula).toBe("B3");
    expect(valueAt(targets[0][1]).value).toBe("B2");
    expect(valueAt(insertedRow).value).toBe("Remote row");
    expect(valueAt(insertedColumn).value).toBe("Remote column");
  });

  it("keeps an anchored pivot measure on Qty after insertion within its source", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const source = engine.range(data.id, 0, 3, 0, 2);
    const pivot: WorkbookPivot = {
      ...pivotFor(data.id, engine.address(summary.id, 1, 4)),
      source, fieldIds: data.columns.slice(0, 3),
    };
    engine.apply({ id: "remote-column", operations: [{
      kind: "axis_insert", sheetId: data.id, axis: "column", beforeId: data.columns[1], ids: ["remote-column"],
    }] });
    engine.apply({ id: "remote-column-content", operations: [{
      kind: "paste", address: engine.address(data.id, 0, 1), values: [["Extra"], ["100"], ["200"], ["300"]],
    }] });
    engine.apply({ id: "anchored-pivot", operations: [{ kind: "pivot_set", pivot }] });

    const check = (workbook: typeof engine) => {
      const stored = workbook.objects.pivots[0];
      expect(stored.source).toEqual({ sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 3 });
      expect(stored.fieldIds).toBeUndefined();
      expect(stored.values).toEqual([{ field: 2, aggregation: "sum", name: "Total Qty" }]);
      expect(workbook.getCell(workbook.address(summary.id, 2, 5)).value).toBe(2);
      expect(workbook.getCell(workbook.address(summary.id, 3, 5)).value).toBe(3);
      expect(workbook.getCell(workbook.address(summary.id, 4, 5)).value).toBe(4);
      expect(workbook.getCell(workbook.address(summary.id, 5, 5)).value).toBe(9);
    };
    check(engine);
    expect(pivot.source.anchor).toEqual(source.anchor);
    expect(pivot.fieldIds).toEqual(data.columns.slice(0, 3));
    const restored = await restoreSpreadsheet(engine.snapshot());
    check(restored);
    const saved = await openWithExcel(await restored.export());
    expect(saved.getWorksheet("Datos")?.getCell("C1").value).toBe("Qty");
    expect(saved.getWorksheet("Resumen")?.getCell("F6").value).toBe(9);
  });

  it.each(["row", "column"] as const)("rejects a deleted %s boundary without partial writes", async (axis) => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const range = engine.range(data.id, 1, 2, 0, 1);
    const removedId = axis === "row" ? data.rows[2] : data.columns[1];
    engine.apply({ id: `delete-${axis}-boundary`, operations: [{
      kind: "axis_remove", sheetId: data.id, axis, ids: [removedId],
    }] });
    const untouched = engine.address(summary.id, 1, 0);
    const beforeCell = engine.getCell(untouched);
    const beforeSheets = engine.sheets;
    const beforeSurvivor = engine.getCell(engine.address(data.id, 1, 0));
    expect(() => engine.apply({ id: `deleted-${axis}-range`, operations: [
      { kind: "cell", address: untouched, input: "99" },
      { kind: "clear", range },
    ] })).toThrow("SPREADSHEET_RANGE_MISSING");
    expect(engine.getCell(untouched)).toEqual(beforeCell);
    expect(engine.getCell(engine.address(data.id, 1, 0))).toEqual(beforeSurvivor);
    expect(engine.sheets).toEqual(beforeSheets);
  });

  it("pastes, formats and clears a rectangle without changing its neighbors", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const range = { sheetId: data.id, startRow: 4, endRow: 5, startColumn: 0, endColumn: 1 };
    engine.apply({
      id: "paste-format",
      operations: [
        { kind: "paste", address: engine.address(data.id, 4, 0), values: [["0", "FALSE"], ["12", "13"]] },
        { kind: "format", range, format: { bold: true, numberFormat: "0.00" } },
        { kind: "clear", range: { ...range, startRow: 5, endRow: 5 } },
      ],
    });
    const sheet = (await openWithExcel(await engine.export())).getWorksheet("Datos")!;
    expect(sheet.getCell("A5").value).toBe(0);
    expect(sheet.getCell("B5").value).toBe(false);
    expect(sheet.getCell("A5").font.bold).toBe(true);
    expect(sheet.getCell("A5").numFmt).toBe("0.00");
    expect(sheet.getCell("A6").value).toBeNull();
    expect(sheet.getCell("B6").value).toBeNull();
    expect(sheet.getCell("A4").value).toBe("Paper");
  });

  it("sorts ascending and descending with relative formulas and untouched neighbors", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const range = { sheetId: data.id, startRow: 1, endRow: 3, startColumn: 0, endColumn: 3 };
    engine.apply({ id: "sort-fixture", operations: [
      { kind: "cell", address: engine.address(data.id, 0, 7), input: "10" },
      { kind: "paste", address: engine.address(data.id, 1, 3), values: [
        ["=B2*C2+$H$1"], ["=B3*C3+$H$1"], ["=B4*C4+$H$1"],
      ] },
      { kind: "paste", address: engine.address(data.id, 1, 4), values: [
        ["neighbor 2"], ["neighbor 3"], ["neighbor 4"],
      ] },
    ] });
    await engine.calculate();

    const expectRows = (names: string[], totals: number[]) => {
      for (let index = 0; index < 3; index++) {
        const row = index + 1;
        expect(engine.getCell(engine.address(data.id, row, 0)).value).toBe(names[index]);
        const result = engine.getCell(engine.address(data.id, row, 3));
        expect(result.formula).toBe(`B${row + 1}*C${row + 1}+$H$1`);
        expect(result.value).toBe(totals[index]);
        expect(engine.getCell(engine.address(data.id, row, 4)).value).toBe(`neighbor ${row + 1}`);
      }
      expect(engine.getCell(engine.address(data.id, 0, 7)).value).toBe(10);
    };
    engine.apply({ id: "sort-ascending", operations: [
      { kind: "sort", range, column: 2, direction: "asc" },
    ] });
    await engine.calculate();
    expectRows(["Paper", "Pencil", "Pen"], [14, 18, 28]);

    engine.apply({ id: "sort-descending", operations: [
      { kind: "sort", range, column: 2, direction: "desc" },
    ] });
    await engine.calculate();
    expectRows(["Pen", "Pencil", "Paper"], [28, 18, 14]);
    const sheet = (await openWithExcel(await engine.export())).getWorksheet("Datos")!;
    expect(sheet.getCell("A2").value).toBe("Pen");
    expect(sheet.getCell("D2").formula).toBe("B2*C2+$H$1");
    expect(sheet.getCell("D2").result).toBe(28);
    expect(sheet.getCell("E2").value).toBe("neighbor 2");
  });

  it("preserves ISO dates and leading-zero text while rejecting an empty formula atomically", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const date = engine.address(data.id, 4, 0);
    const literal = engine.address(data.id, 4, 1);
    engine.apply({ id: "date-and-leading-zeros", operations: [
      { kind: "cell", address: date, input: "2026-11-12" },
      { kind: "cell", address: literal, input: "00012" },
    ] });
    expect(engine.getCell(date)).toMatchObject({ value: "2026-11-12T00:00:00.000Z", valueKind: "date" });
    expect(engine.getCell(literal).value).toBe("00012");

    expect(() => engine.apply({ id: "empty-formula", operations: [
      { kind: "cell", address: date, input: "2026-11-13" },
      { kind: "cell", address: literal, input: "=" },
    ] })).toThrow();
    expect(engine.getCell(date)).toMatchObject({ value: "2026-11-12T00:00:00.000Z", valueKind: "date" });
    expect(engine.getCell(literal).value).toBe("00012");

    const sheet = (await openWithExcel(await engine.export())).getWorksheet("Datos")!;
    expect(sheet.getCell("A5").value).toEqual(new Date("2026-11-12T00:00:00.000Z"));
    expect(sheet.getCell("B5").value).toBe("00012");
  });

  it("recalculates dependent formulas and exports zero and false results", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const calculated = engine.address(summary.id, 0, 0);
    expect(engine.getCell(calculated).value).toBe(8);
    engine.apply({
      id: "recalculate",
      operations: [
        { kind: "cell", address: engine.address(data.id, 1, 1), input: "0" },
        { kind: "cell", address: engine.address(summary.id, 1, 0), input: "=SUM(Datos!B2:B4)" },
        { kind: "cell", address: engine.address(summary.id, 2, 0), input: "=Datos!B2>0" },
      ],
    });
    await engine.calculate();
    expect(engine.getCell(calculated).value).toBe(0);
    const sheet = (await openWithExcel(await engine.export())).getWorksheet("Resumen")!;
    expect(sheet.getCell("A1").result).toBe(0);
    expect(sheet.getCell("A2").result).toBe(7);
    expect(sheet.getCell("A3").result).toBe(false);
    expect(sheet.getCell("A1").formula?.replace(/['$]/g, "")).toBe("Datos!B2*Datos!C2");
  });

  it("calculates a defined-name SUM after edits and a source sheet rename", async () => {
    const original = await openWithExcel(await workbookFixture());
    original.definedNames.add("Datos!$B$2:$B$4", "Quantities");
    original.getWorksheet("Resumen")!.getCell("C1").value = { formula: "SUM(Quantities)", result: 9 };
    const bytes = Uint8Array.from(new Uint8Array(await original.xlsx.writeBuffer()));
    const fixture = await openWithExcel(bytes);
    expect(fixture.definedNames.getRanges("Quantities").ranges.map((item) => item.replace(/['$]/g, "")))
      .toEqual(["Datos!B2:B4"]);

    const engine = await openSpreadsheet(bytes);
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const total = engine.address(summary.id, 0, 2);
    await engine.calculate();
    expect(engine.getCell(total)).toMatchObject({ formula: "SUM(Quantities)", value: 9 });
    engine.apply({ id: "named-source-edit", operations: [
      { kind: "cell", address: engine.address(data.id, 1, 1), input: "10" },
    ] });
    await engine.calculate();
    expect(engine.getCell(total).value).toBe(17);
    engine.apply({ id: "named-source-rename", operations: [
      { kind: "sheet_rename", sheetId: data.id, name: "Ventas" },
    ] });
    await engine.calculate();
    expect(engine.getCell(total).value).toBe(17);
    engine.apply({ id: "renamed-source-edit", operations: [
      { kind: "cell", address: engine.address(data.id, 2, 1), input: "8" },
    ] });
    await engine.calculate();
    expect(engine.getCell(total)).toMatchObject({ formula: "SUM(Quantities)", value: 22 });

    const saved = await engine.export();
    const excel = await openWithExcel(saved);
    expect(excel.definedNames.getRanges("Quantities").ranges.map((item) => item.replace(/['$]/g, "")))
      .toEqual(["Ventas!B2:B4"]);
    expect(excel.getWorksheet("Resumen")?.getCell("C1").result).toBe(22);
    const reopened = await openSpreadsheet(saved);
    await reopened.calculate();
    expect(reopened.getCell(reopened.address(sheetNamed(reopened.sheets, "Resumen").id, 0, 2)))
      .toMatchObject({ formula: "SUM(Quantities)", value: 22 });
  });
});
