import { useSpreadsheetEditing } from "../../contexts/editing";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { SpreadsheetCellFormat } from "../../types/editing";
import { selectionRange } from "../../utilities/selection";
import { SpreadsheetAlignmentControls } from "../alignment_controls";
import { SpreadsheetCellActions } from "../cell_actions";
import { SpreadsheetFontControls } from "../font_controls";
import { SpreadsheetNumberControls } from "../number_controls";
import { SpreadsheetRibbonGroup } from "../ribbon_group";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
}

export const SpreadsheetFormatToolbar = ({ sheet, selection }: Props) => {
  const editor = useSpreadsheetEditing();
  if (!editor) return null;
  const { labels } = editor;
  const range = selection ? selectionRange(selection, sheet.merges) : null;
  const cell = range
    ? sheet.cells[`${range.startRow}:${range.startColumn}`]
    : undefined;
  const format = cell?.format ?? {};
  const apply = (patch: SpreadsheetCellFormat) => {
    if (range)
      editor.apply({ kind: "format", sheet: sheet.name, range, format: patch });
  };
  return (
    <div data-slot="spreadsheet-format-toolbar" className="flex items-stretch">
      <SpreadsheetRibbonGroup label={labels.font} className="w-[326px]">
        <fieldset disabled={!range} className="min-w-0">
          <SpreadsheetFontControls
            format={format}
            labels={labels}
            onChange={apply}
          />
        </fieldset>
      </SpreadsheetRibbonGroup>
      <SpreadsheetRibbonGroup label={labels.alignment} className="w-[274px]">
        <fieldset disabled={!range} className="min-w-0">
          <SpreadsheetAlignmentControls
            format={format}
            labels={labels}
            onChange={apply}
          />
        </fieldset>
      </SpreadsheetRibbonGroup>
      <SpreadsheetRibbonGroup label={labels.numberFormat} className="w-[212px]">
        <fieldset disabled={!range} className="min-w-0">
          <SpreadsheetNumberControls
            currencyFormat={editor.currencyFormat}
            format={format}
            labels={labels}
            onChange={apply}
          />
        </fieldset>
      </SpreadsheetRibbonGroup>
      <SpreadsheetRibbonGroup label={labels.cells ?? labels.formatting}>
        <SpreadsheetCellActions
          sheet={sheet}
          range={range}
          format={format}
          onFormat={apply}
        />
      </SpreadsheetRibbonGroup>
    </div>
  );
};
