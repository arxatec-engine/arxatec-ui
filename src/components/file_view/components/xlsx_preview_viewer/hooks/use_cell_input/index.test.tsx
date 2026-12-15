import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useLayoutEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SpreadsheetCellInput } from "../../components/cell_input";
import { SpreadsheetEditingCell } from "../../components/editing_cell";
import { SpreadsheetFormulaBar } from "../../components/formula_bar";
import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import { SPREADSHEET_LABELS } from "../../constants/labels";
import { SpreadsheetAdvancedContext } from "../../contexts/advanced";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import type { WorkbookSheetView } from "../../engine/domain/view.js";
import { openWithExcel, workbookFixture } from "../../engine/test/fixtures.js";
import type {
  SpreadsheetGridView,
  SpreadsheetSelection,
  SpreadsheetSheet,
} from "../../types";
import type {
  SpreadsheetCollaboration,
  SpreadsheetSynchronization,
} from "../../types/collaboration";
import type {
  FileXlsxDocumentEditorProps,
  SpreadsheetEditorHandle,
} from "../../types/editing";
import type {
  SpreadsheetEngineCommand,
  SpreadsheetEngineResult,
} from "../../types/engine";
import type { SpreadsheetCellDraft } from "../../types/interaction";
import { SpreadsheetWorkerClient } from "../../worker/client";
import { SpreadsheetWorkerSession } from "../../worker/session";
import { axis } from "../../utilities/grid_layout";
import { useGridEditing } from "../use_grid_editing";
import { useSpreadsheetEditor } from "../use_spreadsheet_editor";

const initial: SpreadsheetSynchronization = {
  generation: "generation-one",
  sequence: 0,
  snapshotSequence: 0,
  updates: [],
};

const view = (
  deleted = false,
  pending: string[] = [],
  value: string | number = "Before",
): SpreadsheetEngineResult => {
  const objects = { charts: [], images: [], pivots: [] };
  const sheets: WorkbookSheetView[] = [
    {
      id: "sheet-1",
      name: "Datos",
      state: "visible" as const,
      rows: deleted ? [] : ["row-1"],
      columns: ["column-1"],
      nextRow: 1,
      nextColumn: 1,
      rowCount: 1,
      columnCount: 1,
      defaultRowHeight: 20,
      defaultColumnWidth: 80,
      rowDimensions: {},
      columnDimensions: {},
      merges: [],
      cells: deleted
        ? {}
        : { "0:0": { value, text: String(value), format: {}, appearance: {} } },
    },
  ];
  return {
    kind: "view",
    media: [],
    pending,
    view: {
      revision: 0,
      cells: [],
      objects,
      calculationPending: false,
      protectedRanges: [],
      full: { sheets, objects, calculationPending: false, protectedRanges: [] },
    },
  };
};

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
};

function CellHarness({
  props,
  close,
  onHandle,
}: {
  props: FileXlsxDocumentEditorProps;
  close: () => void;
  onHandle: (handle: SpreadsheetEditorHandle) => void;
}) {
  const editor = useSpreadsheetEditor(props);
  useLayoutEffect(() => onHandle(editor.handle), [onHandle, editor.handle]);
  const [draft, setDraft] = useState<SpreadsheetCellDraft | null>(null);
  if (!editor.workbook || !editor.controller) return <span>Loading</span>;
  const controller = editor.controller;
  return (
    <div role="grid" tabIndex={0}>
      <button
        onClick={() => setDraft(controller.beginCell?.("Datos", 0, 0) ?? null)}
      >
        Edit
      </button>
      {editor.editError && <span role="alert">Edit failed</span>}
      {draft && (
        <SpreadsheetCellInput
          sheet="Datos"
          editing={{
            draft,
            row: 0,
            column: 0,
            initialValue: "Before",
            originalValue: "Before",
            controller,
            close: () => {
              close();
              setDraft(null);
            },
          }}
        />
      )}
    </div>
  );
}

