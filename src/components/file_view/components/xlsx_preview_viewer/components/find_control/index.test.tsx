import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SPREADSHEET_ADVANCED_LABELS } from "../../constants/advanced";
import { SPREADSHEET_LABELS } from "../../constants/labels";
import {
  SpreadsheetAdvancedContext,
  type SpreadsheetAdvancedController,
} from "../../contexts/advanced";
import { SpreadsheetNavigationContext } from "../../contexts/navigation";
import type { SpreadsheetSheet, SpreadsheetWorkbook } from "../../types";
import { spreadsheetAddress } from "../../utilities/editor/address";
import { SpreadsheetCellAddress } from "../cell_address";
import { SpreadsheetWorkspace } from "../workspace";
import { SpreadsheetFindControl } from ".";

const sheet: SpreadsheetSheet = {
  id: "data",
  name: "Data",
  rowCount: 5,
  columnCount: 3,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: {},
  columns: {},
  merges: [],
  cells: {
    "4:0": { text: "BANANA", style: {} },
    "1:2": { text: "banana split", style: {} },
    "1:0": { text: "Banana", style: {} },
    "0:0": { text: "Another value", style: {} },
  },
};

const searchLabels = {
  search: "Buscar en hoja",
  searchPlaceholder: "Buscar texto",
  previousMatch: "Coincidencia anterior",
  nextMatch: "Siguiente coincidencia",
  noMatches: "Sin coincidencias",
  closeSearch: "Cerrar búsqueda",
};

function makeReadOnlyEditor(
  apply: SpreadsheetAdvancedController["apply"] = async () => true,
): SpreadsheetAdvancedController {
  return {
    workbook: { basic: false, sheets: [sheet] },
    identities: [],
    objects: { charts: [], images: [], pivots: [] },
    protectedRanges: [],
    readOnly: true,
    labels: SPREADSHEET_ADVANCED_LABELS,
    media: {},
    peers: [],
    apply,
    address: spreadsheetAddress,
    reportError: vi.fn(),
  };
}

function setup() {
  const navigate = vi.fn();
  const apply = vi.fn<SpreadsheetAdvancedController["apply"]>(async () => true);
  const editor = makeReadOnlyEditor(apply);
  const result = render(
    <SpreadsheetAdvancedContext.Provider value={editor}>
      <SpreadsheetNavigationContext.Provider value={{ navigate }}>
        <SpreadsheetFindControl sheet={sheet} labels={searchLabels} />
      </SpreadsheetNavigationContext.Provider>
    </SpreadsheetAdvancedContext.Provider>,
  );
  return { ...result, navigate, apply, editor };
}

function openSearch() {
  fireEvent.click(screen.getByRole("button", { name: searchLabels.search }));
  return screen.getByRole("textbox", { name: searchLabels.search });
}

