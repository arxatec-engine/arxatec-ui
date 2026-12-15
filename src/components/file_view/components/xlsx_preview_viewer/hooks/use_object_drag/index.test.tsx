import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SpreadsheetObjectLayer } from "../../components/object_layer";
import { SPREADSHEET_ADVANCED_LABELS } from "../../constants/advanced";
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from "../../constants/grid";
import {
  SpreadsheetAdvancedContext,
  type SpreadsheetAdvancedController,
} from "../../contexts/advanced";
import type { WorkbookImage } from "../../engine/domain/types.js";
import type { SpreadsheetGridLayout, SpreadsheetSheet } from "../../types";
import { spreadsheetAddress } from "../../utilities/editor/address";
import type { SpreadsheetIdentity } from "../../utilities/editor/projection";
import { axis } from "../../utilities/grid_layout";

// JSDOM does not implement pointer events or pointer capture.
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

beforeEach(() => vi.stubGlobal("PointerEvent", TestPointerEvent));
afterEach(() => vi.unstubAllGlobals());

const sheet: SpreadsheetSheet = {
  id: "data",
  name: "Data",
  rowCount: 8,
  columnCount: 8,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  rows: { 0: { size: 15 }, 1: { size: 25 } },
  columns: { 0: { size: 60 }, 1: { size: 100 } },
  merges: [],
  cells: {},
};
const identity: SpreadsheetIdentity = {
  id: "data",
  name: "Data",
  state: "visible",
  rows: ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8"],
  columns: ["a", "b", "c", "d", "e", "f", "g", "h"],
  nextRow: 8,
  nextColumn: 8,
  rowCount: 8,
  columnCount: 8,
  defaultRowHeight: 20,
  defaultColumnWidth: 80,
  merges: [],
};
const image: WorkbookImage = {
  id: "image-1",
  sheetId: "data",
  mediaId: "media-1",
  rowId: "r2",
  columnId: "b",
  offsetX: 12,
  offsetY: 3,
  width: 120,
  height: 60,
  description: "Original picture",
  crop: { left: 0.1, top: 0, right: 0, bottom: 0.1 },
};

function setup(scale: number, readOnly = false) {
  let settle: (value: boolean) => void = () => {
    throw new Error("The deferred apply was not initialized");
  };
  const pending = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  const apply = vi.fn<SpreadsheetAdvancedController["apply"]>(() => pending);
  const layout: SpreadsheetGridLayout = {
    rows: axis(8, sheet.rows, sheet.defaultRowHeight, scale),
    columns: axis(8, sheet.columns, sheet.defaultColumnWidth, scale),
    rowCount: 8,
    columnCount: 8,
    virtualRows: [],
    virtualColumns: [],
    visibleMerges: [],
    renderedRows: [],
  };
  const view = (picture: WorkbookImage) => {
    const editor: SpreadsheetAdvancedController = {
      identities: [identity],
      workbook: { basic: false, sheets: [sheet] },
      objects: { images: [picture], charts: [], pivots: [] },
      protectedRanges: [],
      labels: SPREADSHEET_ADVANCED_LABELS,
      readOnly,
      media: { "media-1": "data:image/png;base64,AA==" },
      peers: [],
      address: spreadsheetAddress,
      reportError: vi.fn(),
      apply,
    };
    return (
      <SpreadsheetAdvancedContext.Provider value={editor}>
        <SpreadsheetObjectLayer sheet={sheet} layout={layout} scale={scale} />
      </SpreadsheetAdvancedContext.Provider>
    );
  };
  const rendered = render(view(image));
  const frame = screen.getByRole("img", { name: image.description })
    .closest<HTMLElement>('[data-slot="spreadsheet-object"]');
  if (!frame) throw new Error("The picture frame was not rendered");
  Object.defineProperties(frame, {
    setPointerCapture: { configurable: true, value: vi.fn() },
    hasPointerCapture: { configurable: true, value: vi.fn(() => true) },
    releasePointerCapture: { configurable: true, value: vi.fn() },
  });
  return {
    frame,
    apply,
    settle,
    pending,
    update: (picture: WorkbookImage) => rendered.rerender(view(picture)),
  };
}

