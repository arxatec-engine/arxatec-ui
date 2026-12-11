import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SPREADSHEET_ADVANCED_LABELS } from "../../constants/advanced";
import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import {
  SpreadsheetAdvancedContext,
  type SpreadsheetAdvancedController,
} from "../../contexts/advanced";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { SpreadsheetEditorController } from "../../types/interaction";
import { spreadsheetAddress } from "../../utilities/editor/address";
import type { SpreadsheetIdentity } from "../../utilities/editor/projection";
import { SpreadsheetRibbon } from ".";

const sheet: SpreadsheetSheet = {
  id: "data",
  name: "Data",
  rowCount: 2,
  columnCount: 2,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: {},
  columns: {},
  merges: [],
  cells: { "0:0": { text: "Title", style: {}, format: { fontName: "Arial" } } },
};
const identity: SpreadsheetIdentity = {
  id: "data",
  name: "Data",
  state: "visible",
  rows: ["r1", "r2"],
  columns: ["c1", "c2"],
  nextRow: 2,
  nextColumn: 2,
  rowCount: 2,
  columnCount: 2,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  merges: [],
};
const selection: SpreadsheetSelection = {
  anchor: { row: 0, column: 0 },
  focus: { row: 0, column: 0 },
};

function setup({ readOnly = false, selected = true, advanced = true } = {}) {
  const apply = vi.fn<SpreadsheetEditorController["apply"]>(() => true);
  const applyAdvanced = vi.fn<SpreadsheetAdvancedController["apply"]>(
    async () => true,
  );
  const reportError = vi.fn();
  const controller: SpreadsheetEditorController = {
    labels: SPREADSHEET_EDITOR_LABELS,
    apply,
    registerDraft: () => true,
  };
  const extended: SpreadsheetAdvancedController = {
    workbook: { basic: false, sheets: [sheet] },
    identities: [identity],
    objects: { charts: [], pivots: [], images: [] },
    protectedRanges: [],
    readOnly,
    labels: SPREADSHEET_ADVANCED_LABELS,
    media: {},
    peers: [],
    apply: applyAdvanced,
    address: spreadsheetAddress,
    reportError,
  };
  const result = render(
    <SpreadsheetAdvancedContext.Provider value={advanced ? extended : null}>
      <SpreadsheetEditingContext.Provider value={readOnly ? null : controller}>
        <SpreadsheetRibbon
          sheet={sheet}
          selection={selected ? selection : null}
        />
      </SpreadsheetEditingContext.Provider>
    </SpreadsheetAdvancedContext.Provider>,
  );
  return { ...result, apply, applyAdvanced, reportError };
}

function selectTab(name: string) {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  expect(tab).toHaveAttribute("aria-selected", "true");
}

