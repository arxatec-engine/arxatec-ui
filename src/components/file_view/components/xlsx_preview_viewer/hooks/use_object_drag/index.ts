import type { SpreadsheetResizeHandle } from "../../types/object_interaction";
import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type {
  WorkbookChart,
  WorkbookImage,
} from "../../engine/domain/types.js";
import type { SpreadsheetGridLayout } from "../../types";
import {
  resizeSpreadsheetObject,
  spreadsheetObjectAnchor,
  type SpreadsheetObjectRectangle,
} from "../../utilities/objects/transform";

export const useObjectDrag = (
  object: WorkbookImage | WorkbookChart,
  layout: SpreadsheetGridLayout,
  scale: number,
  left: number,
  top: number,
) => {
  const editor = useSpreadsheetAdvanced();
  const original = { left, top, width: object.width, height: object.height };
  const stamp = JSON.stringify(object);
  const gesture = useRef<{
    x: number;
    y: number;
    rectangle: SpreadsheetObjectRectangle;
    direction?: SpreadsheetResizeHandle;
  } | null>(null);
  const [preview, setPreview] = useState<{
    rectangle: SpreadsheetObjectRectangle;
    stamp: string;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const rectangle =
    preview && (pending || preview.stamp === stamp)
      ? preview.rectangle
      : original;
  const commit = (next: SpreadsheetObjectRectangle) => {
    if (!editor || editor.readOnly) {
      setPreview(null);
      return;
    }
    if (
      Math.abs(next.left - original.left) < 0.000001 &&
      Math.abs(next.top - original.top) < 0.000001 &&
      next.width === original.width &&
      next.height === original.height
    ) {
      setPreview(null);
      return;
    }
    const identity = editor.identities.find(
      (sheet) => sheet.id === object.sheetId,
    );
    const position = spreadsheetObjectAnchor(next, layout, scale);
    if (
      !identity ||
      position.row === undefined ||
      position.column === undefined
    ) {
      setPreview(null);
      return;
    }
    const anchor = editor.address(identity, position.row, position.column);
    const dimensions = { width: next.width, height: next.height };
    if (
      anchor.rowId === object.rowId &&
      anchor.columnId === object.columnId &&
      dimensions.width === object.width &&
      dimensions.height === object.height &&
      (!("mediaId" in object) ||
        (Math.abs(position.offsetX - (object.offsetX ?? 0)) < 0.000001 &&
          Math.abs(position.offsetY - (object.offsetY ?? 0)) < 0.000001))
    ) {
      setPreview(null);
      return;
    }
    setPreview({ rectangle: next, stamp });
    setPending(true);
    void editor
      .apply({
        operations: [
          "mediaId" in object
            ? {
                kind: "image_set",
                image: {
                  ...object,
                  ...anchor,
                  ...dimensions,
                  offsetX: position.offsetX,
                  offsetY: position.offsetY,
                },
                requireExisting: true,
              }
            : {
                kind: "chart_set",
                chart: { ...object, ...anchor, ...dimensions },
              },
        ],
      })
      .then(
        (accepted) => {
          if (!accepted) setPreview(null);
        },
        (error: unknown) => {
          setPreview(null);
          editor.reportError(error);
        },
      )
      .finally(() => setPending(false));
  };
  const start = (
    event: PointerEvent<HTMLDivElement | HTMLButtonElement>,
    direction?: SpreadsheetResizeHandle,
  ) => {
    if (!editor || editor.readOnly || pending || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    gesture.current = {
      x: event.clientX,
      y: event.clientY,
      rectangle,
      direction,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const changed = (event: PointerEvent) => {
    const current = gesture.current;
    return current
      ? resizeSpreadsheetObject(
          current.rectangle,
          current.direction,
          (event.clientX - current.x) / scale,
          (event.clientY - current.y) / scale,
        )
      : null;
  };
  return {
    rectangle,
    pending,
    delta: { x: rectangle.left - left, y: rectangle.top - top },
    move: (x: number, y: number) => {
      if (!("mediaId" in object) && !pending) {
        const point = spreadsheetObjectAnchor(rectangle, layout, scale);
        const row = Math.max(
          0,
          Math.min(
            layout.rows.indices.length - 1,
            layout.rows.indices.indexOf(point.row) + y,
          ),
        );
        const column = Math.max(
          0,
          Math.min(
            layout.columns.indices.length - 1,
            layout.columns.indices.indexOf(point.column) + x,
          ),
        );
        commit({
          ...rectangle,
          left: layout.columns.offsets[column] / scale,
          top: layout.rows.offsets[row] / scale,
        });
        return;
      }
      if (!pending) commit(resizeSpreadsheetObject(rectangle, undefined, x, y));
    },
    resizeBy: (direction: SpreadsheetResizeHandle, x: number, y: number) => {
      if (!pending) commit(resizeSpreadsheetObject(rectangle, direction, x, y));
    },
    resize: (
      direction: SpreadsheetResizeHandle,
      event: PointerEvent<HTMLButtonElement>,
    ) => start(event, direction),
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (!(
        event.target instanceof Element &&
        event.target.closest("button,input,[role=menu]")
      ))
        start(event);
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      const next = changed(event);
      if (next) {
        event.stopPropagation();
        setPreview({ rectangle: next, stamp });
      }
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
      const next = changed(event);
      if (!next) return;
      event.stopPropagation();
      gesture.current = null;
      commit(next);
    },
    onPointerCancel: () => {
      gesture.current = null;
      setPreview(null);
    },
  };
};
