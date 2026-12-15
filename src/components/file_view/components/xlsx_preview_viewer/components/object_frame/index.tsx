import type { ReactNode } from "react";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useObjectDrag } from "../../hooks/use_object_drag";
import {
  useObjectSelection,
  type SpreadsheetObjectSelection,
} from "../../hooks/use_object_selection";
import type {
  WorkbookChart,
  WorkbookImage,
} from "../../engine/domain/types.js";
import type { SpreadsheetGridLayout } from "../../types";
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from "../../constants/grid";
import { SpreadsheetObjectProperties } from "../object_properties";
import { SpreadsheetObjectResizeHandles } from "../object_resize_handles";

interface Props {
  object: WorkbookChart | WorkbookImage;
  left: number;
  top: number;
  layout: SpreadsheetGridLayout;
  scale: number;
  children: ReactNode;
  onEdit?: () => void;
  selection?: SpreadsheetObjectSelection;
}

export const SpreadsheetObjectFrame = ({
  object,
  left,
  top,
  layout,
  scale,
  children,
  onEdit,
  selection,
}: Props) => {
  const editor = useSpreadsheetAdvanced();
  const drag = useObjectDrag(object, layout, scale, left, top);
  const interaction = useObjectSelection(
    object,
    selection,
    drag.pending,
    drag.move,
  );
  return (
    <div
      data-slot="spreadsheet-object"
      data-object-id={object.id}
      data-selected={interaction.selected || undefined}
      role="group"
      aria-label={
        "mediaId" in object
          ? `${editor?.labels.imageShort ?? "Image"}${object.description ? `: ${object.description}` : ""}`
          : object.title
      }
      aria-busy={drag.pending || undefined}
      className="group absolute z-10 overflow-visible"
      tabIndex={editor?.readOnly ? undefined : 0}
      style={{
        left: ROW_HEADER_WIDTH + drag.rectangle.left * scale,
        top: HEADER_HEIGHT + drag.rectangle.top * scale,
        width: drag.rectangle.width * scale,
        height: drag.rectangle.height * scale,
        cursor: editor?.readOnly ? "default" : "move",
      }}
      onPointerDown={(event) => {
        interaction.select();
        if (
          !editor?.readOnly &&
          !(
            event.target instanceof Element &&
            event.target.closest("button,input")
          )
        )
          event.currentTarget.focus({ preventScroll: true });
        drag.onPointerDown(event);
      }}
      onFocus={interaction.select}
      onPaste={(event) => event.stopPropagation()}
      onKeyDown={interaction.onKeyDown}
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
      {interaction.selected && editor && (
        <SpreadsheetObjectResizeHandles
          labels={editor.labels}
          disabled={drag.pending}
          onResize={drag.resize}
          onResizeBy={drag.resizeBy}
        />
      )}
    </div>
  );
};
