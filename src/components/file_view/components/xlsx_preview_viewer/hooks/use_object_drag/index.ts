import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type {
  WorkbookChart,
  WorkbookImage,
} from "../../engine/domain/types.js";
import type { SpreadsheetGridLayout } from "../../types";

export const useObjectDrag = (
  object: WorkbookImage | WorkbookChart,
  layout: SpreadsheetGridLayout,
  scale: number,
  left: number,
  top: number,
) => {
  const editor = useSpreadsheetAdvanced();
  const start = useRef<{ x: number; y: number } | null>(null);
  const [delta, setDelta] = useState({ x: 0, y: 0 });
  const position = (offsets: number[], value: number) => {
    let low = 0,
      high = offsets.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (offsets[middle] <= value) low = middle;
      else high = middle - 1;
    }
    return low;
  };
  const finish = (event: PointerEvent<HTMLDivElement>) => {
    if (!start.current || !editor) return;
    event.stopPropagation();
    start.current = null;
    const identity = editor.identities.find(
      (sheet) => sheet.id === object.sheetId,
    );
    if (identity && (delta.x || delta.y)) {
      const row =
        layout.rows.indices[
          position(
            layout.rows.offsets,
            Math.max(
              0,
              top + delta.y - ("mediaId" in object ? (object.offsetY ?? 0) : 0),
            ) * scale,
          )
        ];
      const column =
        layout.columns.indices[
          position(
            layout.columns.offsets,
            Math.max(
              0,
              left +
                delta.x -
                ("mediaId" in object ? (object.offsetX ?? 0) : 0),
            ) * scale,
          )
        ];
      if (row !== undefined && column !== undefined) {
        const anchor = editor.address(identity, row, column);
        void editor.apply({
          operations: [
            "mediaId" in object
              ? {
                  kind: "image_set",
                  image: { ...object, ...anchor },
                  requireExisting: true,
                }
              : { kind: "chart_set", chart: { ...object, ...anchor } },
          ],
        });
      }
    }
    setDelta({ x: 0, y: 0 });
  };
  return {
    delta,
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (
        !editor ||
        editor.readOnly ||
        event.button !== 0 ||
        (event.target instanceof Element &&
          event.target.closest("button,input,[role=menu]"))
      )
        return;
      event.stopPropagation();
      event.preventDefault();
      start.current = { x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (start.current) {
        event.stopPropagation();
        setDelta({
          x: (event.clientX - start.current.x) / scale,
          y: (event.clientY - start.current.y) / scale,
        });
      }
    },
    onPointerUp: finish,
    onPointerCancel: () => {
      start.current = null;
      setDelta({ x: 0, y: 0 });
    },
  };
};
