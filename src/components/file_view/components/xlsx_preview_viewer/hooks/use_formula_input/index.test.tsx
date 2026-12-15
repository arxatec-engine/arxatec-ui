import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SpreadsheetFormulaBar } from "../../components/formula_bar";
import { SPREADSHEET_ADVANCED_LABELS } from "../../constants/advanced";
import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import {
  SpreadsheetAdvancedContext,
  type SpreadsheetAdvancedController,
} from "../../contexts/advanced";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type { WorkbookOperation } from "../../engine/domain/operations.js";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { SpreadsheetEdit } from "../../types/editing";
import type { SpreadsheetEditorController } from "../../types/interaction";
import { createSpreadsheetCellDraft } from "../../utilities/editor/draft";
import type { SpreadsheetProjection } from "../../utilities/editor/projection";

const selectionAt = (row: number): SpreadsheetSelection => ({
  anchor: { row, column: 0 },
  focus: { row, column: 0 },
});

const sheet = (
  name: string,
  values: Record<string, number>,
): SpreadsheetSheet => ({
  id: "data",
  name,
  rowCount: 4,
  columnCount: 2,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: {},
  columns: {},
  merges: [],
  cells: Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      { value, text: String(value), style: {} },
    ]),
  ),
});

const projection = (): SpreadsheetProjection => ({
  identities: [
    {
      id: "data",
      name: "Datos",
      state: "visible",
      rows: ["r1", "r2", "r3", "r4"],
      columns: ["a", "b"],
      nextRow: 4,
      nextColumn: 2,
      rowCount: 4,
      columnCount: 2,
      defaultRowHeight: 20,
      defaultColumnWidth: 80,
      merges: [],
    },
  ],
  workbook: {
    basic: false,
    sheets: [sheet("Datos", { "1:0": 12, "1:1": 5, "2:0": 99 })],
  },
  objects: { charts: [], images: [], pivots: [] },
  protectedRanges: [],
});

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
};

function setup(
  applyAsync?: (
    edit: SpreadsheetEdit,
    operation: WorkbookOperation,
  ) => Promise<boolean>,
  retainDraft = false,
  canEdit?: () => boolean,
) {
  let current = projection();
  const apply = vi.fn(() => true);
  const fallbackApply = vi.fn(() => true);
  const reportError = vi.fn();
  const registerDraft = vi.fn();
  const beginCell = vi.fn((sheet: string, row: number, column: number) =>
    createSpreadsheetCellDraft({
      projection: () => current,
      sheet,
      row,
      column,
      apply,
      applyAsync,
      reportError,
      canEdit,
    }),
  );
  const controller: SpreadsheetEditorController = {
    beginCell,
    apply: fallbackApply,
    registerDraft,
    retainDraft,
    labels: SPREADSHEET_EDITOR_LABELS,
  };
  const view = (selectedRow: number) => {
    const advanced: SpreadsheetAdvancedController = {
      ...current,
      readOnly: false,
      labels: SPREADSHEET_ADVANCED_LABELS,
      media: {},
      peers: [],
      apply: vi.fn(async () => true),
      address: vi.fn(() => ({ sheetId: "data", rowId: "r2", columnId: "a" })),
      reportError,
    };
    return (
      <SpreadsheetEditingContext.Provider value={controller}>
        <SpreadsheetAdvancedContext.Provider value={advanced}>
          <SpreadsheetFormulaBar
            sheet={current.workbook.sheets[0]}
            selection={selectionAt(selectedRow)}
          />
        </SpreadsheetAdvancedContext.Provider>
      </SpreadsheetEditingContext.Provider>
    );
  };
  const rendered = render(view(1));
  return {
    apply,
    fallbackApply,
    reportError,
    beginCell,
    registerDraft,
    rendered,
    current: () => current,
    update: (next: SpreadsheetProjection, selectedRow: number) => {
      current = next;
      rendered.rerender(view(selectedRow));
    },
  };
}

