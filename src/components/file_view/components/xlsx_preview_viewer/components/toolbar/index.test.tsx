import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import { SPREADSHEET_LABELS } from "../../constants/labels";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type { useSpreadsheetClipboard } from "../../hooks/use_spreadsheet_clipboard";
import type { SpreadsheetEditorController } from "../../types/interaction";
import { FileXlsxDocumentEditor } from "../document_editor";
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
}: {
  toolbarActions?: ReactNode;
  editing?: boolean;
  selected?: boolean;
  onDownload: () => void;
  clipboard?: ReturnType<typeof useSpreadsheetClipboard>;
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
      />
    </SpreadsheetEditingContext.Provider>
  );
}

describe("SpreadsheetToolbar", () => {
  it("keeps the legacy read-only controls and downloads without a slot", () => {
    const onDownload = vi.fn();
    const clipboard = makeClipboard();
    render(<ToolbarFixture onDownload={onDownload} clipboard={clipboard} />);

    const toolbar = screen.getByRole("toolbar", {
      name: SPREADSHEET_LABELS.toolbar,
    });
    fireEvent.click(
      within(toolbar).getByRole("button", { name: SPREADSHEET_LABELS.zoomIn }),
    );
    expect(within(toolbar).getByText("120%")).toBeInTheDocument();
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