function EditableGrid({ sheet }: { sheet: SpreadsheetSheet }) {
  const [selection, select] = useState<SpreadsheetSelection | null>({
    anchor: { row: 0, column: 0 },
    focus: { row: 0, column: 0 },
  });
  const editor = useGridEditing(sheet, selection, select);
  const grid: SpreadsheetGridView = {
    id: "test-grid",
    sheet,
    scale: 1,
    range: null,
    labels: SPREADSHEET_LABELS,
    editing: editor.editing,
    layout: {
      rows: axis(1, sheet.rows, sheet.defaultRowHeight, 1),
      columns: axis(1, sheet.columns, sheet.defaultColumnWidth, 1),
      rowCount: 1,
      columnCount: 1,
      virtualRows: [],
      virtualColumns: [],
      visibleMerges: [],
      renderedRows: [],
    },
  };
  return (
    <div
      role="grid"
      tabIndex={0}
      onKeyDown={(event) => editor.onKeyDown(event)}
    >
      <SpreadsheetEditingCell grid={grid} />
    </div>
  );
}

function GridHarness({
  props,
  onHandle,
  showGrid,
  showFormula = false,
}: {
  props: FileXlsxDocumentEditorProps;
  onHandle: (handle: SpreadsheetEditorHandle) => void;
  showGrid: boolean;
  showFormula?: boolean;
}) {
  const editor = useSpreadsheetEditor(props);
  useLayoutEffect(() => onHandle(editor.handle), [onHandle, editor.handle]);
  if (!editor.workbook) return <span>Loading</span>;
  return (
    <SpreadsheetEditingContext.Provider value={editor.controller}>
      <SpreadsheetAdvancedContext.Provider value={editor.advanced}>
        {showGrid && <EditableGrid sheet={editor.workbook.sheets[0]} />}
        {showFormula && (
          <SpreadsheetFormulaBar
            sheet={editor.workbook.sheets[0]}
            selection={{
              anchor: { row: 0, column: 0 },
              focus: { row: 0, column: 0 },
            }}
          />
        )}
      </SpreadsheetAdvancedContext.Provider>
    </SpreadsheetEditingContext.Provider>
  );
}

function StandaloneDraftOwners({ file }: { file: File }) {
  const editor = useSpreadsheetEditor({ file });
  const [owner] = useState(() => ({}));
  const [otherOwner] = useState(() => ({}));
  if (!editor.workbook || !editor.controller) return <span>Loading</span>;
  const controller = editor.controller;
  return (
    <>
      <button onClick={() => controller.registerDraft(() => true, true, owner)}>
        Register dirty draft
      </button>
      <button onClick={() => controller.registerDraft(null, false, owner)}>
        Clear draft
      </button>
      <button disabled={!controller.canRegisterDraft?.(otherOwner)}>
        Other owner
      </button>
    </>
  );
}

