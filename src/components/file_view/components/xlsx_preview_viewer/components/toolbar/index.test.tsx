import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import { SPREADSHEET_LABELS } from "../../constants/labels";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type { useSpreadsheetClipboard } from "../../hooks/use_spreadsheet_clipboard";
import type { SpreadsheetEditorController } from "../../types/interaction";
import type {
  SpreadsheetToolbarRenderer,
  SpreadsheetWorkbook,
} from "../../types";
import { FileXlsxDocumentEditor } from "../document_editor";
import { SpreadsheetWorkspace } from "../workspace";
import { SpreadsheetToolbar } from "./index";

vi.mock("../../hooks/use_spreadsheet_editor", async () => {
  const { SPREADSHEET_EDITOR_LABELS: labels } =
    await import("../../constants/editor");
  return {
    useSpreadsheetEditor: (props: {
      readOnly?: boolean;
      onDownload?: () => void;
    }) => ({
      containerRef: { current: null },
      controller: props.readOnly
        ? null
        : { labels, apply: () => true, registerDraft: () => true },
      advanced: null,
      handle: {
        focus: () => {},
        getRevision: () => 0,
        save: async () => new Uint8Array(),
      },
      labels,
      workbook: { basic: false, sheets: [] },
      error: null,
      editError: false,
      calculationError: false,
      download: props.onDownload ?? (() => {}),
      retry: () => {},
    }),
  };
});

const selection = {
  anchor: { row: 0, column: 0 },
  focus: { row: 0, column: 0 },
};
const range = { startRow: 0, startColumn: 0, endRow: 1, endColumn: 1 };
const makeClipboard = (
  selected = true,
): ReturnType<typeof useSpreadsheetClipboard> => ({
  selection: selected ? selection : null,
  select: vi.fn(),
  copyNotice: null,
  selectedRange: null,
  copySelection: vi.fn().mockResolvedValue(undefined),
  reportCopy: vi.fn(),
});
const controller: SpreadsheetEditorController = {
  labels: SPREADSHEET_EDITOR_LABELS,
  apply: () => true,
  registerDraft: () => true,
};

function ToolbarFixture({
  toolbarActions,
  editing = false,
  selected = true,
  onDownload,
  clipboard = makeClipboard(selected),
  renderToolbar,
}: {
  toolbarActions?: ReactNode;
  editing?: boolean;
  selected?: boolean;
  onDownload: () => void;
  clipboard?: ReturnType<typeof useSpreadsheetClipboard>;
  renderToolbar?: SpreadsheetToolbarRenderer;
}) {
  const [scale, setScale] = useState(1);
  return (
    <SpreadsheetEditingContext.Provider value={editing ? controller : null}>
      <SpreadsheetToolbar
        scale={scale}
        setScale={setScale}
        clipboard={clipboard}
        labels={SPREADSHEET_LABELS}
        onDownload={onDownload}
        toolbarActions={toolbarActions}
        renderToolbar={renderToolbar}
      />
    </SpreadsheetEditingContext.Provider>
  );
}

