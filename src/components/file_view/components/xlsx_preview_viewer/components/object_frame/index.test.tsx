import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
import { SpreadsheetObjectLayer } from "../object_layer";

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
  id: "data", name: "Data", rowCount: 8, columnCount: 8,
  defaultRowHeight: 20, defaultColumnWidth: 80,
  rows: { 0: { size: 15 }, 1: { size: 25 } },
  columns: { 0: { size: 60 }, 1: { size: 100 } }, merges: [], cells: {},
};
const identity: SpreadsheetIdentity = {
  id: "data", name: "Data", state: "visible",
  rows: ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8"],
  columns: ["a", "b", "c", "d", "e", "f", "g", "h"],
  nextRow: 8, nextColumn: 8, rowCount: 8, columnCount: 8,
  defaultRowHeight: 20, defaultColumnWidth: 80, merges: [],
};
const image: WorkbookImage = {
  id: "image-1", sheetId: "data", mediaId: "media-1", rowId: "r2", columnId: "b",
  offsetX: 12, offsetY: 3, width: 120, height: 60, description: "Original picture",
  crop: { left: 0.1, top: 0, right: 0, bottom: 0.1 },
};

function capture(element: HTMLElement) {
  Object.defineProperties(element, {
    setPointerCapture: { configurable: true, value: vi.fn() },
    hasPointerCapture: { configurable: true, value: vi.fn(() => true) },
    releasePointerCapture: { configurable: true, value: vi.fn() },
  });
}

function setup(scale = 1, readOnly = false, otherImages: WorkbookImage[] = []) {
  let settle: (value: boolean) => void = () => {
    throw new Error("The deferred apply was not initialized");
  };
  const pending = new Promise<boolean>((resolve) => { settle = resolve; });
  const apply = vi.fn<SpreadsheetAdvancedController["apply"]>(() => pending);
  const layout: SpreadsheetGridLayout = {
    rows: axis(8, sheet.rows, sheet.defaultRowHeight, scale),
    columns: axis(8, sheet.columns, sheet.defaultColumnWidth, scale),
    rowCount: 8, columnCount: 8, virtualRows: [], virtualColumns: [],
    visibleMerges: [], renderedRows: [],
  };
  const editor: SpreadsheetAdvancedController = {
    identities: [identity], workbook: { basic: false, sheets: [sheet] },
    objects: { images: [image, ...otherImages], charts: [], pivots: [] }, protectedRanges: [],
    labels: SPREADSHEET_ADVANCED_LABELS, readOnly,
    media: { "media-1": "data:image/png;base64,AA==" }, peers: [],
    address: spreadsheetAddress, reportError: vi.fn(), apply,
  };
  const view = (picture: WorkbookImage) => (
    <SpreadsheetAdvancedContext.Provider value={{
      ...editor,
      objects: { ...editor.objects, images: [picture, ...otherImages] },
    }}>
      <SpreadsheetObjectLayer sheet={sheet} layout={layout} scale={scale} />
    </SpreadsheetAdvancedContext.Provider>
  );
  const rendered = render(view(image));
  const frame = screen.getByRole("img", { name: image.description })
    .closest<HTMLElement>('[data-slot="spreadsheet-object"]');
  if (!frame) throw new Error("The picture frame was not rendered");
  capture(frame);
  return {
    frame, apply, pending, settle,
    update: (picture: WorkbookImage) => rendered.rerender(view(picture)),
  };
}

function pointer(
  element: HTMLElement,
  type: "pointerDown" | "pointerMove" | "pointerUp",
  x = 100,
  y = 100,
) {
  fireEvent[type](element, {
    button: 0, buttons: type === "pointerUp" ? 0 : 1,
    pointerId: 1, pointerType: "mouse", isPrimary: true, clientX: x, clientY: y,
  });
}

function select(frame: HTMLElement) {
  pointer(frame, "pointerDown");
  pointer(frame, "pointerUp");
  fireEvent.click(frame);
}