describe("spreadsheet ribbon", () => {
  it("exposes formatting directly in Home and sends the selected range", () => {
    const { apply } = setup();
    expect(screen.getByRole("tab", { name: "Home" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("combobox", { name: "Font" })).toHaveTextContent(
      "Arial",
    );
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    expect(apply).toHaveBeenCalledExactlyOnceWith({
      kind: "format",
      sheet: "Data",
      range: { startRow: 0, endRow: 0, startColumn: 0, endColumn: 0 },
      format: { bold: true },
    });
    fireEvent.click(screen.getByRole("button", { name: "Wrap text" }));
    expect(apply).toHaveBeenCalledWith({
      kind: "format",
      sheet: "Data",
      range: { startRow: 0, endRow: 0, startColumn: 0, endColumn: 0 },
      format: { wrap: true },
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear values" }));
    expect(apply).toHaveBeenCalledWith({
      kind: "clear",
      sheet: "Data",
      range: { startRow: 0, endRow: 0, startColumn: 0, endColumn: 0 },
    });
  });

  it("keeps inserting links at the selected stable address", async () => {
    const { applyAdvanced } = setup();
    selectTab("Insert");
    fireEvent.click(screen.getByRole("button", { name: /link$/i }));
    fireEvent.change(screen.getByRole("textbox", { name: "URL" }), {
      target: { value: "https://example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(applyAdvanced).toHaveBeenCalledOnce());
    expect(applyAdvanced).toHaveBeenCalledWith({
      operations: [{
        kind: "hyperlink",
        address: { sheetId: "data", rowId: "r1", columnId: "c1" },
        url: "https://example.com",
        text: "Title",
      }],
    });
  });

  it("lists named insertion actions and sends image bytes at the selected stable address", async () => {
    const { container, applyAdvanced, reportError } = setup();
    selectTab("Insert");
    for (const [name, label] of [
      [/image$/i, SPREADSHEET_ADVANCED_LABELS.imageShort],
      [/link$/i, SPREADSHEET_ADVANCED_LABELS.linkShort],
      [/chart$/i, SPREADSHEET_ADVANCED_LABELS.chartShort],
      [/pivot table$/i, SPREADSHEET_ADVANCED_LABELS.pivotShort],
    ]) {
      const button = screen.getByRole("button", { name });
      expect(button).toBeEnabled();
      expect(button.textContent?.trim()).toBe(label);
    }
    const bytes = Uint8Array.from(
      atob(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      ),
      (character) => character.charCodeAt(0),
    );
    const file = new File([bytes], "image.png", { type: "image/png" });
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => bytes.buffer,
    });
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).not.toBeNull();
    const picker = vi.spyOn(input!, "click");
    fireEvent.click(screen.getByRole("button", { name: /image$/i }));
    expect(picker).toHaveBeenCalledOnce();
    fireEvent.change(input!, { target: { files: [file] } });
    await waitFor(() => expect(applyAdvanced).toHaveBeenCalledOnce());
    expect(applyAdvanced).toHaveBeenCalledWith({
      media: [expect.objectContaining({ extension: "png", bytes })],
      operations: [
        expect.objectContaining({
          kind: "image_set",
          image: expect.objectContaining({
            sheetId: "data",
            rowId: "r1",
            columnId: "c1",
            width: 1,
            height: 1,
          }),
        }),
      ],
    });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("keeps row dimensions and structural operations available in Data", () => {
    const { apply, applyAdvanced } = setup();
    selectTab("Data");
    const height = screen.getByRole("spinbutton", { name: "Row height" });
    fireEvent.change(height, { target: { value: "32" } });
    fireEvent.blur(height);
    expect(apply).toHaveBeenCalledWith({
      kind: "dimension",
      sheet: "Data",
      axis: "row",
      index: 0,
      size: 32,
    });
    const width = screen.getByRole("spinbutton", { name: "Column width" });
    fireEvent.change(width, { target: { value: "120" } });
    fireEvent.blur(width);
    expect(apply).toHaveBeenCalledWith({
      kind: "dimension",
      sheet: "Data",
      axis: "column",
      index: 0,
      size: 120,
    });
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Rows and columns" }),
      { button: 0, ctrlKey: false },
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Insert row" }));
    expect(applyAdvanced).toHaveBeenCalledWith({
      operations: [
        expect.objectContaining({
          kind: "axis_insert",
          axis: "row",
          sheetId: "data",
        }),
      ],
    });
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Rows and columns" }),
      { button: 0, ctrlKey: false },
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete column" }));
    expect(applyAdvanced).toHaveBeenCalledWith({
      operations: [
        { kind: "axis_remove", axis: "column", sheetId: "data", ids: ["c1"] },
      ],
    });
  });

  it("does not expose write tools in read-only mode", () => {
    setup({ readOnly: true });
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("disables commands without a selection and retains the legacy format controller", () => {
    setup({ selected: false, advanced: false });
    expect(
      screen.queryByRole("tab", { name: "Insert" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bold" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear values" })).toBeDisabled();
  });
});
