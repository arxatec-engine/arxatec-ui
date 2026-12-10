import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { spreadsheetAxisPosition } from "../../utilities/editor/address";
import { selectionGeometry } from "../../utilities/grid_layout";
import type { SpreadsheetGridView } from "../../types";

interface Props {
  grid: SpreadsheetGridView;
}

export const SpreadsheetPresenceLayer = ({ grid }: Props) => {
  const editor = useSpreadsheetAdvanced();
  const identity = editor?.identities.find(
    (sheet) => sheet.id === grid.sheet.id,
  );
  if (!editor || !identity) return null;
  return (
    <div
      className="pointer-events-none absolute inset-0 z-20"
      aria-live="off"
      data-slot="spreadsheet-presence"
    >
      {editor.peers.map((peer) => {
        const selection = peer.selection;
        if (
          !selection ||
          selection.anchor.sheetId !== identity.id ||
          selection.focus.sheetId !== identity.id
        )
          return null;
        const rows = [
          spreadsheetAxisPosition(
            identity.rows,
            identity.nextRow,
            `seed:${identity.id}:row:`,
            selection.anchor.rowId,
          ),
          spreadsheetAxisPosition(
            identity.rows,
            identity.nextRow,
            `seed:${identity.id}:row:`,
            selection.focus.rowId,
          ),
        ];
        const columns = [
          spreadsheetAxisPosition(
            identity.columns,
            identity.nextColumn,
            `seed:${identity.id}:column:`,
            selection.anchor.columnId,
          ),
          spreadsheetAxisPosition(
            identity.columns,
            identity.nextColumn,
            `seed:${identity.id}:column:`,
            selection.focus.columnId,
          ),
        ];
        if ([...rows, ...columns].some((index) => index < 0)) return null;
        const geometry = selectionGeometry({
          ...grid,
          range: {
            startRow: Math.min(...rows),
            endRow: Math.max(...rows),
            startColumn: Math.min(...columns),
            endColumn: Math.max(...columns),
          },
        });
        if (!geometry) return null;
        const color = /^#[\da-f]{6}$/i.test(peer.color)
          ? peer.color
          : "#3976db";
        return (
          <div
            key={peer.id}
            className="absolute border-2"
            style={{
              ...geometry,
              borderColor: color,
              backgroundColor: "transparent",
            }}
          >
            <span
              className="absolute bottom-full left-0 max-w-40 truncate rounded-t px-1 text-[10px] text-white"
              style={{ backgroundColor: color }}
            >
              {peer.name}
            </span>
          </div>
        );
      })}
    </div>
  );
};