describe("SpreadsheetToolbar", () => {
  it("keeps the legacy read-only controls and downloads without a slot", () => {
    const onDownload = vi.fn();
    const clipboard = { ...makeClipboard(), selectedRange: range };
    render(<ToolbarFixture onDownload={onDownload} clipboard={clipboard} />);

    const toolbar = screen.getByRole("toolbar", {
      name: SPREADSHEET_LABELS.toolbar,
    });
    fireEvent.click(
      within(toolbar).getByRole("button", { name: SPREADSHEET_LABELS.zoomIn }),
    );
    expect(within(toolbar).getByText("120%")).toBeInTheDocument();
    expect(within(toolbar).getByText("A1:B2")).toBeInTheDocument();
    fireEvent.click(
      within(toolbar).getByRole("button", { name: SPREADSHEET_LABELS.zoomOut }),
    );
    expect(within(toolbar).getByText("100%")).toBeInTheDocument();
    fireEvent.click(
      within(toolbar).getByRole("button", { name: SPREADSHEET_LABELS.copy }),
    );
    expect(clipboard.copySelection).toHaveBeenCalledOnce();
    fireEvent.click(
      within(toolbar).getByRole("button", {
        name: SPREADSHEET_LABELS.download,
      }),
    );
    expect(onDownload).toHaveBeenCalledOnce();
  });

  it("keeps legacy editing without the generic download and disables copy without a selection", () => {
    render(<ToolbarFixture editing selected={false} onDownload={vi.fn()} />);

    const toolbar = screen.getByRole("toolbar", {
      name: SPREADSHEET_LABELS.toolbar,
    });
    expect(
      within(toolbar).queryByRole("button", {
        name: SPREADSHEET_LABELS.download,
      }),
    ).toBeNull();
    expect(
      within(toolbar).getByRole("button", { name: SPREADSHEET_LABELS.copy }),
    ).toBeDisabled();
  });

  it.each([false, true])(
    "renders consumer actions in the toolbar with editing=%s",
    (editing) => {
      const onDownload = vi.fn();
      const onConsumerDownload = vi.fn();
      render(
        <ToolbarFixture
          editing={editing}
          onDownload={onDownload}
          toolbarActions={
            <button onClick={onConsumerDownload}>Descargar copia</button>
          }
        />,
      );

      const toolbar = screen.getByRole("toolbar", {
        name: SPREADSHEET_LABELS.toolbar,
      });
      expect(
        screen.getAllByRole("button", { name: "Descargar copia" }),
      ).toHaveLength(1);
      expect(
        within(toolbar).queryByRole("button", {
          name: SPREADSHEET_LABELS.download,
        }),
      ).toBeNull();
      fireEvent.click(
        within(toolbar).getByRole("button", { name: "Descargar copia" }),
      );
      expect(onConsumerDownload).toHaveBeenCalledOnce();
      expect(onDownload).not.toHaveBeenCalled();
    },
  );

  it("replaces default controls and bounds zoom supplied by a composed toolbar", () => {
    const onDownload = vi.fn();
    const clipboard = { ...makeClipboard(), selectedRange: range };
    render(
      <ToolbarFixture
        onDownload={onDownload}
        clipboard={clipboard}
        toolbarActions={<button>Legacy action</button>}
        renderToolbar={({ scale, setScale }) => (
          <div role="toolbar" aria-label="Consumer controls">
            <span>{Math.round(scale * 100)}%</span>
            <button onClick={() => setScale(-1)}>Minimum</button>
            <button onClick={() => setScale(9)}>Maximum</button>
            <button onClick={() => setScale(1.25)}>Custom</button>
          </div>
        )}
      />,
    );

    const toolbar = screen.getByRole("toolbar", { name: "Consumer controls" });
    expect(
      screen.queryByRole("button", { name: SPREADSHEET_LABELS.copy }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: SPREADSHEET_LABELS.download }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Legacy action" })).toBeNull();
    expect(screen.queryByText("A1:B2")).toBeNull();
    fireEvent.click(within(toolbar).getByRole("button", { name: "Minimum" }));
    expect(within(toolbar).getByText("50%")).toBeInTheDocument();
    fireEvent.click(within(toolbar).getByRole("button", { name: "Maximum" }));
    expect(within(toolbar).getByText("300%")).toBeInTheDocument();
    fireEvent.click(within(toolbar).getByRole("button", { name: "Custom" }));
    expect(within(toolbar).getByText("125%")).toBeInTheDocument();
    expect(onDownload).not.toHaveBeenCalled();
    expect(clipboard.copySelection).not.toHaveBeenCalled();
  });

  it("keeps native grid copy available with a composed toolbar", () => {
    const workbook: SpreadsheetWorkbook = {
      basic: false,
      sheets: [
        {
          name: "Datos",
          cells: { "0:0": { text: "Contenido", style: {} } },
          rowCount: 1,
          columnCount: 1,
          rows: {},
          columns: {},
          merges: [],
          defaultRowHeight: 20,
          defaultColumnWidth: 96,
        },
      ],
    };
    render(
      <SpreadsheetWorkspace
        workbook={workbook}
        labels={SPREADSHEET_LABELS}
        onDownload={vi.fn()}
        renderToolbar={() => (
          <div role="toolbar" aria-label="Consumer controls" />
        )}
      />,
    );
    const grid = screen.getByRole("grid", { name: "Datos" });
    act(() => grid.focus());
    fireEvent.keyDown(grid, { key: "c", ctrlKey: true });
    const setData = vi.fn();
    fireEvent.copy(grid, { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith("text/plain", "Contenido");
    expect(setData).toHaveBeenCalledWith(
      "text/html",
      expect.stringContaining("Contenido"),
    );
    expect(screen.getByText(SPREADSHEET_LABELS.copied)).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });
});

describe("FileXlsxDocumentEditor toolbar actions", () => {
  it.each([true, false])(
    "forwards actions through the workspace when readOnly=%s",
    async (readOnly) => {
      const onEdit = vi.fn();
      const onDownload = vi.fn();
      render(
        <FileXlsxDocumentEditor
          file={new File([], "Budget.xlsx")}
          readOnly={readOnly}
          toolbarActions={
            <>
              <span role="status">En directo</span>
              <button>Personas en el documento (2)</button>
              <button onClick={onEdit}>Editar documento</button>
              <button onClick={onDownload}>Descargar copia</button>
            </>
          }
        />,
      );

      const toolbar = await screen.findByRole("toolbar", {
        name: SPREADSHEET_LABELS.toolbar,
      });
      expect(within(toolbar).getByRole("status")).toHaveTextContent(
        "En directo",
      );
      expect(
        within(toolbar).getByRole("button", {
          name: "Personas en el documento (2)",
        }),
      ).toBeInTheDocument();
      expect(
        screen.getAllByRole("button", { name: "Descargar copia" }),
      ).toHaveLength(1);
      expect(
        within(toolbar).queryByRole("button", {
          name: SPREADSHEET_LABELS.download,
        }),
      ).toBeNull();
      fireEvent.click(
        within(toolbar).getByRole("button", { name: "Editar documento" }),
      );
      fireEvent.click(
        within(toolbar).getByRole("button", { name: "Descargar copia" }),
      );
      expect(onEdit).toHaveBeenCalledOnce();
      expect(onDownload).toHaveBeenCalledOnce();
    },
  );
});