function pointer(
  frame: HTMLElement,
  type: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel",
  x: number,
  y: number,
) {
  fireEvent[type](frame, {
    button: 0,
    buttons: type === "pointerUp" || type === "pointerCancel" ? 0 : 1,
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
    clientX: x,
    clientY: y,
  });
}

function expectPosition(frame: HTMLElement, scale: number, x: number, y: number) {
  expect(frame).toHaveStyle({
    left: `${ROW_HEADER_WIDTH + x * scale}px`,
    top: `${HEADER_HEIGHT + y * scale}px`,
  });
}

describe("picture dragging through the object frame", () => {
  it("selects without applying or becoming busy when the pointer does not move", () => {
    const { frame, apply } = setup(1);
    pointer(frame, "pointerDown", 100, 100);
    expect(frame).not.toHaveAttribute("aria-busy", "true");
    pointer(frame, "pointerUp", 100, 100);
    expect(frame).toHaveAttribute("data-selected", "true");
    expect(frame).not.toHaveAttribute("aria-busy", "true");
    expectPosition(frame, 1, 72, 18);
    expect(apply).not.toHaveBeenCalled();
  });

  it.each([0.5, 1, 1.5])(
    "preserves the exact placement at scale %s until the projection confirms it",
    async (scale) => {
      const { frame, apply, pending, settle, update } = setup(scale);
      expectPosition(frame, scale, 72, 18);
      pointer(frame, "pointerDown", 100, 100);
      pointer(frame, "pointerMove", 100 + 105.5 * scale, 100 + 44.25 * scale);
      expect(apply).not.toHaveBeenCalled();
      expectPosition(frame, scale, 177.5, 62.25);
      pointer(frame, "pointerUp", 100 + 105.5 * scale, 100 + 44.25 * scale);

      const moved: WorkbookImage = {
        ...image,
        rowId: "r4",
        columnId: "c",
        offsetX: 17.5,
        offsetY: 2.25,
      };
      expect(apply).toHaveBeenCalledOnce();
      expect(apply).toHaveBeenCalledWith({
        operations: [{ kind: "image_set", image: moved, requireExisting: true }],
      });
      expectPosition(frame, scale, 177.5, 62.25);
      await act(async () => {
        update(moved);
        settle(true);
        await pending;
      });
      expectPosition(frame, scale, 177.5, 62.25);
      expect(apply).toHaveBeenCalledOnce();
    },
  );

  it("keeps the released position while apply is pending and restores it on rejection", async () => {
    const { frame, apply, pending, settle } = setup(1);
    pointer(frame, "pointerDown", 100, 100);
    pointer(frame, "pointerMove", 205.5, 144.25);
    pointer(frame, "pointerUp", 205.5, 144.25);
    expect(apply).toHaveBeenCalledOnce();
    expectPosition(frame, 1, 177.5, 62.25);
    await act(async () => {
      settle(false);
      await pending;
    });
    expectPosition(frame, 1, 72, 18);
  });

  it("cancels a drag without applying a mutation", () => {
    const { frame, apply } = setup(1);
    pointer(frame, "pointerDown", 100, 100);
    pointer(frame, "pointerMove", 205.5, 144.25);
    pointer(frame, "pointerCancel", 205.5, 144.25);
    expectPosition(frame, 1, 72, 18);
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not move or apply changes in read-only mode", () => {
    const { frame, apply } = setup(1, true);
    pointer(frame, "pointerDown", 100, 100);
    pointer(frame, "pointerMove", 205.5, 144.25);
    pointer(frame, "pointerUp", 205.5, 144.25);
    expectPosition(frame, 1, 72, 18);
    expect(apply).not.toHaveBeenCalled();
  });
});
