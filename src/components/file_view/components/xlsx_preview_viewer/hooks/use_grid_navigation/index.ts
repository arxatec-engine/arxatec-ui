import { useLayoutEffect, useRef } from "react";
import type { SpreadsheetGridLayout, SpreadsheetPosition } from "../../types";
export const useGridNavigation = (
  target: SpreadsheetPosition | undefined,
  layout: SpreadsheetGridLayout,
  scroll: (row: number, column: number) => void,
) => {
  const handled = useRef<SpreadsheetPosition | undefined>(undefined);
  useLayoutEffect(() => {
    if (!target || handled.current === target) return;
    const row = layout.rows.indices.indexOf(target.row),
      column = layout.columns.indices.indexOf(target.column);
    if (row < 0 || column < 0) return;
    handled.current = target;
    scroll(row, column);
  }, [target, layout, scroll]);
};
