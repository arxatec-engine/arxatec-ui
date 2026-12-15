import "../../styles.css";
import { useState, type ReactNode } from "react";
import { TableProperties } from "lucide-react";
import { StatusMessage } from "@/components/status_message";
import { cn } from "@/utilities/class";
import { SpreadsheetNavigationContext } from "../../contexts/navigation";
import { SpreadsheetFormulaReferenceContext } from "../../contexts/formula_reference";
import { useFormulaReferenceSession } from "../../hooks/use_formula_reference_session";
import { useSpreadsheetWorkspace } from "../../hooks/use_workspace";
import type {
  FileXlsxPreviewViewerLabels,
  SpreadsheetWorkbook,
  SpreadsheetToolbarRenderer,
} from "../../types";
import { SpreadsheetGrid } from "../spreadsheet_grid";
import { SpreadsheetSheetTabs } from "../sheet_tabs";
import { SpreadsheetToolbar } from "../toolbar";
import { SpreadsheetRibbon } from "../ribbon";
import { SpreadsheetFormulaBar } from "../formula_bar";
import { SpreadsheetFindControl } from "../find_control";
import { SpreadsheetSheetManager } from "../sheet_manager";

interface Props {
  workbook: SpreadsheetWorkbook;
  labels: FileXlsxPreviewViewerLabels;
  onDownload: () => void;
  toolbarActions?: ReactNode;
  renderToolbar?: SpreadsheetToolbarRenderer;
  className?: string;
}

export const SpreadsheetWorkspace = ({
  workbook,
  labels,
  onDownload,
  toolbarActions,
  renderToolbar,
  className,
}: Props) => {
  const [scale, setScale] = useState(1);
  const reference = useFormulaReferenceSession();
  const {
    sheet,
    sheets,
    activeSheet,
    clipboard,
    select,
    navigate,
    navigationTarget,
  } = useSpreadsheetWorkspace(workbook, labels);
  return (
    <SpreadsheetNavigationContext.Provider value={{ navigate }}>
      <SpreadsheetFormulaReferenceContext.Provider value={reference.context}>
        <div
          data-slot="spreadsheet-workspace"
          className={cn("contents", className)}
        >
          {workbook.basic && (
            <p className="shrink-0 border-b border-border px-3 py-2 text-xs text-muted-foreground">
              {labels.basicView}
            </p>
          )}
          {sheet && (
            <>
              <SpreadsheetRibbon
                sheet={sheet}
                sheetKey={activeSheet}
                selection={clipboard.selection}
              />
              <SpreadsheetFormulaBar
                sheet={sheet}
                sheetKey={activeSheet}
                labels={labels}
                selection={clipboard.selection}
              />
            </>
          )}
          <div className="relative min-h-0 flex-1">
            {sheet ? (
              <SpreadsheetGrid
                navigationTarget={navigationTarget}
                key={activeSheet}
                sheet={sheet}
                scale={scale}
                selection={reference.selection ?? clipboard.selection}
                onSelectionChange={(selection) => {
                  if (reference.select(sheet.name, selection)) return;
                  select(selection);
                }}
                onCopyResult={clipboard.reportCopy}
                labels={labels}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-4">
                <StatusMessage
                  title={labels.emptyTitle}
                  description={labels.emptyDescription}
                  icon={TableProperties}
                />
              </div>
            )}
          </div>
          {sheet && (
            <div data-slot="spreadsheet-footer">
              <SpreadsheetSheetTabs
                sheets={sheets.map((sheet) => ({
                  ...sheet,
                  id: sheet.id ?? String(workbook.sheets.indexOf(sheet)),
                }))}
                value={activeSheet}
                label={labels.sheets}
                onValueChange={(value) => navigate(value)}
                className="min-w-0 max-w-[75%] border-t-0"
              />
              <SpreadsheetSheetManager
                sheet={sheet}
                selection={clipboard.selection}
              />
            </div>
          )}
          <SpreadsheetToolbar
            scale={scale}
            setScale={setScale}
            searchControl={
              sheet ? (
                <SpreadsheetFindControl
                  sheet={sheet}
                  sheetKey={activeSheet}
                  labels={labels}
                  iconOnly
                />
              ) : undefined
            }
            clipboard={clipboard}
            labels={labels}
            onDownload={onDownload}
            toolbarActions={toolbarActions}
            renderToolbar={renderToolbar}
          />
        </div>
      </SpreadsheetFormulaReferenceContext.Provider>
    </SpreadsheetNavigationContext.Provider>
  );
};
