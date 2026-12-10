import { forwardRef, useImperativeHandle } from "react";

import { Button } from "@/components/button";
import { cn } from "@/utilities/class";

import { FileViewErrorState } from "../../../error_state";
import { FileViewLoadingState } from "../../../loading_state";
import { SpreadsheetAdvancedContext } from "../../contexts/advanced";
import { SpreadsheetEditingContext } from "../../contexts/editing";
import { useSpreadsheetEditor } from "../../hooks/use_spreadsheet_editor";
import type {
  FileXlsxDocumentEditorProps,
  SpreadsheetEditorHandle,
} from "../../types/editing";
import { SpreadsheetWorkspace } from "../workspace";

type Props = Omit<FileXlsxDocumentEditorProps, "ref">;

export const FileXlsxDocumentEditorContent = forwardRef<
  SpreadsheetEditorHandle,
  Props
>((props, ref) => {
  const editor = useSpreadsheetEditor(props);
  useImperativeHandle(ref, () => editor.handle);
  return (
    <div
      ref={editor.containerRef}
      data-slot="file-xlsx-document-editor"
      className={cn(
        "relative flex h-full min-h-0 flex-1 flex-col",
        props.className,
      )}
    >
      {editor.error ? (
        <FileViewErrorState
          title={editor.labels.errorTitle}
          description={editor.labels.unsupported}
          actions={
            <Button variant="outline" onClick={editor.retry}>
              {editor.labels.retry}
            </Button>
          }
        />
      ) : !editor.workbook ? (
        <FileViewLoadingState />
      ) : (
        <SpreadsheetAdvancedContext.Provider value={editor.advanced}>
          <SpreadsheetEditingContext.Provider value={editor.controller}>
            {editor.editError && (
              <p
                role="alert"
                className="shrink-0 px-3 py-1 text-sm text-destructive"
              >
                {editor.labels.editError}
              </p>
            )}
            {editor.calculationError && (
              <p
                role="alert"
                className="shrink-0 px-3 py-1 text-xs text-destructive"
              >
                {editor.advanced?.labels.calculationError}
              </p>
            )}
            {(editor.editError || editor.calculationError) && (
              <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
                <p className="text-xs text-muted-foreground">
                  {editor.advanced?.labels.recoveryDescription}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void editor.download(true)}
                >
                  {editor.advanced?.labels.localRecovery}
                </Button>
              </div>
            )}
            {editor.workbook.capabilities?.features.some(
              (feature) =>
                feature.code === "drawing_shapes" &&
                feature.support === "preserved",
            ) && (
              <p
                role="status"
                className="shrink-0 px-3 py-1 text-xs text-muted-foreground"
              >
                {editor.labels.preservedDrawingNotice}
              </p>
            )}
            {(editor.workbook.calculationPending ||
              editor.workbook.capabilities?.calculation ===
                "cached_external") &&
              !editor.calculationError && (
                <p
                  role="status"
                  className="shrink-0 px-3 py-1 text-xs text-muted-foreground"
                >
                  {editor.workbook.capabilities?.calculation ===
                  "cached_external"
                    ? (editor.labels.externalCalculationPending ??
                      editor.labels.calculationPending)
                    : editor.labels.calculationPending}
                </p>
              )}
            <SpreadsheetWorkspace
              workbook={editor.workbook}
              labels={editor.labels}
              onDownload={() => void editor.download()}
              toolbarActions={props.toolbarActions}
              renderToolbar={props.renderToolbar}
            />
          </SpreadsheetEditingContext.Provider>
        </SpreadsheetAdvancedContext.Provider>
      )}
    </div>
  );
});
