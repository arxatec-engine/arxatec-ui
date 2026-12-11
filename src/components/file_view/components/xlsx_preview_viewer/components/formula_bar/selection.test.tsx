import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from "../../constants/grid";
import { SPREADSHEET_LABELS } from "../../constants/labels";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type { SpreadsheetSheet, SpreadsheetWorkbook } from "../../types";
import type {
  SpreadsheetCellDraft,
  SpreadsheetEditorController,
} from "../../types/interaction";
import { SpreadsheetWorkspace } from "../workspace";

const sheet: SpreadsheetSheet = {
  id: "data",
  name: "Data",
  rowCount: 8,
  columnCount: 8,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: {},
  columns: {},
  merges: [],
  cells: {
    "1:1": { text: "destination", style: {} },
    "3:4": { text: "4", value: 4, style: {} },
    "4:4": { text: "5", value: 5, style: {} },
  },
};
const workbook: SpreadsheetWorkbook = { basic: false, sheets: [sheet] };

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

function setup(readOnly = false) {
  const apply = vi.fn<SpreadsheetEditorController["apply"]>(() => true);
  const applyAsync = vi.fn<NonNullable<SpreadsheetEditorController["applyAsync"]>>(
    async () => true,
  );
  const captureReference = vi.fn<NonNullable<SpreadsheetCellDraft["captureReference"]>>();
  const updateInput = vi.fn<NonNullable<SpreadsheetCellDraft["updateInput"]>>();
  const beginCell = vi.fn<NonNullable<SpreadsheetEditorController["beginCell"]>>(
    (sheetName, row, column) => ({
      id: `${sheetName}:${row}:${column}`,
      position: () => ({ sheet: sheetName, row, column }),
      captureReference,
      updateInput,
      commit: (input) => apply({ kind: "cell", sheet: sheetName, row, column, input }),
      commitAsync: (input) =>
        applyAsync({ kind: "cell", sheet: sheetName, row, column, input }),
    }),
  );
  const controller: SpreadsheetEditorController = {
    labels: SPREADSHEET_EDITOR_LABELS,
    apply,
    applyAsync,
    beginCell,
    registerDraft: vi.fn(() => true),
  };
  render(
    <SpreadsheetEditingContext.Provider value={readOnly ? null : controller}>
      <div data-slot="file-xlsx-document-editor">
        <SpreadsheetWorkspace
          workbook={workbook}
          labels={SPREADSHEET_LABELS}
          onDownload={() => {}}
        />
      </div>
    </SpreadsheetEditingContext.Provider>,
  );
  const grid = screen.getByRole("grid", { name: "Data" });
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
  const input = screen.getByRole("textbox", { name: "Value or formula" }) as HTMLInputElement;
  return { grid, input, apply, applyAsync, beginCell, captureReference, updateInput };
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
  // The grid captures the pointer on down, so subsequent events target it.
  fireEvent[type](type === "pointerDown" ? cell : grid, options);
}

function clickCell(grid: HTMLElement, row: number, column: number) {
  pointerAt(grid, "pointerDown", row, column);
  pointerAt(grid, "pointerUp", row, column);
}

function startFormula(grid: HTMLElement, input: HTMLInputElement, value: string) {
  clickCell(grid, 1, 1);
  expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("B2");
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
  input.setSelectionRange(value.length, value.length);
}

function append(input: HTMLInputElement | HTMLTextAreaElement, text: string) {
  expect(input).toHaveFocus();
  const value = input.value + text;
  fireEvent.change(input, { target: { value } });
  input.setSelectionRange(value.length, value.length);
}

function pressEnter(input: HTMLInputElement) {
  const allowed = fireEvent.keyDown(input, { key: "Enter", code: "Enter", charCode: 13 });
  // JSDOM does not perform a browser's implicit form submission on Enter.
  if (allowed && input.form) fireEvent.submit(input.form);
}

