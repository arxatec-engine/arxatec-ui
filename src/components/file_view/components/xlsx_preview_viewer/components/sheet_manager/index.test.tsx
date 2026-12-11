import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { SPREADSHEET_ADVANCED_LABELS as labels } from "../../constants/advanced";
import { SPREADSHEET_LABELS } from "../../constants/labels";
import {
  SpreadsheetAdvancedContext,
  type SpreadsheetAdvancedController,
} from "../../contexts/advanced";
import { SpreadsheetNavigationContext } from "../../contexts/navigation";
import type { SpreadsheetSheet } from "../../types";
import { spreadsheetAddress } from "../../utilities/editor/address";
import type { SpreadsheetIdentity } from "../../utilities/editor/projection";
import { SpreadsheetWorkspace } from "../workspace";
import { SpreadsheetSheetManager } from ".";

const sheet = (index: number): SpreadsheetSheet => ({
  id: `sheet-${index}`,
  name: `Sheet${index}`,
  rowCount: 1,
  columnCount: 1,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: {},
  columns: {},
  merges: [],
  cells: {},
});

const identity = (index: number): SpreadsheetIdentity => ({
  id: `sheet-${index}`,
  name: `Sheet${index}`,
  state: "visible",
  rows: [`row-${index}`],
  columns: [`column-${index}`],
  nextRow: 1,
  nextColumn: 1,
  rowCount: 1,
  columnCount: 1,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  merges: [],
});

function setup({ active = 1, count = 2, readOnly = false } = {}) {
  const sheets = Array.from({ length: count }, (_, index) => sheet(index + 1));
  const identities = Array.from({ length: count }, (_, index) =>
    identity(index + 1),
  );
  const apply = vi.fn<SpreadsheetAdvancedController["apply"]>(async () => true);
  const navigate = vi.fn();
  const reportError = vi.fn();
  const editor: SpreadsheetAdvancedController = {
    workbook: { basic: false, sheets },
    identities,
    objects: { charts: [], images: [], pivots: [] },
    protectedRanges: [],
    readOnly,
    labels,
    media: {},
    peers: [],
    apply,
    address: spreadsheetAddress,
    reportError,
  };
  render(
    <SpreadsheetAdvancedContext.Provider value={editor}>
      <SpreadsheetNavigationContext.Provider value={{ navigate }}>
        <SpreadsheetSheetManager sheet={sheets[active - 1]} />
      </SpreadsheetNavigationContext.Provider>
    </SpreadsheetAdvancedContext.Provider>,
  );
  return { apply, navigate, reportError };
}

function openAddDialog() {
  fireEvent.click(screen.getByRole("button", { name: labels.addSheet }));
  return screen.getByRole("dialog", { name: labels.addSheet });
}

function openSheetMenu() {
  fireEvent.pointerDown(screen.getByRole("button", { name: labels.sheets }), {
    button: 0,
    ctrlKey: false,
  });
  return screen.getByRole("menu");
}

function WorkbookFixture({
  onAccepted,
}: {
  onAccepted: (publish: () => void) => void;
}) {
  const [projection, setProjection] = useState({
    workbook: { basic: false, sheets: [sheet(1), sheet(2)] },
    identities: [identity(1), identity(2)],
  });
  const editor: SpreadsheetAdvancedController = {
    ...projection,
    objects: { charts: [], images: [], pivots: [] },
    protectedRanges: [],
    readOnly: false,
    labels,
    media: {},
    peers: [],
    address: spreadsheetAddress,
    reportError: vi.fn(),
    apply: async ({ operations }) => {
      const [operation] = operations;
      if (operation.kind !== "sheet_add") return false;
      onAccepted(() => {
        setProjection((current) => ({
          workbook: {
            ...current.workbook,
            sheets: [
              ...current.workbook.sheets,
              { ...sheet(3), id: operation.sheetId, name: operation.name },
            ],
          },
          identities: [
            ...current.identities,
            { ...identity(3), id: operation.sheetId, name: operation.name },
          ],
        }));
      });
      return true;
    },
  };
  return (
    <SpreadsheetAdvancedContext.Provider value={editor}>
      <SpreadsheetWorkspace
        workbook={projection.workbook}
        labels={SPREADSHEET_LABELS}
        onDownload={() => {}}
      />
    </SpreadsheetAdvancedContext.Provider>
  );
}