function handles(frame: HTMLElement) {
  return within(frame).queryAllByRole("button", { name: /resize object/i });
}

function handle(frame: HTMLElement, direction: string) {
  const result = handles(frame).find(
    (button) => button.getAttribute("data-resize-handle") === direction,
  );
  if (!result) throw new Error(`Missing accessible resize handle: ${direction}`);
  capture(result);
  return result;
}

function expectRectangle(
  frame: HTMLElement, scale: number, left: number, top: number, width: number, height: number,
) {
  expect(frame).toHaveStyle({
    left: `${ROW_HEADER_WIDTH + left * scale}px`, top: `${HEADER_HEIGHT + top * scale}px`,
    width: `${width * scale}px`, height: `${height * scale}px`,
  });
}

describe("picture frame selection and resizing", () => {
  it("shows eight named directional handles when the picture is selected", () => {
    const { frame, apply } = setup();
    expect(frame).toHaveAttribute("role", "group");
    expect(frame).toHaveAttribute("tabindex", "0");
    expect(frame).not.toHaveAttribute("data-selected", "true");
    expect(frame.querySelectorAll("[data-resize-handle]")).toHaveLength(0);

    select(frame);
    expect(frame).toHaveAttribute("data-selected", "true");
    expect(frame.querySelectorAll("[data-resize-handle]")).toHaveLength(8);
    const selectedHandles = handles(frame);
    expect(selectedHandles).toHaveLength(8);
    expect(selectedHandles.map((button) => button.getAttribute("data-resize-handle")).sort())
      .toEqual(["e", "n", "ne", "nw", "s", "se", "sw", "w"]);
    const accessibleNames = new Set<string>();
    within(frame).getAllByRole("button", {
      name: (name, element) => {
        if (!element?.hasAttribute("data-resize-handle")) return false;
        accessibleNames.add(name);
        return true;
      },
    });
    expect(accessibleNames.size).toBe(8);
    expect(apply).not.toHaveBeenCalled();
  });

  it("moves selection and handles to the newly selected picture", () => {
    const second = { ...image, id: "image-2", description: "Second picture", columnId: "c" };
    const { frame, apply } = setup(1, false, [second]);
    const next = screen.getByRole("img", { name: second.description })
      .closest<HTMLElement>('[data-slot="spreadsheet-object"]');
    if (!next) throw new Error("The second picture frame was not rendered");
    capture(next);
    select(frame);
    expect(frame).toHaveAttribute("data-selected", "true");
    expect(handles(frame)).toHaveLength(8);
    select(next);
    expect(frame).not.toHaveAttribute("data-selected", "true");
    expect(frame.querySelectorAll("[data-resize-handle]")).toHaveLength(0);
    expect(next).toHaveAttribute("data-selected", "true");
    expect(handles(next)).toHaveLength(8);
    expect(apply).not.toHaveBeenCalled();
  });

  it("resizes from the top-left corner at 50% and moves the anchor across cell boundaries", () => {
    const scale = 0.5;
    const { frame, apply } = setup(scale);
    select(frame);
    pointer(handle(frame, "nw"), "pointerDown");
    pointer(frame, "pointerMove", 100 - 20 * scale, 100 - 7 * scale);
    expectRectangle(frame, scale, 52, 11, 140, 67);
    expect(apply).not.toHaveBeenCalled();
    pointer(frame, "pointerUp", 100 - 20 * scale, 100 - 7 * scale);
    expect(frame).toHaveAttribute("data-selected", "true");
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith({
      operations: [{
        kind: "image_set", requireExisting: true,
        image: { ...image, rowId: "r1", columnId: "a", offsetX: 52, offsetY: 11, width: 140, height: 67 },
      }],
    });
  });

  it("resizes an edge without changing the anchor or the other dimension", () => {
    const { frame, apply } = setup();
    select(frame);
    pointer(handle(frame, "e"), "pointerDown");
    pointer(frame, "pointerMove", 125.5, 100);
    pointer(frame, "pointerUp", 125.5, 100);
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith({
      operations: [{
        kind: "image_set", requireExisting: true,
        image: { ...image, width: 145.5 },
      }],
    });
  });

  it("resizes the southeast handle by one pixel, then ten pixels with Shift", async () => {
    const { frame, apply, pending, settle, update } = setup();
    select(frame);
    const southeast = handle(frame, "se");
    act(() => southeast.focus());
    expect(southeast).toHaveFocus();
    fireEvent.keyDown(southeast, { key: "ArrowRight" });
    expectRectangle(frame, 1, 72, 18, 121, 60);
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith({
      operations: [{ kind: "image_set", requireExisting: true, image: { ...image, width: 121 } }],
    });
    expect(southeast).toBeDisabled();
    const widened = { ...image, width: 121 };
    await act(async () => {
      update(widened);
      settle(true);
      await pending;
    });
    expect(southeast).toBeEnabled();
    act(() => southeast.focus());
    fireEvent.keyDown(southeast, { key: "ArrowDown", shiftKey: true });
    expectRectangle(frame, 1, 72, 18, 121, 70);
    expect(apply).toHaveBeenCalledTimes(2);
    expect(apply).toHaveBeenLastCalledWith({
      operations: [{ kind: "image_set", requireExisting: true, image: { ...widened, height: 70 } }],
    });
    await act(async () => {
      update({ ...widened, height: 70 });
      await pending;
    });
  });

  it.each([
    { x: -1000, y: -1000, width: 1, height: 1 },
    { x: 10000, y: 10000, width: 4096, height: 4096 },
  ])("bounds resized dimensions to $width × $height", ({ x, y, width, height }) => {
    const { frame, apply } = setup();
    select(frame);
    pointer(handle(frame, "se"), "pointerDown");
    pointer(frame, "pointerMove", 100 + x, 100 + y);
    pointer(frame, "pointerUp", 100 + x, 100 + y);
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith({
      operations: [{
        kind: "image_set", requireExisting: true,
        image: { ...image, width, height },
      }],
    });
  });

  it("keeps a resized rectangle while apply is pending and restores it on rejection", async () => {
    const { frame, apply, pending, settle } = setup();
    select(frame);
    pointer(handle(frame, "e"), "pointerDown");
    pointer(frame, "pointerMove", 125.5, 100);
    pointer(frame, "pointerUp", 125.5, 100);
    expect(apply).toHaveBeenCalledOnce();
    expectRectangle(frame, 1, 72, 18, 145.5, 60);
    await act(async () => { settle(false); await pending; });
    expectRectangle(frame, 1, 72, 18, 120, 60);
  });

  it("deselects with Escape and deletes only a selected existing picture", () => {
    const { frame, apply } = setup();
    select(frame);
    act(() => frame.focus());
    expect(frame).toHaveFocus();
    fireEvent.keyDown(frame, { key: "Escape" });
    expect(frame).not.toHaveAttribute("data-selected", "true");
    expect(frame.querySelectorAll("[data-resize-handle]")).toHaveLength(0);
    fireEvent.keyDown(frame, { key: "Delete" });
    expect(apply).not.toHaveBeenCalled();

    select(frame);
    fireEvent.keyDown(frame, { key: "Delete" });
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledWith({
      operations: [{ kind: "image_remove", id: image.id, requireExisting: true }],
    });
  });

  it("does not show resize handles or mutate the picture in read-only mode", () => {
    const { frame, apply } = setup(1, true);
    select(frame);
    pointer(frame, "pointerDown");
    pointer(frame, "pointerMove", 160, 130);
    pointer(frame, "pointerUp", 160, 130);
    fireEvent.keyDown(frame, { key: "Delete" });
    expect(frame.querySelectorAll("[data-resize-handle]")).toHaveLength(0);
    expectRectangle(frame, 1, 72, 18, 120, 60);
    expect(apply).not.toHaveBeenCalled();
  });
});
