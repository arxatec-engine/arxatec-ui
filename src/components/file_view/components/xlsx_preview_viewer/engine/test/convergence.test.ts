import { beforeAll, describe, expect, it } from "vitest";

import { openSpreadsheet, restoreSpreadsheet } from "../index.js";
import type { SpreadsheetEngine } from "../index.js";
import type { WorkbookTransaction } from "../domain/operations.js";
import { openWithExcel, pngFixture, sheetNamed, workbookFixture } from "./fixtures.js";

beforeAll(async () => { await import("../formulas/runtime.js"); });

describe("snapshots and transaction replay", () => {
  it("replays an edit beyond the initial row and column extent with the same address", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const address = engine.address(data.id, 150, 29);
    engine.apply({ id: "expanded-address", operations: [
      { kind: "cell", address, input: "Far cell" },
    ] });

    const restored = await restoreSpreadsheet(engine.snapshot());
    const restoredData = sheetNamed(restored.sheets, "Datos");
    expect(restored.address(restoredData.id, 150, 29)).toEqual(address);
    expect(restored.getCell(address).value).toBe("Far cell");
    const saved = await openWithExcel(await restored.export());
    expect(saved.getWorksheet("Datos")?.getCell("AD151").value).toBe("Far cell");
  });

  it("restores identities, media and applied transaction IDs before continuing the same log", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const media = pngFixture();
    engine.addMedia(media);
    const initial: WorkbookTransaction = {
      id: "checkpoint-transaction",
      operations: [
        { kind: "cell", address: engine.address(data.id, 1, 1), input: "9" },
        { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[1], ids: ["checkpoint-row"] },
        {
          kind: "image_set",
          image: {
            id: "checkpoint-image", sheetId: data.id, mediaId: media.id,
            rowId: data.rows[3], columnId: data.columns[3],
            width: 36, height: 24, description: "Checkpoint image",
          },
        },
      ],
    };
    const revision = engine.apply(initial);
    await engine.calculate();
    const snapshot = engine.snapshot();
    const restored = await restoreSpreadsheet(snapshot);

    expect(restored.sheets).toEqual(engine.sheets);
    expect(restored.objects).toEqual(engine.objects);
    expect(restored.getCell(engine.address(data.id, 2, 1)))
      .toEqual(engine.getCell(engine.address(data.id, 2, 1)));
    expect(restored.apply(initial).revision).toBe(revision.revision);
    expect(sheetNamed(restored.sheets, "Datos").rows.filter((id) => id === "checkpoint-row"))
      .toHaveLength(1);

    const continued: WorkbookTransaction = {
      id: "after-checkpoint",
      operations: [
        { kind: "cell", address: engine.address(data.id, 2, 2), input: "3" },
        { kind: "cell", address: engine.address(summary.id, 1, 0), input: "=Datos!B3+Datos!C3" },
      ],
    };
    const leftRevision = engine.apply(continued);
    const rightRevision = restored.apply(continued);
    expect(rightRevision.revision).toBe(leftRevision.revision);
    await Promise.all([engine.calculate(), restored.calculate()]);
    expect(restored.getCell(engine.address(summary.id, 0, 0)))
      .toEqual(engine.getCell(engine.address(summary.id, 0, 0)));
    expect(restored.getCell(engine.address(summary.id, 1, 0)))
      .toEqual(engine.getCell(engine.address(summary.id, 1, 0)));

    const [left, right] = await Promise.all([
      engine.export().then(openWithExcel),
      restored.export().then(openWithExcel),
    ]);
    for (const workbook of [left, right]) {
      const savedData = workbook.getWorksheet("Datos")!;
      const savedSummary = workbook.getWorksheet("Resumen")!;
      expect(savedData.getCell("B3").value).toBe(9);
      expect(savedData.getCell("C3").value).toBe(3);
      expect(savedData.getImages()).toHaveLength(1);
      expect(savedSummary.getCell("A1").result).toBe(27);
      expect(savedSummary.getCell("A2").result).toBe(12);
    }
  });

  it("keeps the checkpoint independent of later removals and rejects invalid snapshot bytes", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const media = pngFixture();
    engine.addMedia(media);
    engine.apply({
      id: "add-image",
      operations: [{
        kind: "image_set",
        image: {
          id: "temporary-image", sheetId: data.id, mediaId: media.id,
          rowId: data.rows[4], columnId: data.columns[4],
          width: 36, height: 24, description: "Restorable image",
        },
      }],
    });
    const snapshot = engine.snapshot();
    engine.apply({ id: "remove-image", operations: [{ kind: "image_remove", id: "temporary-image" }] });
    expect(engine.objects.images).toHaveLength(0);

    const restored = await restoreSpreadsheet(snapshot);
    expect(restored.objects.images).toHaveLength(1);
    const [current, checkpoint] = await Promise.all([
      engine.export().then(openWithExcel),
      restored.export().then(openWithExcel),
    ]);
    expect(current.getWorksheet("Datos")?.getImages()).toHaveLength(0);
    expect(checkpoint.getWorksheet("Datos")?.getImages()).toHaveLength(1);
    await expect(restoreSpreadsheet(new Uint8Array([0, 1, 2]))).rejects.toThrow();
  });

  it("converges on volatile formulas and recalculates them when the shared context changes", async () => {
    const bytes = await workbookFixture();
    const [left, right] = await Promise.all([openSpreadsheet(bytes), openSpreadsheet(bytes)]);
    const summary = sheetNamed(left.sheets, "Resumen");
    expect(right.sheets).toEqual(left.sheets);
    const addresses = Array.from({ length: 4 }, (_, row) => left.address(summary.id, row + 4, 0));
    const expressions = ["=NOW()", "=TODAY()", "=RAND()", "=RANDBETWEEN(1,1000000)"];
    const initialContext = { timestamp: Date.UTC(2026, 10, 12, 12, 0, 0), seed: 12345, timeZone: "UTC" };
    const initial: WorkbookTransaction = {
      id: "volatile-formulas",
      calculationContext: initialContext,
      operations: addresses.map((address, index) => ({ kind: "cell", address, input: expressions[index] })),
    };
    left.apply(initial);
    right.apply(initial);
    await Promise.all([left.calculate(), right.calculate()]);

    const readValues = (engine: SpreadsheetEngine): number[] => addresses.map((address) => {
      const { value } = engine.getCell(address);
      if (typeof value !== "number") throw new Error(`Expected a numeric formula result, got ${String(value)}`);
      return value;
    });
    const first = readValues(left);
    expect(readValues(right)).toEqual(first);
    expect(first[0]).toBeCloseTo(initialContext.timestamp / 86_400_000 + 25_569, 8);
    expect(first[1]).toBe(Math.floor(first[0]));
    expect(first[2]).toBeGreaterThanOrEqual(0);
    expect(first[2]).toBeLessThan(1);
    expect(Number.isInteger(first[3])).toBe(true);
    expect(first[3]).toBeGreaterThanOrEqual(1);
    expect(first[3]).toBeLessThanOrEqual(1_000_000);

    const nextContext = { ...initialContext, timestamp: initialContext.timestamp + 86_400_000, seed: 54321 };
    const next: WorkbookTransaction = {
      id: "new-volatile-context",
      calculationContext: nextContext,
      operations: [{ kind: "cell", address: left.address(summary.id, 4, 1), input: "context updated" }],
    };
    left.apply(next);
    right.apply(next);
    await Promise.all([left.calculate(), right.calculate()]);
    const updated = readValues(left);
    expect(readValues(right)).toEqual(updated);
    expect(updated[0]).toBeCloseTo(first[0] + 1, 8);
    expect(updated[1]).toBe(first[1] + 1);
    expect(updated[2]).not.toBe(first[2]);
    expect(updated[3]).not.toBe(first[3]);
    for (const [index, address] of addresses.entries())
      expect(left.getCell(address).formula).toBe(expressions[index].slice(1));
  });
});
