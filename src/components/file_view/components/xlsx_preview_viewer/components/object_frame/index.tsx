import type { ReactNode } from "react";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useObjectDrag } from "../../hooks/use_object_drag";
import type {
  WorkbookChart,
  WorkbookImage,
} from "../../engine/domain/types.js";
import type { SpreadsheetGridLayout } from "../../types";
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from "../../constants/grid";
import { SpreadsheetObjectProperties } from "../object_properties";

interface Props {
  object: WorkbookChart | WorkbookImage;
  left: number;
  top: number;
  layout: SpreadsheetGridLayout;
  scale: number;
  children: ReactNode;
  onEdit?: () => void;
}

export const SpreadsheetObjectFrame = ({
  object,
  left,
  top,
  layout,
  scale,
  children,
  onEdit,
}: Props) => {
  const editor = useSpreadsheetAdvanced();
  const drag = useObjectDrag(object, layout, scale, left, top);
  return (
    <div
      data-slot="spreadsheet-object"
      data-object-id={object.id}
      className="group absolute z-10 overflow-visible rounded-md border bg-background shadow-sm"
      tabIndex={editor?.readOnly ? undefined : 0}
      style={{
        left: ROW_HEADER_WIDTH + (left + drag.delta.x) * scale,
        top: HEADER_HEIGHT + (top + drag.delta.y) * scale,
        width: object.width * scale,
        height: object.height * scale,
        cursor: editor?.readOnly ? "default" : "move",
      }}
      onPointerDown={drag.onPointerDown}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
      onDoubleClick={(event) => {
        event.stopPropagation();
        onEdit?.();
      }}
    >
      {children}
      <SpreadsheetObjectProperties object={object} onEdit={onEdit} />
    </div>
  );
};