describe("formula bar grid selection", () => {
  it("inserts successive cell references without submitting the draft", () => {
    const { grid, input, apply, applyAsync, captureReference, updateInput } = setup();
    startFormula(grid, input, "=");
    clickCell(grid, 3, 4);
    expect(input).toHaveValue("=E4");
    expect(captureReference).toHaveBeenCalledWith("=E4", 1, 3);
    expect(updateInput).toHaveBeenCalledWith("=E4", { start: 1, end: 1 });
    expect(updateInput.mock.invocationCallOrder.at(-1))
      .toBeLessThan(captureReference.mock.invocationCallOrder.at(-1)!);
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
    append(input, "+");
    expect(updateInput).toHaveBeenCalledWith("=E4+", undefined);
    clickCell(grid, 4, 4);
    expect(input).toHaveValue("=E4+E5");
    expect(captureReference).toHaveBeenCalledWith("=E4+E5", 4, 6);
    expect(input).toHaveFocus();
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it.each(["+", "-", "*", "/"])(
    "inserts a reference at the selection after %s and preserves the suffix",
    (operator) => {
      const { grid, input, apply, applyAsync } = setup();
      startFormula(grid, input, `=1${operator}2*3`);
      input.setSelectionRange(3, 4);
      clickCell(grid, 3, 4);
      expect(input).toHaveValue(`=1${operator}E4*3`);
      expect(input).toHaveFocus();
      expect(input.selectionStart).toBe(5);
      expect(input.selectionEnd).toBe(5);
      expect(apply).not.toHaveBeenCalled();
      expect(applyAsync).not.toHaveBeenCalled();
    },
  );

  it("edits a formula directly in the original cell and commits it once", async () => {
    const { grid, apply, applyAsync, captureReference, updateInput } = setup();
    clickCell(grid, 1, 1);
    fireEvent.keyDown(grid, { key: "=" });
    const cellInput = screen.getByRole("textbox", { name: "Edit cell" }) as HTMLTextAreaElement;
    expect(cellInput).toHaveFocus();
    expect(cellInput).toHaveValue("=");
    clickCell(grid, 3, 4);
    expect(cellInput).toHaveValue("=E4");
    expect(captureReference).toHaveBeenCalledWith("=E4", 1, 3);
    expect(updateInput).toHaveBeenCalledWith("=E4", { start: 1, end: 1 });
    expect(updateInput.mock.invocationCallOrder.at(-1))
      .toBeLessThan(captureReference.mock.invocationCallOrder.at(-1)!);
    expect(applyAsync).not.toHaveBeenCalled();
    append(cellInput, "+");
    expect(updateInput).toHaveBeenCalledWith("=E4+", undefined);
    clickCell(grid, 4, 4);
    expect(cellInput).toHaveValue("=E4+E5");
    expect(captureReference).toHaveBeenCalledWith("=E4+E5", 4, 6);
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
    fireEvent.keyDown(cellInput, { key: "Enter" });
    await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
      kind: "cell", sheet: "Data", row: 1, column: 1, input: "=E4+E5",
    }));
    expect(apply).not.toHaveBeenCalled();
  });

  it.each([
    { editor: "bar", start: 1, end: 4, next: "=E5" },
    { editor: "cell", start: 3, end: 6, next: "=E4" },
  ])(
    "forwards the native beforeinput deletion span from the $editor",
    ({ editor, start, end, next }) => {
      const { grid, input, updateInput, apply, applyAsync } = setup();
      let target: HTMLInputElement | HTMLTextAreaElement = input;
      if (editor === "bar") {
        startFormula(grid, input, "=E4+E5");
      } else {
        clickCell(grid, 1, 1);
        fireEvent.keyDown(grid, { key: "=" });
        target = screen.getByRole("textbox", { name: "Edit cell" }) as HTMLTextAreaElement;
        fireEvent.change(target, { target: { value: "=E4+E5" } });
      }
      target.setSelectionRange(start, end);
      fireEvent(target, new InputEvent("beforeinput", {
        bubbles: true,
        inputType: "deleteContentBackward",
      }));
      fireEvent.change(target, { target: { value: next } });
      expect(updateInput).toHaveBeenLastCalledWith(next, { start, end });
      expect(apply).not.toHaveBeenCalled();
      expect(applyAsync).not.toHaveBeenCalled();
    },
  );

  it("replaces the live dragged range and commits once to the original cell", async () => {
    const { grid, input, apply, applyAsync } = setup();
    startFormula(grid, input, "=SUM(");
    pointerAt(grid, "pointerDown", 3, 4);
    pointerAt(grid, "pointerMove", 4, 4);
    pointerAt(grid, "pointerMove", 4, 4);
    pointerAt(grid, "pointerMove", 3, 4);
    pointerAt(grid, "pointerMove", 4, 4);
    pointerAt(grid, "pointerUp", 4, 4);
    expect(input).toHaveValue("=SUM(E4:E5");
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
    append(input, ")");
    pressEnter(input);
    await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
      kind: "cell", sheet: "Data", row: 1, column: 1, input: "=SUM(E4:E5)",
    }));
    expect(apply).not.toHaveBeenCalled();
  });

  it("cancels a reference draft with Escape without applying it", () => {
    const { grid, input, apply, applyAsync } = setup();
    startFormula(grid, input, "=");
    clickCell(grid, 3, 4);
    expect(input).toHaveValue("=E4");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("destination");
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("treats a pointer selection inside a quoted literal as normal selection", async () => {
    const { grid, input, apply, applyAsync } = setup();
    startFormula(grid, input, '="literal"');
    input.setSelectionRange(5, 5);
    clickCell(grid, 3, 4);
    await waitFor(() => expect(applyAsync).toHaveBeenCalledExactlyOnceWith({
      kind: "cell", sheet: "Data", row: 1, column: 1, input: '="literal"',
    }));
    expect(apply).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("E4");
  });

  it("keeps the formula read-only and never applies grid or formula edits", () => {
    const { grid, input, apply, applyAsync } = setup(true);
    clickCell(grid, 1, 1);
    expect(input).toHaveAttribute("readonly");
    expect(input).toHaveValue("destination");
    act(() => input.focus());
    fireEvent.keyDown(input, { key: "=" });
    expect(input).toHaveValue("destination");
    clickCell(grid, 3, 4);
    fireEvent.keyDown(grid, { key: "Enter" });
    expect(input).toHaveValue("4");
    expect(input).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Confirm cell edit" })).not.toBeInTheDocument();
    expect(apply).not.toHaveBeenCalled();
    expect(applyAsync).not.toHaveBeenCalled();
  });

  it("shows a normal rectangular selection as a range in the address", () => {
    const { grid } = setup();
    pointerAt(grid, "pointerDown", 3, 4);
    pointerAt(grid, "pointerMove", 4, 4);
    pointerAt(grid, "pointerUp", 4, 4);
    expect(grid.querySelector('[data-cell="E4"]')).toHaveAttribute("aria-selected", "true");
    expect(grid.querySelector('[data-cell="E5"]')).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("E4:E5");
  });
});
