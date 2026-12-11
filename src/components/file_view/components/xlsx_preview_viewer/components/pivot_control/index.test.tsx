import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SPREADSHEET_ADVANCED_LABELS } from "../../constants/advanced";
import { SpreadsheetAdvancedContext, type SpreadsheetAdvancedController } from "../../contexts/advanced";
import { SpreadsheetNavigationContext } from "../../contexts/navigation";
import type { CellValue, WorkbookPivot } from "../../engine/domain/types.js";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { spreadsheetAddress } from "../../utilities/editor/address";
import type { SpreadsheetIdentity } from "../../utilities/editor/projection";
import { SpreadsheetPivotControl } from ".";

const data = (): { sheet: SpreadsheetSheet; identity: SpreadsheetIdentity } => {
  const values: CellValue[][] = [
    ["Region", "Amount", "Status"],
    ["North", 10, 1],
    ["South", 20, "1"],
    ["North", 30, false],
    ["South", 40, null],
    ["North", 50, ""],
    ["South", 60, 1],
  ];
  const cells = Object.fromEntries(values.flatMap((row, rowIndex) =>
    row.map((value, column) => [`${rowIndex}:${column}`, {
      value, text: value == null ? "" : String(value), style: {},
    }]),
  ));
  const sheet: SpreadsheetSheet = {
    id: "data", name: "Datos", rowCount: 7, columnCount: 3,
    defaultRowHeight: 20, defaultColumnWidth: 80, rows: {}, columns: {}, merges: [], cells,
  };
  const identity: SpreadsheetIdentity = {
    id: "data", name: "Datos", state: "visible",
    rows: ["r1", "r2", "r3", "r4", "r5", "r6", "r7"], columns: ["a", "b", "c"],
    nextRow: 7, nextColumn: 3, rowCount: 7, columnCount: 3,
    defaultRowHeight: 20, defaultColumnWidth: 80, merges: [],
  };
  return { sheet, identity };
};

const selection: SpreadsheetSelection = {
  anchor: { row: 0, column: 0 },
  focus: { row: 6, column: 2 },
};

function setup(pivot?: WorkbookPivot, fixture = data()) {
  const { sheet, identity } = fixture;
  const otherSheet = { ...sheet, id: "other", name: "Informe" };
  const otherIdentity: SpreadsheetIdentity = {
    ...identity, id: "other", name: "Informe",
    rows: identity.rows.map((id) => `other-${id}`), columns: identity.columns.map((id) => `other-${id}`),
  };
  const apply = vi.fn<SpreadsheetAdvancedController["apply"]>(async () => true);
  const navigate = vi.fn();
  const close = vi.fn();
  const editor: SpreadsheetAdvancedController = {
    identities: [identity, otherIdentity], workbook: { basic: false, sheets: [sheet, otherSheet] },
    objects: { charts: [], images: [], pivots: pivot ? [pivot] : [] }, protectedRanges: [],
    readOnly: false, labels: SPREADSHEET_ADVANCED_LABELS, media: {}, peers: [],
    apply, address: spreadsheetAddress, reportError: vi.fn(),
  };
  render(
    <SpreadsheetAdvancedContext.Provider value={editor}>
      <SpreadsheetNavigationContext.Provider value={{ navigate }}>
        <SpreadsheetPivotControl sheet={sheet} selection={selection} pivot={pivot} onClose={close} />
      </SpreadsheetNavigationContext.Provider>
    </SpreadsheetAdvancedContext.Provider>,
  );
  return { apply, navigate, close };
}

const existingPivot: WorkbookPivot = {
  id: "existing-pivot", name: "Existing",
  source: { sheetId: "data", startRow: 0, endRow: 6, startColumn: 0, endColumn: 2 },
  target: { sheetId: "data", rowId: "r7", columnId: "c" },
  rows: [0], columns: [], values: [{ field: 1, aggregation: "sum", name: "Total" }],
  filters: [{ field: 2, values: [1, false] }],
};