describe("spreadsheet find control", () => {
  it("navigates through matches in sheet order without editing the workbook", () => {
    const { navigate, apply } = setup();
    const input = openSearch();
    const previous = screen.getByRole("button", { name: searchLabels.previousMatch });
    const next = screen.getByRole("button", { name: searchLabels.nextMatch });
    expect(previous).toBeDisabled();
    expect(next).toBeDisabled();
    fireEvent.change(input, { target: { value: "banana" } });
    expect(screen.getByRole("status")).toHaveTextContent("0 / 3");
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(next);
    expect(screen.getByRole("status")).toHaveTextContent("1 / 3");
    expect(navigate).toHaveBeenLastCalledWith("data", 1, 0);
    fireEvent.click(next);
    expect(screen.getByRole("status")).toHaveTextContent("2 / 3");
    expect(navigate).toHaveBeenLastCalledWith("data", 1, 2);
    fireEvent.click(next);
    expect(navigate).toHaveBeenLastCalledWith("data", 4, 0);
    fireEvent.click(next);
    expect(navigate).toHaveBeenLastCalledWith("data", 1, 0);
    fireEvent.click(previous);
    expect(screen.getByRole("status")).toHaveTextContent("3 / 3");
    expect(navigate).toHaveBeenLastCalledWith("data", 4, 0);
    fireEvent.change(input, { target: { value: "BANANA" } });
    expect(screen.getByRole("status")).toHaveTextContent("0 / 3");
    fireEvent.submit(input.closest("form")!);
    expect(screen.getByRole("status")).toHaveTextContent("1 / 3");
    expect(navigate).toHaveBeenLastCalledWith("data", 1, 0);
    expect(apply).not.toHaveBeenCalled();
  });

  it("reports no matches, disables navigation, and closes the search", () => {
    const { navigate, apply } = setup();
    const input = openSearch();
    fireEvent.change(input, { target: { value: "missing" } });
    expect(screen.getByRole("status")).toHaveTextContent(searchLabels.noMatches);
    expect(screen.getByRole("button", { name: searchLabels.nextMatch })).toBeDisabled();
    expect(screen.getByRole("button", { name: searchLabels.previousMatch })).toBeDisabled();
    fireEvent.submit(input.closest("form")!);
    expect(navigate).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: searchLabels.closeSearch }));
    expect(screen.queryByRole("textbox", { name: searchLabels.search })).not.toBeInTheDocument();
  });

  it("updates the results when the active sheet changes", () => {
    const { rerender, navigate, editor } = setup();
    const input = openSearch();
    fireEvent.change(input, { target: { value: "banana" } });
    const updated = {
      ...sheet,
      id: "other",
      cells: { "2:1": { text: "banana", style: {} } },
    };
    rerender(
      <SpreadsheetAdvancedContext.Provider value={editor}>
        <SpreadsheetNavigationContext.Provider value={{ navigate }}>
          <SpreadsheetFindControl sheet={updated} labels={searchLabels} />
        </SpreadsheetNavigationContext.Provider>
      </SpreadsheetAdvancedContext.Provider>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("0 / 1");
    fireEvent.submit(screen.getByRole("textbox", { name: searchLabels.search }).closest("form")!);
    expect(navigate).toHaveBeenCalledExactlyOnceWith("other", 2, 1);
  });

  it("searches the active read-only sheet even when its preview has no id", async () => {
    const first = {
      ...sheet,
      id: undefined,
      name: "First",
      cells: {
        "0:0": { text: "Unique result", style: {} },
        "0:1": { text: "Unique result", style: {} },
      },
    };
    const second = {
      ...sheet,
      id: undefined,
      name: "Second",
      cells: { "1:1": { text: "Unique result", style: {} } },
    };
    const workbook: SpreadsheetWorkbook = { basic: true, sheets: [first, second] };
    render(
      <SpreadsheetWorkspace
        workbook={workbook}
        labels={{ ...SPREADSHEET_LABELS, ...searchLabels }}
        onDownload={() => {}}
      />,
    );
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Second" }), {
      button: 0,
      ctrlKey: false,
    });
    const grid = screen.getByRole("grid", { name: "Second" });
    expect(grid).toHaveAttribute("aria-readonly", "true");
    const input = openSearch();
    fireEvent.change(input, { target: { value: "Unique result" } });
    expect(screen.getByRole("status")).toHaveTextContent("0 / 1");
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("B2");
      expect(screen.getByRole("textbox", { name: "Value or formula" })).toHaveValue("Unique result");
      expect(screen.getByRole("textbox", { name: "Value or formula" })).toHaveAttribute("readonly");
    });
  });

  it("exposes search to a composed read-only toolbar", () => {
    render(
      <SpreadsheetWorkspace
        workbook={{ basic: false, sheets: [sheet] }}
        labels={{ ...SPREADSHEET_LABELS, ...searchLabels }}
        onDownload={() => {}}
        renderToolbar={({ searchControl }) => (
          <div role="toolbar" aria-label="Custom toolbar">
            {searchControl}
          </div>
        )}
      />,
    );
    const input = openSearch();
    fireEvent.change(input, { target: { value: "banana" } });
    expect(screen.getByRole("status")).toHaveTextContent("0 / 3");
  });

  it("navigates to an empty preview cell outside the initially rendered extent", async () => {
    render(
      <SpreadsheetWorkspace
        workbook={{ basic: false, sheets: [sheet] }}
        labels={{ ...SPREADSHEET_LABELS, ...searchLabels }}
        onDownload={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cell address" }));
    const input = screen.getByRole("textbox", { name: "Cell address" });
    fireEvent.change(input, { target: { value: "ZZ201" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("ZZ201");
      const grid = screen.getByRole("grid", { name: "Data" });
      expect(Number(grid.getAttribute("aria-rowcount"))).toBeGreaterThan(201);
      expect(Number(grid.getAttribute("aria-colcount"))).toBeGreaterThan(702);
      const value = screen.getByRole("textbox", { name: "Value or formula" });
      expect(value).toHaveValue("");
      expect(value).toHaveAttribute("readonly");
    });
  });

  it("reports a read-only user's selection on an empty valid cell", async () => {
    const apply = vi.fn<SpreadsheetAdvancedController["apply"]>(async () => true);
    const onSelectionChange = vi.fn();
    const editor: SpreadsheetAdvancedController = {
      ...makeReadOnlyEditor(apply),
      identities: [{
        id: "data",
        name: "Data",
        state: "visible",
        rows: ["r1"],
        columns: ["c1"],
        nextRow: 1,
        nextColumn: 1,
        rowCount: 1,
        columnCount: 1,
        defaultRowHeight: 20,
        defaultColumnWidth: 80,
        merges: [],
      }],
      onSelectionChange,
    };
    render(
      <SpreadsheetAdvancedContext.Provider value={editor}>
        <SpreadsheetWorkspace
          workbook={editor.workbook}
          labels={{ ...SPREADSHEET_LABELS, ...searchLabels }}
          onDownload={() => {}}
        />
      </SpreadsheetAdvancedContext.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cell address" }));
    const input = screen.getByRole("textbox", { name: "Cell address" });
    fireEvent.change(input, { target: { value: "B201" } });
    fireEvent.submit(input.closest("form")!);
    const address = {
      sheetId: "data",
      rowId: "seed:data:row:200",
      columnId: "seed:data:column:1",
    };
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cell address" })).toHaveTextContent("B201");
      expect(onSelectionChange).toHaveBeenLastCalledWith({
        anchor: address,
        focus: address,
      });
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("bounds a read-only advanced workbook to its core limits", () => {
    const navigate = vi.fn();
    render(
      <SpreadsheetAdvancedContext.Provider value={makeReadOnlyEditor()}>
        <SpreadsheetNavigationContext.Provider value={{ navigate }}>
          <SpreadsheetCellAddress sheetKey="data" row={0} column={0} label="Cell address" />
        </SpreadsheetNavigationContext.Provider>
      </SpreadsheetAdvancedContext.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cell address" }));
    const input = screen.getByRole("textbox", { name: "Cell address" });
    for (const value of ["SS1", "A20001"]) {
      fireEvent.change(input, { target: { value } });
      fireEvent.submit(input.closest("form")!);
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(navigate).not.toHaveBeenCalled();
    }
    fireEvent.change(input, { target: { value: "SR20000" } });
    fireEvent.submit(input.closest("form")!);
    expect(navigate).toHaveBeenCalledExactlyOnceWith("data", 19999, 511);
  });

  it("accepts the Excel preview limit and rejects addresses beyond it", () => {
    const navigate = vi.fn();
    render(
      <SpreadsheetNavigationContext.Provider value={{ navigate }}>
        <SpreadsheetCellAddress sheetKey="data" row={0} column={0} label="Cell address" />
      </SpreadsheetNavigationContext.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cell address" }));
    const input = screen.getByRole("textbox", { name: "Cell address" });
    for (const value of ["XFE1", "A1048577"]) {
      fireEvent.change(input, { target: { value } });
      fireEvent.submit(input.closest("form")!);
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(navigate).not.toHaveBeenCalled();
    }
    fireEvent.change(input, { target: { value: "XFD1048576" } });
    fireEvent.submit(input.closest("form")!);
    expect(navigate).toHaveBeenCalledExactlyOnceWith("data", 1048575, 16383);
  });

  it("scrolls to a matching cell outside the initial viewport", async () => {
    const offscreen = {
      ...sheet,
      rowCount: 201,
      cells: { "200:1": { text: "Far result", style: {} } },
    };
    render(
      <SpreadsheetWorkspace
        workbook={{ basic: false, sheets: [offscreen] }}
        labels={{ ...SPREADSHEET_LABELS, ...searchLabels }}
        onDownload={() => {}}
      />,
    );
    const viewport = screen
      .getByRole("grid", { name: "Data" })
      .closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    expect(viewport).not.toBeNull();
    Object.defineProperties(viewport!, {
      clientHeight: { configurable: true, value: 600 },
      scrollHeight: { configurable: true, value: 5000 },
      clientWidth: { configurable: true, value: 900 },
      scrollWidth: { configurable: true, value: 2500 },
    });
    const input = openSearch();
    fireEvent.change(input, { target: { value: "Far result" } });
    const scrollTo = vi.mocked(HTMLElement.prototype.scrollTo);
    scrollTo.mockClear();
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => {
      expect(
        scrollTo.mock.calls.some(([options]: unknown[]) =>
          typeof options === "object" &&
          options !== null &&
          "top" in options &&
          typeof options.top === "number" &&
          options.top > 0,
        ),
      ).toBe(true);
    });
  });
});