describe("formula bar cell drafts", () => {
  it("keeps locally typed text when the selected cell receives a remote value", () => {
    const harness = setup();
    const input = screen.getByRole("textbox", { name: "Formula" });
    expect(input).toHaveValue("12");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "=B2+7" } });
    const old = harness.current();
    harness.update(
      {
        ...old,
        workbook: {
          ...old.workbook,
          sheets: [sheet("Datos", { "1:0": 87, "1:1": 5 })],
        },
      },
      1,
    );

    expect(input).toHaveValue("=B2+7");
    expect(harness.beginCell).toHaveBeenCalledOnce();
    expect(harness.beginCell).toHaveBeenCalledWith("Datos", 1, 0);
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(harness.apply).toHaveBeenCalledOnce();
    expect(harness.apply).toHaveBeenCalledWith(
      { kind: "cell", sheet: "Datos", row: 1, column: 0, input: "=B2+7" },
      expect.objectContaining({
        address: { sheetId: "data", rowId: "r2", columnId: "a" },
      }),
    );
    expect(harness.fallbackApply).not.toHaveBeenCalled();
  });

  it("commits the original draft at A3 after a remote insertion and sheet rename", () => {
    const harness = setup();
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "=B2+1" } });
    const old = harness.current();
    const data = old.identities[0];
    harness.update(
      {
        ...old,
        identities: [
          {
            ...data,
            name: "Ventas",
            rows: ["r1", "remote-row", ...data.rows.slice(1)],
          },
        ],
        workbook: {
          ...old.workbook,
          sheets: [sheet("Ventas", { "1:0": 88, "2:0": 12, "2:1": 5 })],
        },
      },
      2,
    );

    expect(screen.getByText("A3")).toBeInTheDocument();
    expect(input).toHaveValue("=B2+1");
    expect(harness.beginCell).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(harness.apply).toHaveBeenCalledWith(
      { kind: "cell", sheet: "Ventas", row: 2, column: 0, input: "=B2+1" },
      expect.objectContaining({
        address: { sheetId: "data", rowId: "r2", columnId: "a" },
        references: [
          expect.objectContaining({
            token: "B2",
            range: expect.objectContaining({
              anchor: {
                startRowId: "r2",
                endRowId: "r2",
                startColumnId: "b",
                endColumnId: "b",
              },
            }),
          }),
        ],
      }),
    );
    expect(harness.fallbackApply).not.toHaveBeenCalled();
    expect(harness.reportError).not.toHaveBeenCalled();
  });

  it("retains uncommitted text and rejects a deleted target", () => {
    const harness = setup();
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "Unsent value" } });
    const old = harness.current();
    const data = old.identities[0];
    harness.update(
      {
        ...old,
        identities: [{ ...data, rows: data.rows.filter((id) => id !== "r2") }],
        workbook: { ...old.workbook, sheets: [sheet("Datos", { "1:0": 99 })] },
      },
      1,
    );

    expect(input).toHaveValue("Unsent value");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(harness.reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "SPREADSHEET_CELL_MISSING" }),
    );
    expect(harness.apply).not.toHaveBeenCalled();
    expect(harness.fallbackApply).not.toHaveBeenCalled();
    expect(input).toHaveValue("Unsent value");
  });

  it("retains an asynchronously rejected draft and retries it on the same cell", async () => {
    const first = deferred<boolean>();
    const second = deferred<boolean>();
    const applyAsync = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const harness = setup(applyAsync);
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "=B2+7" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(applyAsync).toHaveBeenCalledOnce();
    expect(harness.registerDraft).toHaveBeenLastCalledWith(
      expect.any(Function),
      true,
    );

    await act(async () => {
      first.reject(new Error("SPREADSHEET_CELL_MISSING"));
    });
    expect(input).toHaveValue("=B2+7");
    expect(harness.registerDraft).toHaveBeenLastCalledWith(
      expect.any(Function),
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(applyAsync).toHaveBeenCalledTimes(2);
    expect(applyAsync).toHaveBeenNthCalledWith(
      2,
      { kind: "cell", sheet: "Datos", row: 1, column: 0, input: "=B2+7" },
      expect.objectContaining({
        address: { sheetId: "data", rowId: "r2", columnId: "a" },
      }),
    );
    await act(async () => {
      second.resolve(true);
    });
    expect(harness.registerDraft).toHaveBeenLastCalledWith(null, false);
    expect(harness.apply).not.toHaveBeenCalled();
    expect(harness.fallbackApply).not.toHaveBeenCalled();
  });

  it("does not clear newer formula text while an older value is being accepted", async () => {
    const first = deferred<boolean>();
    const second = deferred<boolean>();
    const applyAsync = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const harness = setup(applyAsync);
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "=B2+1" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    fireEvent.change(input, { target: { value: "=B2+2" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(applyAsync).toHaveBeenCalledOnce();

    await act(async () => {
      first.resolve(true);
    });
    expect(input).toHaveValue("=B2+2");
    expect(harness.registerDraft).toHaveBeenLastCalledWith(
      expect.any(Function),
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(applyAsync).toHaveBeenCalledTimes(2);
    expect(applyAsync).toHaveBeenNthCalledWith(
      2,
      { kind: "cell", sheet: "Datos", row: 1, column: 0, input: "=B2+2" },
      expect.objectContaining({
        address: { sheetId: "data", rowId: "r2", columnId: "a" },
      }),
    );
    await act(async () => {
      second.resolve(true);
    });
    expect(harness.registerDraft).toHaveBeenLastCalledWith(null, false);
  });

  it("keeps a return to the original value dirty once the preceding formula is accepted", async () => {
    const first = deferred<boolean>();
    const second = deferred<boolean>();
    const applyAsync = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const harness = setup(applyAsync);
    const input = screen.getByRole("textbox", { name: "Formula" });
    expect(input).toHaveValue("12");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "13" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    fireEvent.change(input, { target: { value: "12" } });

    await act(async () => {
      first.resolve(true);
    });
    const old = harness.current();
    harness.update(
      {
        ...old,
        workbook: {
          ...old.workbook,
          sheets: [sheet("Datos", { "1:0": 13, "1:1": 5 })],
        },
      },
      1,
    );
    expect(input).toHaveValue("12");
    expect(harness.registerDraft).toHaveBeenLastCalledWith(
      expect.any(Function),
      true,
    );

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(applyAsync).toHaveBeenCalledTimes(2);
    expect(applyAsync).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ input: "13" }),
      expect.objectContaining({
        address: { sheetId: "data", rowId: "r2", columnId: "a" },
      }),
    );
    expect(applyAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ input: "12" }),
      expect.objectContaining({
        address: { sheetId: "data", rowId: "r2", columnId: "a" },
      }),
    );
    await act(async () => {
      second.resolve(true);
    });
    expect(harness.registerDraft).toHaveBeenLastCalledWith(null, false);
  });

  it("clears a reverted draft when the preceding local commit resolves false", async () => {
    const pending = deferred<boolean>();
    const applyAsync = vi.fn(() => pending.promise);
    const harness = setup(applyAsync);
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "13" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    fireEvent.change(input, { target: { value: "12" } });
    expect(harness.registerDraft).toHaveBeenLastCalledWith(
      expect.any(Function),
      true,
    );

    await act(async () => {
      pending.resolve(false);
    });
    expect(input).toHaveValue("12");
    expect(harness.registerDraft).toHaveBeenLastCalledWith(null, false);
    expect(applyAsync).toHaveBeenCalledOnce();
  });

  it("resets to the new selection and anchors its next edit after a reverted commit resolves false", async () => {
    const pending = deferred<boolean>();
    const applyAsync = vi
      .fn()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(true);
    const harness = setup(applyAsync);
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "13" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    fireEvent.change(input, { target: { value: "12" } });
    harness.update(harness.current(), 2);
    expect(input).toHaveValue("12");

    await act(async () => {
      pending.resolve(false);
    });
    expect(input).toHaveValue("99");
    expect(harness.registerDraft).toHaveBeenLastCalledWith(null, false);
    fireEvent.change(input, { target: { value: "77" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    });
    expect(harness.beginCell).toHaveBeenLastCalledWith("Datos", 2, 0);
    expect(applyAsync).toHaveBeenNthCalledWith(
      2,
      { kind: "cell", sheet: "Datos", row: 2, column: 0, input: "77" },
      expect.objectContaining({
        address: { sheetId: "data", rowId: "r3", columnId: "a" },
      }),
    );
    expect(harness.registerDraft).toHaveBeenLastCalledWith(null, false);
  });

  it("retains a reverted draft on false when the target can no longer be edited", async () => {
    const pending = deferred<boolean>();
    const applyAsync = vi.fn(() => pending.promise);
    let editable = true;
    const canEdit = vi.fn(() => editable);
    const harness = setup(applyAsync, false, canEdit);
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "13" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    fireEvent.change(input, { target: { value: "12" } });
    editable = false;

    await act(async () => {
      pending.resolve(false);
    });
    expect(canEdit).toHaveBeenCalled();
    expect(input).toHaveValue("12");
    expect(harness.registerDraft).toHaveBeenLastCalledWith(
      expect.any(Function),
      true,
    );
  });

  it("retains a reverted draft when the local commit rejects with an uncertain result", async () => {
    const pending = deferred<boolean>();
    const applyAsync = vi.fn(() => pending.promise);
    const harness = setup(applyAsync);
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "13" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    fireEvent.change(input, { target: { value: "12" } });

    await act(async () => {
      pending.reject(new Error("WORKER_RESULT_UNKNOWN"));
    });
    expect(input).toHaveValue("12");
    expect(harness.registerDraft).toHaveBeenLastCalledWith(
      expect.any(Function),
      true,
    );
    expect(applyAsync).toHaveBeenCalledOnce();
  });

  it("keeps a registered dirty formula when the input actually unmounts", () => {
    const harness = setup(undefined, true);
    const input = screen.getByRole("textbox", { name: "Formula" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "=B2+9" } });
    const [commit, dirty, owner] = harness.registerDraft.mock.lastCall!;
    expect(dirty).toBe(true);
    expect(owner).toEqual(expect.any(Object));
    const registrations = harness.registerDraft.mock.calls.length;
    harness.rendered.unmount();
    expect(harness.registerDraft).toHaveBeenCalledTimes(registrations);
    expect(harness.registerDraft).toHaveBeenLastCalledWith(commit, true, owner);
    expect(commit()).toBe(true);
    expect(harness.apply).toHaveBeenCalledWith(
      { kind: "cell", sheet: "Datos", row: 1, column: 0, input: "=B2+9" },
      expect.objectContaining({
        address: { sheetId: "data", rowId: "r2", columnId: "a" },
      }),
    );
    expect(harness.registerDraft).toHaveBeenLastCalledWith(null, false, owner);
  });
});
