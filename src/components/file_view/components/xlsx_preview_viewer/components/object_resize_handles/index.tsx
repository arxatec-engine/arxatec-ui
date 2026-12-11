import type { PointerEvent } from "react";
import type { SpreadsheetAdvancedLabels } from "../../constants/advanced";
import type { SpreadsheetResizeHandle } from "../../types/object_interaction";

interface Props {
  labels: SpreadsheetAdvancedLabels;
  disabled: boolean;
  onResize: (
    direction: SpreadsheetResizeHandle,
    event: PointerEvent<HTMLButtonElement>,
  ) => void;
  onResizeBy: (
    direction: SpreadsheetResizeHandle,
    x: number,
    y: number,
  ) => void;
}

const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
const directions = {
  nw: "Top left",
  n: "Top",
  ne: "Top right",
  e: "Right",
  se: "Bottom right",
  s: "Bottom",
  sw: "Bottom left",
  w: "Left",
};

export const SpreadsheetObjectResizeHandles = ({
  labels,
  disabled,
  onResize,
  onResizeBy,
}: Props) => (
  <>
    {handles.map((direction) => (
      <button
        key={direction}
        type="button"
        data-slot="spreadsheet-object-resize"
        data-resize-handle={direction}
        aria-label={`${labels.resizeObject ?? "Resize object"}: ${labels.resizeDirections?.[direction] ?? directions[direction]}`}
        disabled={disabled}
        onPointerDown={(event) => onResize(direction, event)}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 10 : 1;
          const delta = {
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
            ArrowUp: [0, -step],
            ArrowDown: [0, step],
          }[event.key];
          if (delta) {
            event.preventDefault();
            event.stopPropagation();
            onResizeBy(direction, delta[0], delta[1]);
          }
        }}
        style={{
          left: direction.includes("w")
            ? 0
            : direction.includes("e")
              ? "100%"
              : "50%",
          top: direction.includes("n")
            ? 0
            : direction.includes("s")
              ? "100%"
              : "50%",
          cursor: `${direction}-resize`,
        }}
      />
    ))}
  </>
);
