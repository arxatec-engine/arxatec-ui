import { useEffect, useState, type KeyboardEvent } from "react";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type {
  WorkbookChart,
  WorkbookImage,
} from "../../engine/domain/types.js";

export interface SpreadsheetObjectSelection {
  selected: boolean;
  onSelect: () => void;
  onDeselect: () => void;
}

export const useObjectSelection = (
  object: WorkbookImage | WorkbookChart,
  control: SpreadsheetObjectSelection | undefined,
  pending: boolean,
  move: (x: number, y: number) => void,
) => {
  const editor = useSpreadsheetAdvanced();
  const [local, setLocal] = useState(false);
  const selected = !editor?.readOnly && (control?.selected ?? local);
  const select = () => {
    if (!editor?.readOnly) {
      if (control) control.onSelect();
      else setLocal(true);
    }
  };
  const deselect = () => {
    if (control) control.onDeselect();
    else setLocal(false);
  };
  useEffect(() => {
    if (!selected) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest(
          '[data-slot="spreadsheet-object"],[data-slot="popover-content"]',
        )
      ) {
        if (control) control.onDeselect();
        else setLocal(false);
      }
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [selected, control]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!selected || editor?.readOnly) return;
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      deselect();
      event.currentTarget.closest<HTMLElement>('[role="grid"]')?.focus();
      return;
    }
    if (event.target !== event.currentTarget) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      event.stopPropagation();
      if (!pending)
        void editor?.apply({
          operations: [
            "mediaId" in object
              ? { kind: "image_remove", id: object.id, requireExisting: true }
              : { kind: "chart_remove", id: object.id },
          ],
        });
    }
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
      move(delta[0], delta[1]);
    }
  };
  return { selected, select, deselect, onKeyDown };
};