describe("spreadsheet sheet manager", () => {
  it("selects the generated name and navigates only after the add is accepted", async () => {
    const { apply, navigate } = setup();
    let resolve!: (accepted: boolean) => void;
    apply.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );

    const dialog = openAddDialog();
    const name = within(dialog).getByRole("textbox", {
      name: labels.sheetName,
    }) as HTMLInputElement;
    expect(name).toHaveValue("Sheet3");
    await waitFor(() => expect(name).toHaveFocus());
    expect(name.selectionStart).toBe(0);
    expect(name.selectionEnd).toBe(name.value.length);
    fireEvent.change(name, { target: { value: "Budget" } });
    const submit = within(dialog).getByRole("button", { name: labels.addSheet });
    fireEvent.click(submit);

    expect(apply).toHaveBeenCalledOnce();
    const [operation] = apply.mock.calls[0][0].operations;
    expect(operation).toMatchObject({
      kind: "sheet_add",
      name: "Budget",
      afterId: "sheet-1",
      sheetId: expect.any(String),
    });
    expect(navigate).not.toHaveBeenCalled();
    expect(dialog).toBeInTheDocument();
    expect(submit).toBeDisabled();
    fireEvent.submit(submit.closest("form")!);
    expect(apply).toHaveBeenCalledOnce();
    await act(async () => resolve(true));
    if (operation.kind !== "sheet_add") throw new Error("Expected sheet_add");
    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      operation.sheetId,
      undefined,
      undefined,
      { allowPending: true },
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each(["false", "rejected"])(
    "retains the dialog and does not navigate when adding a sheet is %s",
    async (failure) => {
      const { apply, navigate } = setup();
      let resolve!: (accepted: boolean) => void;
      let reject!: (error: Error) => void;
      apply.mockReturnValueOnce(
        new Promise((done, fail) => {
          resolve = done;
          reject = fail;
        }),
      );
      const dialog = openAddDialog();
      const name = within(dialog).getByRole("textbox", {
        name: labels.sheetName,
      });
      fireEvent.change(name, { target: { value: "Budget" } });
      fireEvent.click(
        within(dialog).getByRole("button", { name: labels.addSheet }),
      );
      await act(async () => {
        if (failure === "false") resolve(false);
        else reject(new Error("sheet was rejected"));
      });
      expect(apply).toHaveBeenCalledOnce();
      expect(navigate).not.toHaveBeenCalled();
      expect(
        screen.getByRole("dialog", { name: labels.addSheet }),
      ).toBeInTheDocument();
      expect(name).toHaveValue("Budget");

      fireEvent.click(
        within(dialog).getByRole("button", { name: labels.addSheet }),
      );
      await waitFor(() => expect(navigate).toHaveBeenCalledOnce());
      const [operation] = apply.mock.calls[1][0].operations;
      if (operation.kind !== "sheet_add") throw new Error("Expected sheet_add");
      expect(operation.name).toBe("Budget");
      expect(navigate).toHaveBeenCalledWith(
        operation.sheetId,
        undefined,
        undefined,
        { allowPending: true },
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  it("opens the newly accepted sheet when the workbook projection updates", async () => {
    let publish!: () => void;
    render(
      <WorkbookFixture
        onAccepted={(update) => {
          publish = update;
        }}
      />,
    );
    expect(screen.getByRole("grid", { name: "Sheet1" })).toBeInTheDocument();
    const dialog = openAddDialog();
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: labels.sheetName }),
      { target: { value: "Budget" } },
    );
    fireEvent.click(within(dialog).getByRole("button", { name: labels.addSheet }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("grid", { name: "Sheet1" })).toBeInTheDocument();
    await act(async () => publish());
    await waitFor(() =>
      expect(screen.getByRole("grid", { name: "Budget" })).toBeInTheDocument(),
    );
  });

  it.each([
    [1, labels.moveLeft, labels.moveRight],
    [3, labels.moveRight, labels.moveLeft],
  ] as const)(
    "disables movement beyond the edge for sheet %s",
    (active, disabled, enabled) => {
      const { apply } = setup({ active, count: 3 });
      const menu = openSheetMenu();
      const edge = within(menu).getByRole("menuitem", { name: disabled });
      expect(edge).toHaveAttribute("aria-disabled", "true");
      expect(
        within(menu).getByRole("menuitem", { name: enabled }),
      ).not.toHaveAttribute("aria-disabled", "true");
      fireEvent.click(edge);
      expect(apply).not.toHaveBeenCalled();
    },
  );

  it("moves a middle sheet relative to stable sheet identities", () => {
    const { apply } = setup({ active: 2, count: 3 });
    const menu = openSheetMenu();
    fireEvent.click(within(menu).getByRole("menuitem", { name: labels.moveLeft }));
    expect(apply).toHaveBeenCalledExactlyOnceWith({
      operations: [{ kind: "sheet_move", sheetId: "sheet-2", afterId: null }],
    });
  });

  it("does not expose sheet mutations in read-only mode", () => {
    const { apply } = setup({ readOnly: true });
    expect(
      screen.queryByRole("button", { name: labels.addSheet }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: labels.sheets }),
    ).not.toBeInTheDocument();
    expect(apply).not.toHaveBeenCalled();
  });
});
