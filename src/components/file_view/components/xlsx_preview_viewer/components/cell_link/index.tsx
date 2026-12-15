import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useSpreadsheetNavigation } from "../../contexts/navigation";
import { parseEditorRange } from "../../utilities/advanced/range";
import type { SpreadsheetSheet, SpreadsheetCell } from "../../types";

interface Props {
  cell: SpreadsheetCell;
  sheet: SpreadsheetSheet;
}

export const SpreadsheetCellLink = ({ cell, sheet }: Props) => {
  const editor = useSpreadsheetAdvanced(),
    navigation = useSpreadsheetNavigation();
  const href = cell.hyperlink ?? "";
  if (href.startsWith("#") && editor) {
    return (
      <button
        className="w-full cursor-pointer truncate text-inherit underline"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          try {
            const identity = editor.identities.find(
              (entry) => entry.id === sheet.id,
            );
            if (!identity) return;
            const range = parseEditorRange(
              href.slice(1),
              identity,
              editor.identities,
            );
            navigation?.navigate(
              range.sheetId,
              range.startRow,
              range.startColumn,
            );
          } catch (error) {
            editor.reportError(error);
          }
        }}
      >
        {cell.text}
      </button>
    );
  }
  if (!/^(https?:|mailto:)/i.test(href)) return <span>{cell.text}</span>;
  return (
    <a
      className="w-full truncate text-inherit underline"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {cell.text}
    </a>
  );
};
