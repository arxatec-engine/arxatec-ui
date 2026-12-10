import { useState, type ReactNode } from "react";
import { TableProperties } from "lucide-react";
import { StatusMessage } from "@/components/status_message";
import { cn } from "@/utilities/class";
import { SpreadsheetNavigationContext } from "../../contexts/navigation";
import { useSpreadsheetWorkspace } from "../../hooks/use_workspace";
import type {
  FileXlsxPreviewViewerLabels,
  SpreadsheetWorkbook,
  SpreadsheetToolbarRenderer,
} from "../../types";
import { SpreadsheetGrid } from "../spreadsheet_grid";
import { SpreadsheetSheetTabs } from "../sheet_tabs";
import { SpreadsheetToolbar } from "../toolbar";
import { SpreadsheetFormatToolbar } from "../format_toolbar";
import { SpreadsheetAdvancedToolbar } from "../advanced_toolbar";
import { SpreadsheetFormulaBar } from "../formula_bar";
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
  const { sheet, sheets, activeSheet, clipboard, select, navigate } =
    useSpreadsheetWorkspace(workbook, labels);
  return (
    <SpreadsheetNavigationContext.Provider value={{ navigate }}>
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
            <SpreadsheetFormatToolbar
              sheet={sheet}
              selection={clipboard.selection}
            />
            <SpreadsheetAdvancedToolbar
              sheet={sheet}
              selection={clipboard.selection}
            />
            <SpreadsheetFormulaBar
              sheet={sheet}
              selection={clipboard.selection}
            />
          </>
        )}
        <div className="relative min-h-0 flex-1 p-3">
          {sheet ? (
            <SpreadsheetGrid
              key={activeSheet}
              sheet={sheet}
              scale={scale}
              selection={clipboard.selection}
              onSelectionChange={select}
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
          <div className="flex shrink-0 items-center border-t">
            <SpreadsheetSheetTabs
              sheets={sheets}
              value={activeSheet}
              label={labels.sheets}
              onValueChange={(value) => navigate(value)}
              className="min-w-0 flex-1 border-t-0"
            />
            <SpreadsheetSheetManager sheet={sheet} />
          </div>
        )}
        <SpreadsheetToolbar
          scale={scale}
          setScale={setScale}
          clipboard={clipboard}
          labels={labels}
          onDownload={onDownload}
          toolbarActions={toolbarActions}
          renderToolbar={renderToolbar}
        />
      </div>
    </SpreadsheetNavigationContext.Provider>
  );
};