describe("pivot control", () => {
  it("shows typed filter values, excludes competing field roles, and submits anchored intent", async () => {
    const { apply, navigate, close } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Insert pivot table" }));
    const dialog = screen.getByRole("dialog");
    const rows = within(dialog).getByRole("group", { name: "Row fields" });
    const columns = within(dialog).getByRole("group", { name: "Column fields" });
    const filters = within(dialog).getByRole("group", { name: "Filters" });
    const rowRegion = within(rows).getByRole("checkbox", { name: "Region" });
    const columnRegion = within(columns).getByRole("checkbox", { name: "Region" });
    const filterRegion = within(filters).getByRole("checkbox", { name: "Region" });
    expect(rowRegion).toBeChecked();
    fireEvent.click(filterRegion);
    expect(rowRegion).not.toBeChecked();
    expect(filterRegion).toBeChecked();
    fireEvent.click(columnRegion);
    expect(columnRegion).toBeChecked();
    expect(filterRegion).not.toBeChecked();
    fireEvent.click(rowRegion);
    expect(rowRegion).toBeChecked();
    expect(columnRegion).not.toBeChecked();

    fireEvent.click(within(filters).getByRole("checkbox", { name: "Status" }));
    const choices = within(dialog).getByRole("listbox", { name: "Status — Filters" }) as HTMLSelectElement;
    const options = Array.from(choices.options);
    expect(options.map((option) => option.value)).toEqual(["all", "1", '"1"', "false", "null", '""']);
    expect(options.map((option) => option.textContent)).toEqual([
      "All values", "Number: 1", "Text: 1", "Boolean: FALSE", "(Blank)", "Empty text",
    ]);
    for (const option of options) option.selected = option.value !== "all";
    fireEvent.change(choices);
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(apply).toHaveBeenCalledOnce());
    const operations = apply.mock.calls[0][0].operations;
    expect(operations).toHaveLength(2);
    const create = operations[0];
    if (create.kind !== "sheet_add") throw new Error("Expected a new pivot sheet");
    expect(create).toMatchObject({ name: "Pivot1", afterId: "data" });
    expect(operations[1]).toMatchObject({ kind: "pivot_set", pivot: {
      source: { sheetId: "data", startRow: 0, endRow: 6, startColumn: 0, endColumn: 2,
        anchor: { startRowId: "r1", endRowId: "r7", startColumnId: "a", endColumnId: "c" } },
      fieldIds: ["a", "b", "c"], rows: [0], columns: [],
      filters: [{ field: 2, values: [1, "1", false, null, ""] }],
      target: { sheetId: create.sheetId, rowId: `seed:${create.sheetId}:row:0`, columnId: `seed:${create.sheetId}:column:0` },
    } });
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(create.sheetId));
    expect(close).toHaveBeenCalledOnce();
  });

  it("removes only the filter whose column is removed from the source", async () => {
    const { apply } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Insert pivot table" }));
    const dialog = screen.getByRole("dialog");
    const filters = within(dialog).getByRole("group", { name: "Filters" });
    fireEvent.click(within(filters).getByRole("checkbox", { name: "Status" }));
    const choices = within(dialog).getByRole("listbox", { name: "Status — Filters" }) as HTMLSelectElement;
    for (const option of Array.from(choices.options)) option.selected = option.value === "1";
    fireEvent.change(choices);
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Source range" }), {
      target: { value: "'Datos'!A1:B7" },
    });
    expect(within(dialog).queryByRole("listbox", { name: "Status — Filters" })).not.toBeInTheDocument();
    expect(within(filters).queryByRole("checkbox", { name: "Status" })).not.toBeInTheDocument();
    expect(within(within(dialog).getByRole("group", { name: "Row fields" })).getByRole("checkbox", { name: "Region" })).toBeChecked();
    expect(within(within(dialog).getByRole("group", { name: "Value field" })).getByRole("checkbox", { name: "Amount" })).toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(apply).toHaveBeenCalledOnce());
    expect(apply.mock.calls[0][0].operations[1]).toMatchObject({ kind: "pivot_set", pivot: {
      filters: [], fieldIds: ["a", "b"], source: { endColumn: 1 },
    } });
  });

  it("keeps a selected filter through invalid text and a row-only change that removes its value", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Insert pivot table" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Filters" })).getByRole("checkbox", { name: "Status" }));
    const initial = within(dialog).getByRole("listbox", { name: "Status — Filters" }) as HTMLSelectElement;
    for (const option of Array.from(initial.options)) option.selected = option.value === "false";
    fireEvent.change(initial);
    const source = within(dialog).getByRole("textbox", { name: "Source range" });
    fireEvent.change(source, { target: { value: "'Datos'!" } });
    expect(within(dialog).queryByRole("group", { name: "Filters" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("listbox", { name: "Status — Filters" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Apply" })).toBeDisabled();
    fireEvent.change(source, { target: { value: "'Datos'!A1:C3" } });
    const restored = within(dialog).getByRole("listbox", { name: "Status — Filters" }) as HTMLSelectElement;
    expect(Array.from(restored.options).map((option) => option.value)).toEqual(["all", "false", "1", '"1"']);
    expect(Array.from(restored.selectedOptions).map((option) => option.value)).toEqual(["false"]);
    expect(within(within(dialog).getByRole("group", { name: "Row fields" })).getByRole("checkbox", { name: "Region" })).toBeChecked();
    expect(within(within(dialog).getByRole("group", { name: "Value field" })).getByRole("checkbox", { name: "Amount" })).toBeChecked();
  });

  it("remaps surviving field roles when columns are narrowed and expanded", async () => {
    const { apply } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Insert pivot table" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Filters" })).getByRole("checkbox", { name: "Status" }));
    const initial = within(dialog).getByRole("listbox", { name: "Status — Filters" }) as HTMLSelectElement;
    for (const option of Array.from(initial.options)) option.selected = option.value === "false";
    fireEvent.change(initial);
    const source = within(dialog).getByRole("textbox", { name: "Source range" });
    fireEvent.change(source, { target: { value: "'Datos'!B1:C7" } });
    expect(within(within(dialog).getByRole("group", { name: "Row fields" })).queryByRole("checkbox", { name: "Region" })).not.toBeInTheDocument();
    expect(within(within(dialog).getByRole("group", { name: "Value field" })).getByRole("checkbox", { name: "Amount" })).toBeChecked();
    expect(within(within(dialog).getByRole("group", { name: "Filters" })).getByRole("checkbox", { name: "Status" })).toBeChecked();
    fireEvent.change(source, { target: { value: "'Datos'!A1:C7" } });
    expect(within(within(dialog).getByRole("group", { name: "Row fields" })).getByRole("checkbox", { name: "Region" })).not.toBeChecked();
    const restored = within(dialog).getByRole("listbox", { name: "Status — Filters" }) as HTMLSelectElement;
    expect(Array.from(restored.selectedOptions).map((option) => option.value)).toEqual(["false"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(apply).toHaveBeenCalledOnce());
    expect(apply.mock.calls[0][0].operations[1]).toMatchObject({ kind: "pivot_set", pivot: {
      rows: [], fieldIds: ["a", "b", "c"], values: [{ field: 1 }], filters: [{ field: 2, values: [false] }],
    } });
  });

  it("clears every field role when the source switches to another sheet", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Insert pivot table" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Filters" })).getByRole("checkbox", { name: "Status" }));
    fireEvent.click(within(within(dialog).getByRole("group", { name: "Column fields" })).getByRole("checkbox", { name: "Amount" }));
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Source range" }), {
      target: { value: "'Informe'!A1:C7" },
    });
    for (const name of ["Row fields", "Column fields", "Value field", "Filters"]) {
      for (const checkbox of within(within(dialog).getByRole("group", { name })).getAllByRole("checkbox"))
        expect(checkbox).not.toBeChecked();
    }
    expect(within(dialog).queryByRole("listbox", { name: "Status — Filters" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Apply" })).toBeDisabled();
  });

  it("prioritizes a selected missing value when there are over a thousand choices", () => {
    const fixture = data();
    for (let index = 1; index <= 1005; index++)
      fixture.sheet.cells[`${index}:2`] = { value: index, text: String(index), style: {} };
    fixture.sheet.rowCount = 1006;
    fixture.identity.rowCount = 1006;
    fixture.identity.rows = Array.from({ length: 1006 }, (_, index) => `r${index + 1}`);
    fixture.identity.nextRow = 1006;
    const pivot: WorkbookPivot = { ...existingPivot,
      source: { ...existingPivot.source, endRow: 1005 }, filters: [{ field: 2, values: ["missing"] }],
    };
    setup(pivot, fixture);
    const dialog = screen.getByRole("dialog");
    const choices = within(dialog).getByRole("listbox", { name: /^Status — Filters/ }) as HTMLSelectElement;
    expect(choices.options).toHaveLength(1001);
    expect(choices.options[1].value).toBe('"missing"');
    expect(choices.options[1].textContent).toBe("Text: missing");
    expect(choices.options[1].selected).toBe(true);
    expect(within(dialog).getByText("The first 1,000 distinct values are listed.")).toBeInTheDocument();
  });

  it.each([
    ["Refresh pivot table", "pivot_refresh"],
    ["Remove", "pivot_remove"],
  ] as const)("sends %s for an existing pivot and closes only after success", async (label, kind) => {
    const { apply, close } = setup(existingPivot);
    const dialog = screen.getByRole("dialog");
    const choices = within(dialog).getByRole("listbox", { name: "Status — Filters" }) as HTMLSelectElement;
    expect(Array.from(choices.selectedOptions).map((option) => option.value)).toEqual(["1", "false"]);
    apply.mockResolvedValueOnce(false);
    fireEvent.click(within(dialog).getByRole("button", { name: label }));
    await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
    expect(apply).toHaveBeenLastCalledWith({ operations: [{ kind, id: "existing-pivot" }] });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: label }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(apply).toHaveBeenLastCalledWith({ operations: [{ kind, id: "existing-pivot" }] });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