function setup(
  grid = false,
  initialValue: string | number = "Before",
  showFormula = false,
) {
  const local = deferred<void>();
  const remote = deferred<void>();
  const submit = vi.fn(() => new Promise<SpreadsheetSynchronization>(() => {}));
  const busy = vi.fn();
  const onChange = vi.fn();
  let listener: ((state: SpreadsheetSynchronization) => void) | undefined;
  let deleted = false;
  let value = initialValue;
  let queue = Promise.resolve();
  const request = vi.fn(
    (command: SpreadsheetEngineCommand): Promise<SpreadsheetEngineResult> => {
      const result = queue.then(async (): Promise<SpreadsheetEngineResult> => {
        if (command.kind === "synchronize") {
          await remote.promise;
          const operation = command.state.updates.flatMap(
            (entry) => entry.batch.transaction.operations,
          )[0];
          if (operation?.kind === "axis_remove") deleted = true;
          if (operation?.kind === "cell") {
            const number = Number(operation.input);
            value =
              operation.input.trim() && Number.isFinite(number)
                ? number
                : operation.input;
          }
          return view(deleted, [], value);
        }
        if (command.kind === "apply") {
          await local.promise;
          if (deleted) throw new Error("SPREADSHEET_CELL_MISSING");
          const operation = command.batch.transaction.operations[0];
          if (operation.kind === "cell") {
            const number = Number(operation.input);
            value =
              operation.input.trim() && Number.isFinite(number)
                ? number
                : operation.input;
          }
          const accepted = view(false, [command.batch.transaction.id], value);
          if (accepted.kind !== "view") throw new Error("Expected view");
          return { ...accepted, batch: command.batch };
        }
        if (command.kind === "export" || command.kind === "exportRecovery")
          return {
            kind: "export",
            bytes: Uint8Array.from(new TextEncoder().encode(String(value))),
          };
        return view(deleted, [], value);
      });
      queue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  );
  vi.spyOn(SpreadsheetWorkerClient, "create").mockResolvedValue({
    request,
    destroy: vi.fn(),
  });
  const collaboration: SpreadsheetCollaboration = {
    initial,
    submit,
    onBusyChange: busy,
    subscribe: (callback) => {
      listener = callback;
      return () => {
        listener = undefined;
      };
    },
  };
  const file = new File(["xlsx"], "test.xlsx");
  Object.defineProperty(file, "arrayBuffer", {
    value: async () => new Uint8Array([1]).buffer,
  });
  const close = vi.fn();
  const handle: { current: SpreadsheetEditorHandle | null } = { current: null };
  const onHandle = (next: SpreadsheetEditorHandle) => {
    handle.current = next;
  };
  let showGrid = true;
  let currentReadOnly = false;
  const component = (readOnly: boolean) => {
    const props = { file, collaboration, readOnly, onChange };
    return grid ? (
      <GridHarness
        props={props}
        onHandle={onHandle}
        showGrid={showGrid}
        showFormula={showFormula}
      />
    ) : (
      <CellHarness props={props} close={close} onHandle={onHandle} />
    );
  };
  const rendered = render(component(false));
  return {
    local,
    remote,
    request,
    submit,
    busy,
    onChange,
    close,
    rendered,
    handle,
    readOnly: (value: boolean) => {
      currentReadOnly = value;
      rendered.rerender(component(value));
    },
    unmountGrid: () => {
      showGrid = false;
      rendered.rerender(component(currentReadOnly));
    },
    receive: (state: SpreadsheetSynchronization) => {
      if (!listener) throw new Error("Expected collaboration subscription");
      listener(state);
    },
  };
}

afterEach(() => vi.restoreAllMocks());

describe("cell draft and worker acceptance", () => {
  it("reacts to standalone draft ownership without an edit or projection change", async () => {
    const request = vi.fn(async () => view(false, [], 12));
    vi.spyOn(SpreadsheetWorkerClient, "create").mockResolvedValue({
      request,
      destroy: vi.fn(),
    });
    const file = new File(["xlsx"], "standalone.xlsx");
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => new Uint8Array([1]).buffer,
    });
    render(<StandaloneDraftOwners file={file} />);
    const otherOwner = await screen.findByRole("button", {
      name: "Other owner",
    });
    expect(otherOwner).toBeEnabled();

    fireEvent.click(
      screen.getByRole("button", { name: "Register dirty draft" }),
    );
    expect(otherOwner).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Clear draft" }));
    expect(otherOwner).toBeEnabled();
    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "open" }),
    );
  });

  it.each([
    { result: "false", editable: true, dirty: false },
    { result: "false", editable: false, dirty: true },
    { result: "rejected", editable: true, dirty: true },
  ] as const)(
    "keeps dirty=$dirty after $result for a reverted draft with editable=$editable",
    async ({ result, editable, dirty }) => {
      const pending = deferred<boolean>();
      const registerDraft = vi.fn();
      const commitAsync = vi.fn(() => pending.promise);
      const close = vi.fn();
      const draft: SpreadsheetCellDraft = {
        id: "sheet-1/row-1/column-1",
        position: () => ({ sheet: "Datos", row: 0, column: 0 }),
        commit: () => true,
        commitAsync,
        canEdit: () => editable,
      };
      render(
        <SpreadsheetCellInput
          sheet="Datos"
          editing={{
            draft,
            row: 0,
            column: 0,
            initialValue: "12",
            originalValue: "12",
            close,
            controller: {
              apply: () => true,
              registerDraft,
              labels: SPREADSHEET_EDITOR_LABELS,
            },
          }}
        />,
      );
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "13" } });
      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.change(input, { target: { value: "12" } });
      expect(registerDraft).toHaveBeenLastCalledWith(
        expect.any(Function),
        true,
      );

      await act(async () => {
        if (result === "rejected")
          pending.reject(new Error("WORKER_RESULT_UNKNOWN"));
        else pending.resolve(false);
      });
      expect(input).toHaveValue("12");
      expect(registerDraft).toHaveBeenLastCalledWith(
        expect.any(Function),
        dirty,
      );
      expect(commitAsync).toHaveBeenCalledOnce();
      expect(close).not.toHaveBeenCalled();
    },
  );

  it("keeps the input until the local worker accepts, without waiting for server confirmation", async () => {
    const harness = setup();
    try {
      fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "Local draft" } });
      fireEvent.keyDown(input, { key: "Enter" });
      expect(harness.close).not.toHaveBeenCalled();
      expect(input).toHaveValue("Local draft");
      expect(harness.busy).toHaveBeenLastCalledWith(true);
      fireEvent.blur(input);
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(1);

      await act(async () => {
        harness.local.resolve();
      });
      await waitFor(() => expect(harness.close).toHaveBeenCalledOnce());
      await waitFor(() => expect(harness.submit).toHaveBeenCalledOnce());
      expect(
        screen.queryByRole("textbox", { name: "Edit cell" }),
      ).not.toBeInTheDocument();
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("keeps the dirty text when a queued remote deletion makes local acceptance fail", async () => {
    const harness = setup();
    try {
      fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "Unsent draft" } });
      act(() =>
        harness.receive({
          ...initial,
          sequence: 1,
          updates: [
            {
              sequence: 1,
              batch: {
                transaction: {
                  id: "delete-row",
                  operations: [
                    {
                      kind: "axis_remove",
                      sheetId: "sheet-1",
                      axis: "row",
                      ids: ["row-1"],
                    },
                  ],
                },
                media: [],
              },
            },
          ],
        }),
      );
      fireEvent.keyDown(input, { key: "Enter" });
      expect(harness.close).not.toHaveBeenCalled();
      expect(input).toHaveValue("Unsent draft");

      await act(async () => {
        harness.remote.resolve();
        harness.local.resolve();
      });
      await screen.findByRole("alert");
      expect(screen.getByRole("textbox", { name: "Edit cell" })).toHaveValue(
        "Unsent draft",
      );
      expect(harness.close).not.toHaveBeenCalled();
      expect(harness.submit).not.toHaveBeenCalled();
      expect(harness.busy).toHaveBeenLastCalledWith(true);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("preserves newer typing when an earlier value is accepted by the worker", async () => {
    const harness = setup();
    try {
      fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "First value" } });
      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.change(input, { target: { value: "Newer value" } });

      await act(async () => {
        harness.local.resolve();
      });
      await waitFor(() => expect(harness.submit).toHaveBeenCalledOnce());
      expect(harness.close).not.toHaveBeenCalled();
      expect(input).toHaveValue("Newer value");
      expect(harness.busy).toHaveBeenLastCalledWith(true);

      fireEvent.keyDown(input, { key: "Enter" });
      await waitFor(() => expect(harness.close).toHaveBeenCalledOnce());
      const applied = harness.request.mock.calls.flatMap(([command]) =>
        command.kind === "apply"
          ? [command.batch.transaction.operations[0]]
          : [],
      );
      expect(applied).toMatchObject([
        {
          kind: "cell",
          address: { sheetId: "sheet-1", rowId: "row-1", columnId: "column-1" },
          input: "First value",
        },
        {
          kind: "cell",
          address: { sheetId: "sheet-1", rowId: "row-1", columnId: "column-1" },
          input: "Newer value",
        },
      ]);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("keeps a dirty draft read-only while disconnected and commits it after reconnecting", async () => {
    const harness = setup(true);
    try {
      const grid = await screen.findByRole("grid");
      fireEvent.keyDown(grid, { key: "F2" });
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "Offline draft" } });
      expect(harness.busy).toHaveBeenLastCalledWith(true);

      harness.readOnly(true);
      expect(screen.getByRole("textbox", { name: "Edit cell" })).toBe(input);
      expect(input).toHaveValue("Offline draft");
      expect(input).toHaveAttribute("readonly");
      fireEvent.keyDown(input, { key: "Enter" });
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(0);
      expect(harness.busy).toHaveBeenLastCalledWith(true);

      harness.readOnly(false);
      expect(screen.getByRole("textbox", { name: "Edit cell" })).toBe(input);
      expect(input).not.toHaveAttribute("readonly");
      fireEvent.keyDown(input, { key: "Enter" });
      await act(async () => {
        harness.local.resolve();
      });
      await waitFor(() =>
        expect(
          screen.queryByRole("textbox", { name: "Edit cell" }),
        ).not.toBeInTheDocument(),
      );
      const applied = harness.request.mock.calls.flatMap(([command]) =>
        command.kind === "apply"
          ? [command.batch.transaction.operations[0]]
          : [],
      );
      expect(applied).toMatchObject([
        {
          kind: "cell",
          address: { sheetId: "sheet-1", rowId: "row-1", columnId: "column-1" },
          input: "Offline draft",
        },
      ]);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("closes an accepted cell and permits recovery when onChange throws on registration and cleanup", async () => {
    const harness = setup(true, 12);
    try {
      const grid = await screen.findByRole("grid");
      const callsBefore = harness.onChange.mock.calls.length;
      const failure = new Error("CHANGE_OBSERVER_FAILED");
      harness.onChange.mockImplementation(() => {
        throw failure;
      });
      fireEvent.keyDown(grid, { key: "F2" });
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "13" } });
      fireEvent.keyDown(input, { key: "Enter" });
      await act(async () => {
        harness.local.resolve();
      });

      await waitFor(() =>
        expect(
          screen.queryByRole("textbox", { name: "Edit cell" }),
        ).not.toBeInTheDocument(),
      );
      expect(
        harness.onChange.mock.calls.length - callsBefore,
      ).toBeGreaterThanOrEqual(4);
      expect(harness.busy).toHaveBeenLastCalledWith(false);
      expect(harness.handle.current!.getRevision()).toBe(1);
      const recovered = await harness.handle.current!.saveRecovery!();
      expect(new TextDecoder().decode(recovered)).toBe("13");
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(1);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("keeps an unmounted input registered and saves the revision after local acceptance", async () => {
    const harness = setup(true);
    try {
      fireEvent.keyDown(await screen.findByRole("grid"), { key: "F2" });
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "Recover after unmount" } });
      harness.unmountGrid();
      expect(input).not.toBeInTheDocument();
      expect(harness.busy).toHaveBeenLastCalledWith(true);
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(0);

      let revision: number | null | undefined;
      let saving!: Promise<Uint8Array<ArrayBuffer>>;
      act(() => {
        revision = harness.handle.current!.getRevision();
        saving = harness.handle.current!.save();
      });
      expect(revision).toBe(1);
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(1);
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "export",
        ),
      ).toHaveLength(0);

      let bytes!: Uint8Array<ArrayBuffer>;
      await act(async () => {
        harness.local.resolve();
        bytes = await saving;
      });
      expect(new TextDecoder().decode(bytes)).toBe("Recover after unmount");
      expect(harness.handle.current!.getRevision()).toBe(revision);
      const applied = harness.request.mock.calls.flatMap(([command]) =>
        command.kind === "apply"
          ? [command.batch.transaction.operations[0]]
          : [],
      );
      expect(applied).toMatchObject([
        {
          kind: "cell",
          address: { sheetId: "sheet-1", rowId: "row-1", columnId: "column-1" },
          input: "Recover after unmount",
        },
      ]);
      expect(harness.busy).toHaveBeenLastCalledWith(false);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("does not export after getRevision starts a commit rejected by the local worker", async () => {
    const harness = setup();
    try {
      fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "Keep rejected draft" } });
      act(() =>
        harness.receive({
          ...initial,
          sequence: 1,
          updates: [
            {
              sequence: 1,
              batch: {
                transaction: {
                  id: "delete-row",
                  operations: [
                    {
                      kind: "axis_remove",
                      sheetId: "sheet-1",
                      axis: "row",
                      ids: ["row-1"],
                    },
                  ],
                },
                media: [],
              },
            },
          ],
        }),
      );

      let revision: number | null | undefined;
      let outcome!: Promise<unknown>;
      act(() => {
        revision = harness.handle.current!.getRevision();
        outcome = harness.handle.current!.save().then(
          () => null,
          (error: unknown) => error,
        );
      });
      expect(revision).toBe(1);
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(1);
      let failure: unknown;
      await act(async () => {
        harness.remote.resolve();
        harness.local.resolve();
        failure = await outcome;
      });
      expect(failure).toEqual(
        expect.objectContaining({ message: "SPREADSHEET_NOT_READY" }),
      );
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "export",
        ),
      ).toHaveLength(0);
      expect(input).toHaveValue("Keep rejected draft");
      expect(harness.close).not.toHaveBeenCalled();
      expect(harness.busy).toHaveBeenLastCalledWith(true);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("keeps a return to the original value dirty after the preceding value is accepted", async () => {
    const harness = setup(true, 12);
    try {
      fireEvent.keyDown(await screen.findByRole("grid"), { key: "F2" });
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      expect(input).toHaveValue("12");
      fireEvent.change(input, { target: { value: "13" } });
      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.change(input, { target: { value: "12" } });

      await act(async () => {
        harness.local.resolve();
      });
      await waitFor(() => expect(harness.submit).toHaveBeenCalledOnce());
      expect(input).toHaveValue("12");
      expect(harness.busy).toHaveBeenLastCalledWith(true);

      fireEvent.keyDown(input, { key: "Enter" });
      await waitFor(() =>
        expect(
          screen.queryByRole("textbox", { name: "Edit cell" }),
        ).not.toBeInTheDocument(),
      );
      const applied = harness.request.mock.calls.flatMap(([command]) =>
        command.kind === "apply"
          ? [command.batch.transaction.operations[0]]
          : [],
      );
      expect(applied).toMatchObject([
        { kind: "cell", input: "13" },
        { kind: "cell", input: "12" },
      ]);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("closes an unchanged F2 input without overwriting a remote edit", async () => {
    const harness = setup(true, 12, true);
    try {
      fireEvent.keyDown(await screen.findByRole("grid"), { key: "F2" });
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      expect(input).toHaveValue("12");
      act(() =>
        harness.receive({
          ...initial,
          sequence: 1,
          updates: [
            {
              sequence: 1,
              batch: {
                transaction: {
                  id: "remote-cell",
                  operations: [
                    {
                      kind: "cell",
                      address: {
                        sheetId: "sheet-1",
                        rowId: "row-1",
                        columnId: "column-1",
                      },
                      input: "99",
                    },
                  ],
                },
                media: [],
              },
            },
          ],
        }),
      );
      await act(async () => {
        harness.remote.resolve();
      });
      await waitFor(() =>
        expect(screen.getByRole("textbox", { name: "Formula" })).toHaveValue(
          "99",
        ),
      );
      expect(input).toHaveValue("12");

      fireEvent.keyDown(input, { key: "Enter" });
      await waitFor(() =>
        expect(
          screen.queryByRole("textbox", { name: "Edit cell" }),
        ).not.toBeInTheDocument(),
      );
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(0);
      expect(screen.getByRole("textbox", { name: "Formula" })).toHaveValue(
        "99",
      );
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("does not let the formula bar replace a cell draft awaiting local acceptance", async () => {
    const harness = setup(true, 12, true);
    try {
      fireEvent.keyDown(await screen.findByRole("grid"), { key: "F2" });
      const cell = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(cell, { target: { value: "13" } });
      fireEvent.keyDown(cell, { key: "Enter" });

      const formula = screen.getByRole("textbox", { name: "Formula" });
      fireEvent.focus(formula);
      fireEvent.change(formula, { target: { value: "99" } });
      let saving!: Promise<Uint8Array<ArrayBuffer>>;
      act(() => {
        saving = harness.handle.current!.save();
      });
      const outcome = saving.then(
        (bytes) => bytes,
        (error: unknown) => error,
      );
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(1);
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "export",
        ),
      ).toHaveLength(0);

      let saved: unknown;
      await act(async () => {
        harness.local.resolve();
        saved = await outcome;
      });
      expect(saved).toBeInstanceOf(Uint8Array);
      expect(new TextDecoder().decode(saved as Uint8Array)).toBe("13");
      const applied = harness.request.mock.calls.flatMap(([command]) =>
        command.kind === "apply"
          ? [command.batch.transaction.operations[0]]
          : [],
      );
      expect(applied).toMatchObject([{ kind: "cell", input: "13" }]);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("exports recovery from accepted state without submitting or clearing a dirty draft", async () => {
    const harness = setup();
    try {
      fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "Unsubmitted text" } });
      let recovering!: Promise<Uint8Array<ArrayBuffer>>;
      act(() => {
        recovering = harness.handle.current!.saveRecovery!();
      });
      const outcome = recovering.then(
        (bytes) => bytes,
        (error: unknown) => error,
      );
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(0);
      const result = await outcome;
      expect(result).toBeInstanceOf(Uint8Array);
      expect(new TextDecoder().decode(result as Uint8Array)).toBe("Before");
      expect(harness.request).toHaveBeenCalledWith({ kind: "exportRecovery" });
      expect(input).toHaveValue("Unsubmitted text");
      expect(harness.busy).toHaveBeenLastCalledWith(true);
      expect(harness.close).not.toHaveBeenCalled();
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("recovers the first accepted value while preserving newer text typed during its request", async () => {
    const harness = setup(true, 12);
    try {
      fireEvent.keyDown(await screen.findByRole("grid"), { key: "F2" });
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      fireEvent.change(input, { target: { value: "13" } });
      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.change(input, { target: { value: "14" } });

      let recovering!: Promise<Uint8Array<ArrayBuffer>>;
      act(() => {
        recovering = harness.handle.current!.saveRecovery!();
      });
      const outcome = recovering.then(
        (bytes) => bytes,
        (error: unknown) => error,
      );
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(1);
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "exportRecovery",
        ),
      ).toHaveLength(0);
      let result: unknown;
      await act(async () => {
        harness.local.resolve();
        result = await outcome;
      });
      expect(result).toBeInstanceOf(Uint8Array);
      expect(new TextDecoder().decode(result as Uint8Array)).toBe("13");
      expect(input).toHaveValue("14");
      expect(harness.busy).toHaveBeenLastCalledWith(true);
      expect(
        harness.request.mock.calls.filter(
          ([command]) => command.kind === "apply",
        ),
      ).toHaveLength(1);
    } finally {
      harness.local.resolve();
      harness.remote.resolve();
      harness.rendered.unmount();
    }
  });

  it("exports the accepted draft at the revision returned before save", async () => {
    await import("../../engine/formulas/runtime.js");
    const source = await workbookFixture();
    const session = new SpreadsheetWorkerSession();
    const local = deferred<void>();
    let queue = Promise.resolve();
    const request = vi.fn(
      (command: SpreadsheetEngineCommand): Promise<SpreadsheetEngineResult> => {
        const result = queue.then(async () => {
          if (command.kind === "apply") await local.promise;
          return session.execute(command);
        });
        queue = result.then(
          () => undefined,
          () => undefined,
        );
        return result;
      },
    );
    vi.spyOn(SpreadsheetWorkerClient, "create").mockResolvedValue({
      request,
      destroy: vi.fn(),
    });
    const file = new File(["xlsx"], "fixture.xlsx");
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => source.buffer,
    });
    const handle: { current: SpreadsheetEditorHandle | null } = {
      current: null,
    };
    const onHandle = (next: SpreadsheetEditorHandle) => {
      handle.current = next;
    };
    const rendered = render(
      <GridHarness props={{ file }} onHandle={onHandle} showGrid />,
    );
    try {
      const grid = await screen.findByRole("grid", {}, { timeout: 10000 });
      await waitFor(() => expect(handle.current!.getRevision()).toBe(0));
      fireEvent.keyDown(grid, { key: "F2" });
      const input = screen.getByRole("textbox", { name: "Edit cell" });
      expect(input).toHaveValue("'Item");
      fireEvent.change(input, { target: { value: "Accepted in XLSX" } });

      let revision: number | null | undefined;
      let saving!: Promise<Uint8Array<ArrayBuffer>>;
      act(() => {
        revision = handle.current!.getRevision();
        saving = handle.current!.save();
      });
      expect(revision).toBe(1);
      expect(
        request.mock.calls.filter(([command]) => command.kind === "apply"),
      ).toHaveLength(1);
      expect(
        request.mock.calls.filter(([command]) => command.kind === "export"),
      ).toHaveLength(0);

      let bytes!: Uint8Array<ArrayBuffer>;
      await act(async () => {
        local.resolve();
        bytes = await saving;
      });
      expect(handle.current!.getRevision()).toBe(revision);
      const workbook = await openWithExcel(bytes);
      expect(workbook.getWorksheet("Datos")?.getCell("A1").value).toBe(
        "Accepted in XLSX",
      );
    } finally {
      local.resolve();
      rendered.unmount();
    }
  }, 15000);
});
