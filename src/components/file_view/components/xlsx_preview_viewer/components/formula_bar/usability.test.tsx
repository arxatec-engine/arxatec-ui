import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from "../../constants/grid";
import { SPREADSHEET_LABELS } from "../../constants/labels";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type {
  FileXlsxPreviewViewerLabels,
  SpreadsheetSheet,
  SpreadsheetWorkbook,
} from "../../types";
import type {
  SpreadsheetCellDraft,
  SpreadsheetEditorController,
} from "../../types/interaction";
import { SpreadsheetWorkspace } from "../workspace";

const sheet: SpreadsheetSheet = {
  id: "data",
  name: "Data",
  rowCount: 12,
  columnCount: 8,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: {},
  columns: {},
  merges: [],
  cells: {
    "1:1": { text: "destination", value: "destination", style: {} },
    "3:4": { text: "4", value: 4, style: {} },
    "4:4": { text: "5", value: 5, style: {} },
  },
};

// JSDOM lacks pointer events, pointer capture, and layout for the real grid.
class TestPointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  isPrimary: boolean;

  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
    this.pointerType = init.pointerType ?? "mouse";
    this.isPrimary = init.isPrimary ?? true;
  }
}

beforeEach(() => {
  vi.stubGlobal("PointerEvent", TestPointerEvent);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.slot === "scroll-area-viewport" ? 900 : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.slot === "scroll-area-viewport" ? 600 : 0;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup(options: {
  readOnly?: boolean;
  blocked?: boolean;
  legacy?: boolean;
  data?: SpreadsheetSheet;
  otherSheets?: SpreadsheetSheet[];
  labels?: Partial<FileXlsxPreviewViewerLabels>;
} = {}) {
  const apply = vi.fn<SpreadsheetEditorController["apply"]>(() => true);
  const applyAsync = vi.fn<NonNullable<SpreadsheetEditorController["applyAsync"]>>(
    async () => true,
  );
  const captureReference = vi.fn<NonNullable<SpreadsheetCellDraft["captureReference"]>>();
  const beginCell = vi.fn<NonNullable<SpreadsheetEditorController["beginCell"]>>(
    (sheetName, row, column) => ({
      id: `${sheetName}:${row}:${column}`,
      position: () => ({ sheet: sheetName, row, column }),
      captureReference,
      commit: (input) => apply({ kind: "cell", sheet: sheetName, row, column, input }),
      commitAsync: (input) =>
        applyAsync({ kind: "cell", sheet: sheetName, row, column, input }),
    }),
  );
  const controller: SpreadsheetEditorController = {
    labels: SPREADSHEET_EDITOR_LABELS,
    apply,
    applyAsync,
    beginCell: options.legacy ? undefined : beginCell,
    registerDraft: vi.fn(() => true),
    canRegisterDraft: () => !options.blocked,
  };
  const workbook: SpreadsheetWorkbook = {
    basic: false,
    sheets: [options.data ?? sheet, ...(options.otherSheets ?? [])],
  };
  render(
    <SpreadsheetEditingContext.Provider value={options.readOnly ? null : controller}>
      <div data-slot="file-xlsx-document-editor">
        <SpreadsheetWorkspace
          workbook={workbook}
          labels={{ ...SPREADSHEET_LABELS, ...options.labels }}
          onDownload={() => {}}
        />
      </div>
      <button>Outside</button>
    </SpreadsheetEditingContext.Provider>,
  );
  const grid = screen.getByRole("grid", { name: "Data" });
  configureGrid(grid);
  const input = screen.getByRole("textbox", { name: "Value or formula" }) as HTMLInputElement;
  return { grid, input, apply, applyAsync, beginCell, captureReference };
}

function configureGrid(grid: HTMLElement) {
  const viewport = grid.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
  if (!viewport) throw new Error("Spreadsheet viewport was not rendered");
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({
    x: 100, y: 100, left: 100, top: 100, right: 1000, bottom: 700,
    width: 900, height: 600, toJSON: () => ({}),
  });
  Object.defineProperties(grid, {
    setPointerCapture: { configurable: true, value: vi.fn() },
    hasPointerCapture: { configurable: true, value: vi.fn(() => true) },
    releasePointerCapture: { configurable: true, value: vi.fn() },
  });
  Object.defineProperty(viewport, "scrollBy", { configurable: true, value: vi.fn() });
}

function pointerAt(grid: HTMLElement, type: "pointerDown" | "pointerMove" | "pointerUp", row: number, column: number) {
  const cell = grid.querySelector<HTMLElement>(`[data-cell][data-row="${row}"][data-column="${column}"]`);
  if (!cell) throw new Error(`Cell ${row}:${column} was not rendered`);
  const options = {
    button: 0,
    buttons: type === "pointerUp" ? 0 : 1,
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
    clientX: 100 + ROW_HEADER_WIDTH + column * sheet.defaultColumnWidth + 10,
    clientY: 100 + HEADER_HEIGHT + row * sheet.defaultRowHeight + 10,
  };
  fireEvent[type](type === "pointerDown" ? cell : grid, options);
}

function selectCells(grid: HTMLElement, row: number, column: number, endRow = row, endColumn = column) {
  pointerAt(grid, "pointerDown", row, column);
  if (row !== endRow || column !== endColumn)
    pointerAt(grid, "pointerMove", endRow, endColumn);
  pointerAt(grid, "pointerUp", endRow, endColumn);
}

function pressEnter(input: HTMLInputElement) {
  const allowed = fireEvent.keyDown(input, { key: "Enter", code: "Enter", charCode: 13 });
  // JSDOM does not perform a browser's implicit form submission on Enter.
  if (allowed && input.form) fireEvent.submit(input.form);
}

describe("formula bar usability", () => {
  it.each([
    { start: 3, end: 4, value: "4" },
    { start: 4, end: 3, value: "5" },
  ])("shows the anchor cell when a selection extends from row $start to $end", ({ start, end, value }) => {
    const { grid, input } = setup();
    selectCells(grid, start, 4, end, 4);

    expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("E4:E5");
    expect(input).toHaveValue(value);
  });

  it("starts a typed formula in the same anchor cell shown by the formula bar", () => {
    const { grid, input, beginCell, apply, applyAsync } = setup();
    selectCells(grid, 3, 4, 4, 4);
    expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("E4:E5");
    expect(input).toHaveValue("4");
    beginCell.mockClear();

    fireEvent.keyDown(grid, { key: "=" });

    const cellInput = screen.getByRole("textbox", { name: "Edit cell" });
    expect(cellInput).toHaveValue("=");
    expect(cellInput).toHaveFocus();
    expect(cellInput.closest('[data-slot="spreadsheet-editing-cell"]')).toHaveStyle({
      top: "88px",
      left: "368px",
    });
    expect(beginCell).toHaveBeenCalledExactlyOnceWith("Data", 3, 4);
    expect(beginCell).not.toHaveBeenCalledWith("Data", 4, 4);
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("prepares, announces and selects an empty result without applying until Enter", async () => {
    const { grid, input, apply, applyAsync, beginCell } = setup();
    selectCells(grid, 3, 4, 4, 4);

    fireEvent.click(screen.getByRole("button", { name: /auto\s?sum/i }));

    expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("E6");
    expect(grid.querySelector('[data-cell="E6"]')).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveValue("=SUM(E4:E5)");
    expect(input).toHaveFocus();
    const announcements = screen.getAllByRole("status")
      .filter((node) => node.getAttribute("aria-live") === "polite")
      .map((node) => node.textContent)
      .join(" ");
    expect(announcements).toMatch(/SUM/i);
    expect(announcements).toMatch(/E6/);
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();

    pressEnter(input);
    await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
      kind: "cell", sheet: "Data", row: 5, column: 4, input: "=SUM(E4:E5)",
    }));
    expect(beginCell).toHaveBeenCalledWith("Data", 5, 4);
    expect(apply).not.toHaveBeenCalled();
  });

  it("accepts a keyboard-extended selection and focuses the result draft", () => {
    const { grid, input, apply, applyAsync } = setup();
    selectCells(grid, 3, 4);
    fireEvent.keyDown(grid, { key: "ArrowDown", shiftKey: true });
    expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("E4:E5");

    fireEvent.click(screen.getByRole("button", { name: /auto\s?sum/i }));

    expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("E6");
    expect(input).toHaveValue("=SUM(E4:E5)");
    expect(input).toHaveFocus();
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("skips filled and merged result cells in the live grid", () => {
    const data: SpreadsheetSheet = {
      ...sheet,
      cells: {
        ...sheet.cells,
        "5:4": { text: "Keep", value: "Keep", style: {} },
      },
      merges: [{ startRow: 6, endRow: 7, startColumn: 4, endColumn: 5 }],
    };
    const before = structuredClone(data);
    const { grid, input, apply, applyAsync } = setup({ data });
    selectCells(grid, 3, 4, 4, 4);

    fireEvent.click(screen.getByRole("button", { name: /auto\s?sum/i }));

    expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("E9");
    expect(input).toHaveValue("=SUM(E4:E5)");
    expect(data).toEqual(before);
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("uses supplied labels for the AutoSum control and result announcement", () => {
    const { grid } = setup({
      labels: { autoSum: "Autosuma", formulaResult: "Celda de resultado" },
    });
    selectCells(grid, 3, 4, 4, 4);

    fireEvent.click(screen.getByRole("button", { name: "Autosuma" }));

    const announcements = screen.getAllByRole("status")
      .filter((node) => node.getAttribute("aria-live") === "polite")
      .map((node) => node.textContent)
      .join(" ");
    expect(announcements).toContain("Celda de resultado");
    expect(announcements).toContain("E6");
  });

  it("lists the common functions and uses translated function help", () => {
    const { grid, input, apply, applyAsync } = setup({
      labels: {
        insertFunction: "Insertar función",
        formulaResult: "Celda de resultado",
        formulaHelp: "Elige un rango",
      },
    });
    selectCells(grid, 5, 5);

    fireEvent.click(screen.getByRole("button", { name: "Insertar función" }));
    for (const name of ["SUM", "AVERAGE", "MIN", "MAX", "COUNT"])
      expect(screen.getByRole("button", { name: new RegExp(`^${name}(\\s|$)`, "i") })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /^SUM(\s|$)/i }));

    expect(input).toHaveValue("=SUM(");
    expect(input).toHaveFocus();
    const announcement = screen.getByRole("status");
    expect(announcement).toHaveAttribute("aria-live", "polite");
    expect(announcement).toHaveTextContent("Celda de resultado: F6");
    expect(announcement).toHaveTextContent("SUM");
    expect(announcement).toHaveTextContent("Elige un rango");
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it.each(["SUM", "AVERAGE", "MIN", "MAX", "COUNT"])(
    "prepares %s in the current cell, keeps it on blur and applies only on Enter",
    async (name) => {
      const { grid, input, apply, applyAsync, beginCell } = setup();
      selectCells(grid, 5, 5);
      fireEvent.click(screen.getByRole("button", { name: "Insert function" }));
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}(\\s|$)`, "i") }));

      expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("F6");
      expect(input).toHaveValue(`=${name}(`);
      expect(input).toHaveFocus();
      act(() => screen.getByRole("button", { name: "Outside" }).focus());
      expect(input).toHaveValue(`=${name}(`);
      expect(apply).not.toHaveBeenCalled();
      expect(applyAsync).not.toHaveBeenCalled();

      act(() => input.focus());
      fireEvent.change(input, { target: { value: `=${name}(E4:E5)` } });
      pressEnter(input);
      await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
        kind: "cell", sheet: "Data", row: 5, column: 5, input: `=${name}(E4:E5)`,
      }));
      expect(beginCell).toHaveBeenCalledWith("Data", 5, 5);
      expect(apply).not.toHaveBeenCalled();
    },
  );

  it("does not apply a prepared AutoSum merely because focus leaves the formula bar", () => {
    const { grid, input, apply, applyAsync } = setup();
    selectCells(grid, 3, 4, 4, 4);
    fireEvent.click(screen.getByRole("button", { name: /auto\s?sum/i }));

    act(() => screen.getByRole("button", { name: "Outside" }).focus());

    expect(input).toHaveValue("=SUM(E4:E5)");
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("cancels AutoSum with Escape without mutating the workbook", () => {
    const data = structuredClone(sheet);
    const before = structuredClone(data);
    const { grid, input, apply, applyAsync } = setup({ data });
    selectCells(grid, 3, 4, 4, 4);
    fireEvent.click(screen.getByRole("button", { name: /auto\s?sum/i }));

    fireEvent.keyDown(input, { key: "Escape" });

    expect(input).toHaveValue("");
    expect(grid).toHaveFocus();
    expect(data).toEqual(before);
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("completes a bare function before picking a range and commits to the original cell", async () => {
    const { grid, input, apply, applyAsync, captureReference } = setup();
    selectCells(grid, 1, 1);
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "=SUM" } });
    input.setSelectionRange(4, 4);

    selectCells(grid, 3, 4, 4, 4);

    expect(input).toHaveValue("=SUM(E4:E5");
    expect(input).toHaveFocus();
    expect(captureReference).toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: `${input.value})` } });
    pressEnter(input);
    await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
      kind: "cell", sheet: "Data", row: 1, column: 1, input: "=SUM(E4:E5)",
    }));
  });

  it.each([
    { legacy: false, controller: "beginCell" },
    { legacy: true, controller: "legacy" },
  ])("qualifies references picked on another sheet and keeps the Data destination ($controller)", async ({ legacy }) => {
    const otherSheet: SpreadsheetSheet = {
      ...sheet,
      id: "sales",
      name: "Sales Q4",
      cells: {
        "3:4": { text: "4", value: 4, style: {} },
        "4:4": { text: "5", value: 5, style: {} },
      },
    };
    const { grid, input, apply, applyAsync, beginCell } = setup({
      legacy,
      otherSheets: [otherSheet],
    });
    selectCells(grid, 1, 1);
    fireEvent.click(screen.getByRole("button", { name: "Insert function" }));
    fireEvent.click(screen.getByRole("button", { name: /^SUM(\s|$)/i }));
    expect(input).toHaveValue("=SUM(");
    expect(input).toHaveFocus();

    const tab = screen.getByRole("tab", { name: "Sales Q4" });
    act(() => tab.focus());
    fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
    const otherGrid = screen.getByRole("grid", { name: "Sales Q4" });
    configureGrid(otherGrid);
    expect(input).toHaveValue("=SUM(");
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();

    act(() => input.focus());
    input.setSelectionRange(input.value.length, input.value.length);
    selectCells(otherGrid, 3, 4, 4, 4);
    expect(input).toHaveValue("=SUM('Sales Q4'!E4:E5");
    expect(input).toHaveFocus();
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: `${input.value})` } });
    pressEnter(input);
    await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
      kind: "cell",
      sheet: "Data",
      row: 1,
      column: 1,
      input: "=SUM('Sales Q4'!E4:E5)",
    }));
    if (legacy) expect(beginCell).not.toHaveBeenCalled();
    else expect(beginCell).toHaveBeenCalledWith("Data", 1, 1);
    expect(apply).not.toHaveBeenCalled();
  });

  it("keeps the Data draft actionable when the visible sheet has the same formula", async () => {
    const otherSheet: SpreadsheetSheet = {
      ...sheet,
      id: "sales",
      name: "Sales Q4",
      cells: { "0:0": { text: "3", value: 3, formula: "1+2", style: {} } },
    };
    const { grid, input, apply, applyAsync } = setup({ otherSheets: [otherSheet] });
    selectCells(grid, 1, 1);
    fireEvent.click(screen.getByRole("button", { name: "Insert function" }));
    fireEvent.click(screen.getByRole("button", { name: /^SUM(\s|$)/i }));
    fireEvent.change(input, { target: { value: "=1+2" } });

    const tab = screen.getByRole("tab", { name: "Sales Q4" });
    act(() => tab.focus());
    fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
    const otherGrid = screen.getByRole("grid", { name: "Sales Q4" });
    expect(otherGrid.querySelector('[data-cell="A1"]')).toHaveTextContent("3");
    expect(input).toHaveValue("=1+2");
    expect(screen.getByRole("status")).toHaveTextContent("Result cell: Data!B2");
    expect(screen.getByRole("button", { name: "Cancel cell edit" })).toBeEnabled();
    const confirm = screen.getByRole("button", { name: "Confirm cell edit" });
    expect(confirm).toBeEnabled();
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();

    fireEvent.click(confirm);
    await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
      kind: "cell", sheet: "Data", row: 1, column: 1, input: "=1+2",
    }));
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not submit a bare function when the formula input loses focus", () => {
    const { grid, input, apply, applyAsync } = setup();
    selectCells(grid, 1, 1);
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "=SUM" } });

    act(() => screen.getByRole("button", { name: "Outside" }).focus());

    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("warns and blocks a direct circular range containing the formula's own cell", () => {
    const { grid, input, apply, applyAsync } = setup({
      labels: { circularReference: "Referencia circular" },
    });
    selectCells(grid, 1, 1);
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "=SUM(" } });
    input.setSelectionRange(5, 5);

    selectCells(grid, 0, 1, 1, 1);
    expect(screen.getByRole("alert")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("Referencia circular");
    pressEnter(input);
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it.each(["=SUM(B2)", "=SUM(B1:B2)"])(
    "blocks a directly typed circular formula: %s",
    (formula) => {
      const { grid, input, apply, applyAsync } = setup();
      selectCells(grid, 1, 1);
      act(() => input.focus());
      fireEvent.change(input, { target: { value: formula } });

      pressEnter(input);

      expect(screen.getByRole("alert")).toBeVisible();
      expect(apply).not.toHaveBeenCalled();
      expect(applyAsync).not.toHaveBeenCalled();
    },
  );

  it("still accepts a directly typed range that excludes the result cell", async () => {
    const { grid, input, applyAsync } = setup();
    selectCells(grid, 1, 1);
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "=SUM(E4:E5)" } });

    pressEnter(input);

    await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
      kind: "cell", sheet: "Data", row: 1, column: 1, input: "=SUM(E4:E5)",
    }));
  });

  it.each([{ readOnly: true }, { blocked: true }])(
    "does not start AutoSum without editing ownership: %o",
    (options) => {
      const { grid, input, apply, applyAsync } = setup(options);
      selectCells(grid, 3, 4, 4, 4);
      const button = screen.queryByRole("button", { name: /auto\s?sum/i });
      if (button) {
        expect(button).toBeDisabled();
        fireEvent.click(button);
      }
      const functions = screen.queryByRole("button", { name: "Insert function" });
      if (functions) expect(functions).toBeDisabled();
      expect(input).toHaveAttribute("readonly");
      expect(input).toHaveValue("4");
      expect(apply).not.toHaveBeenCalled();
      expect(applyAsync).not.toHaveBeenCalled();
    },
  );

  it("does not replace an existing formula draft when AutoSum is requested", () => {
    const { grid, input, apply, applyAsync } = setup();
    selectCells(grid, 1, 1);
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "=1+2" } });

    const button = screen.queryByRole("button", { name: /auto\s?sum/i });
    if (button) fireEvent.click(button);

    expect(input).toHaveValue("=1+2");
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("does not replace an existing formula draft when a function is requested", () => {
    const { grid, input, apply, applyAsync } = setup();
    selectCells(grid, 1, 1);
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "=1+2" } });

    const functions = screen.queryByRole("button", { name: "Insert function" });
    if (functions) {
      fireEvent.click(functions);
      const sum = screen.queryByRole("button", { name: /^SUM(\s|$)/i });
      if (sum) fireEvent.click(sum);
    }

    expect(input).toHaveValue("=1+2");
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("keeps focus in the formula input after Radix closes the function picker", async () => {
    // The shared test setup mocks popovers, so load the real Radix-backed bar here.
    vi.resetModules();
    vi.doUnmock("@/components/popover");
    const { SpreadsheetFormulaBar } = await import(".");
    const { SpreadsheetEditingContext: EditingContext } = await import("../../contexts/editing");
    const apply = vi.fn<SpreadsheetEditorController["apply"]>(() => true);
    const applyAsync = vi.fn<NonNullable<SpreadsheetEditorController["applyAsync"]>>(
      async () => true,
    );
    const controller: SpreadsheetEditorController = {
      labels: SPREADSHEET_EDITOR_LABELS,
      apply,
      applyAsync,
      registerDraft: vi.fn(() => true),
    };
    const point = { row: 5, column: 5 };
    const view = render(
      <EditingContext.Provider value={controller}>
        <SpreadsheetFormulaBar
          sheet={sheet}
          selection={{ anchor: point, focus: point }}
        />
      </EditingContext.Provider>,
    );

    try {
      const input = screen.getByRole("textbox", { name: "Value or formula" });
      const trigger = screen.getByRole("button", { name: "Insert function" });
      fireEvent.click(trigger);
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(within(dialog).getByRole("button", { name: /^SUM(\s|$)/i }));
      expect(input).toHaveValue("=SUM(");
      expect(input).toHaveFocus();

      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });

      expect(dialog).not.toBeInTheDocument();
      expect(input).toHaveFocus();
      expect(trigger).not.toHaveFocus();
      expect(screen.getByRole("status")).toHaveTextContent("Result cell: F6");
      expect(screen.getByRole("button", { name: "Cancel cell edit" })).toBeEnabled();
      expect(apply).not.toHaveBeenCalled();
      expect(applyAsync).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      vi.resetModules();
    }
  });
});
