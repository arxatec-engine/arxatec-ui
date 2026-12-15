import { Check, Copy, Download, Minus, Plus } from "lucide-react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { Button } from "@/components/button";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/select";
import { SpreadsheetSelectContent as SelectContent } from "../select_content";

import {
  ViewerFloatingBar,
  ViewerFloatingBarValue,
} from "../../../viewer_floating_bar";
import { selectionLabel } from "../../utilities/selection";
import type { useSpreadsheetClipboard } from "../../hooks/use_spreadsheet_clipboard";
import type {
  FileXlsxPreviewViewerLabels,
  SpreadsheetToolbarRenderer,
} from "../../types";
import { useSpreadsheetEditing } from "../../contexts/editing";

interface Props {
  searchControl?: ReactNode;
  scale: number;
  setScale: Dispatch<SetStateAction<number>>;
  clipboard: ReturnType<typeof useSpreadsheetClipboard>;
  labels: FileXlsxPreviewViewerLabels;
  onDownload: () => void;
  toolbarActions?: ReactNode;
  renderToolbar?: SpreadsheetToolbarRenderer;
  className?: string;
}

export const SpreadsheetToolbar = ({
  searchControl,
  scale,
  setScale,
  clipboard,
  labels,
  onDownload,
  toolbarActions,
  renderToolbar,
  className,
}: Props) => {
  const { selection, copyNotice, selectedRange, copySelection } = clipboard;
  const editing = useSpreadsheetEditing();
  if (renderToolbar)
    return (
      <>
        {renderToolbar({
          scale,
          searchControl,
          onDownload,
          setScale: (value) => setScale(Math.max(0.5, Math.min(3, value))),
        })}
        <span className="sr-only" aria-live="polite">
          {copyNotice?.message}
        </span>
      </>
    );
  return (
    <ViewerFloatingBar
      ariaLabel={labels.toolbar}
      data-slot="spreadsheet-toolbar"
      className={className}
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={labels.zoomOut}
        disabled={scale <= 0.5}
        onClick={() =>
          setScale((value) =>
            Math.max(0.5, Math.round((value - 0.2) * 10) / 10),
          )
        }
      >
        <Minus className="size-4" />
      </Button>
      <Select
        value={String(Math.round(scale * 100))}
        onValueChange={(value) => setScale(Number(value) / 100)}
      >
        <SelectTrigger
          aria-label={labels.zoom ?? "Zoom"}
          className="w-20 border-0 shadow-none"
        >
          <SelectValue>{Math.round(scale * 100)}%</SelectValue>
        </SelectTrigger>
        <SelectContent className="spreadsheet-popover">
          {[50, 60, 80, 100, 120, 150, 200, 250, 300].map((value) => (
            <SelectItem key={value} value={String(value)}>
              {value}%
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={labels.zoomIn}
        disabled={scale >= 3}
        onClick={() =>
          setScale((value) => Math.min(3, Math.round((value + 0.2) * 10) / 10))
        }
      >
        <Plus className="size-4" />
      </Button>
      {!editing && searchControl}
      <Button
        variant="ghost"
        size={editing ? "sm" : "icon"}
        className="size-8"
        aria-label={labels.copy}
        title={labels.copyShortcut}
        disabled={!selection}
        onClick={() => void copySelection()}
      >
        {copyNotice?.success ? (
          <Check className="size-4" />
        ) : (
          <Copy className="size-4" />
        )}
        {editing && <span>{labels.copyAction ?? "Copy"}</span>}
      </Button>
      {selectedRange && (
        <ViewerFloatingBarValue>
          <span
            className="block max-w-40 truncate"
            title={copyNotice?.message ?? selectionLabel(selectedRange)}
          >
            {selectionLabel(selectedRange)}
          </span>
        </ViewerFloatingBarValue>
      )}
      <span className="sr-only" aria-live="polite">
        {copyNotice?.message}
      </span>
      {toolbarActions ??
        (!editing && (
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={labels.download}
            onClick={onDownload}
          >
            <Download className="size-4" />
          </Button>
        ))}
    </ViewerFloatingBar>
  );
};
