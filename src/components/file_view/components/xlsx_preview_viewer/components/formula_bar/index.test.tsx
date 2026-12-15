import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type { SpreadsheetSheet } from "../../types";
import type { SpreadsheetEditorController } from "../../types/interaction";
import { SpreadsheetFormulaBar } from ".";
const sheet: SpreadsheetSheet = {
  id: "s1",
  name: "Data",
  cells: { "0:0": { text: "12", value: 12, style: {} } },
  rowCount: 1,
  columnCount: 1,
  rows: {},
  columns: {},
  merges: [],
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
};
function setup(readOnly = false) {
  const apply = vi.fn<NonNullable<SpreadsheetEditorController["applyAsync"]>>(
    async () => true,
  );
  const registerDraft = vi.fn(() => true);
  const controller: SpreadsheetEditorController = {
    labels: SPREADSHEET_EDITOR_LABELS,
    apply: () => true,
    applyAsync: apply,
    registerDraft,
  };
  render(
    <SpreadsheetEditingContext.Provider value={readOnly ? null : controller}>
      <div data-slot="file-xlsx-document-editor">
        <SpreadsheetFormulaBar
          sheet={sheet}
          selection={{
            anchor: { row: 0, column: 0 },
            focus: { row: 0, column: 0 },
          }}
        />
        <div role="grid" tabIndex={0}>
          Grid
        </div>
      </div>
      <button>Outside</button>
    </SpreadsheetEditingContext.Provider>,
  );
  return {
    apply,
    registerDraft,
    input: screen.getByRole("textbox", { name: "Value or formula" }),
  };
}
describe("formula bar focus and cancel", () => {
  it("keeps the draft when focus moves to the cancel control and cancels without applying", () => {
    const { input, apply } = setup();
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "13" } });
    const cancel = screen.getByRole("button", { name: "Cancel cell edit" });
    act(() => cancel.focus());
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(cancel);
    expect(input).toHaveValue("12");
    expect(apply).not.toHaveBeenCalled();
  });
  it("cancels with Escape and returns focus to the grid", () => {
    const { input, apply } = setup();
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "13" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("12");
    expect(apply).not.toHaveBeenCalled();
    expect(screen.getByRole("grid")).toHaveFocus();
  });
  it("commits once when focus leaves the formula form", async () => {
    const { input, apply } = setup();
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "13" } });
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    await waitFor(() =>
      expect(apply).toHaveBeenCalledExactlyOnceWith({
        kind: "cell",
        sheet: "Data",
        row: 0,
        column: 0,
        input: "13",
      }),
    );
  });
  it("keeps read-only formulas inspectable without write controls", () => {
    const { input, apply } = setup(true);
    expect(input).toHaveAttribute("readonly");
    expect(input).toHaveValue("12");
    expect(
      screen.queryByRole("button", { name: "Cancel cell edit" }),
    ).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });
});
