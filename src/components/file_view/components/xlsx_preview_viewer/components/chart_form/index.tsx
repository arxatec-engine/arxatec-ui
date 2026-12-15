import { useState } from "react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Label } from "@/components/label";
import { DialogFooter } from "@/components/dialog";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/select";
import { SpreadsheetSelectContent as SelectContent } from "../select_content";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { selectionRange } from "../../utilities/selection";
import {
  editorRangeText,
  parseEditorRange,
} from "../../utilities/advanced/range";
import { anchorEditorRange } from "../../utilities/editor/operation";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { WorkbookChart } from "../../engine/domain/types.js";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
  chart?: WorkbookChart;
  onClose: () => void;
}

export const SpreadsheetChartForm = ({
  sheet,
  selection,
  chart,
  onClose,
}: Props) => {
  const editor = useSpreadsheetAdvanced();
  const [baseline] = useState(() => editor);
  const identity = baseline?.identities.find((entry) => entry.id === sheet.id);
  const initialRange =
    chart?.source ??
    (selection && identity
      ? { ...selectionRange(selection, sheet.merges), sheetId: identity.id }
      : undefined);
  const [title, setTitle] = useState(chart?.title ?? sheet.name);
  const [type, setType] = useState<WorkbookChart["type"]>(
    chart?.type ?? "column",
  );
  const [source, setSource] = useState(
    initialRange && baseline
      ? editorRangeText(initialRange, baseline.identities)
      : "",
  );
  const [headers, setHeaders] = useState(chart?.headers ?? true);
  const [error, setError] = useState(false);
  if (!editor || !baseline || !identity) return null;
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        try {
          const parsed = anchorEditorRange(
            parseEditorRange(source, identity, baseline.identities),
            baseline.identities,
          );
          const address =
            chart ??
            baseline.address(
              identity,
              Math.min(19999, (selection?.focus.row ?? 0) + 2),
              Math.min(511, (selection?.focus.column ?? 0) + 2),
            );
          void editor
            .apply({
              operations: [
                {
                  kind: "chart_set",
                  chart: {
                    ...chart,
                    ...address,
                    id: chart?.id ?? crypto.randomUUID(),
                    title,
                    type,
                    source: parsed,
                    headers,
                    width: chart?.width ?? 480,
                    height: chart?.height ?? 280,
                  },
                },
              ],
            })
            .then((ok) => {
              setError(!ok);
              if (ok) onClose();
            });
        } catch {
          setError(true);
        }
      }}
    >
      <Label className="grid gap-1">
        {editor.labels.title}
        <Input
          value={title}
          maxLength={255}
          onChange={(event) => setTitle(event.target.value)}
        />
      </Label>
      <Label className="grid gap-1">
        {editor.labels.source}
        <Input
          value={source}
          onChange={(event) => setSource(event.target.value)}
          required
          aria-invalid={error}
        />
      </Label>
      <Label className="grid gap-1">
        {editor.labels.type}
        <Select
          value={type}
          onValueChange={(value) => {
            if (
              value === "column" ||
              value === "bar" ||
              value === "line" ||
              value === "pie" ||
              value === "area" ||
              value === "scatter"
            )
              setType(value);
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(["column", "bar", "line", "pie", "area", "scatter"] as const).map(
              (type) => (
                <SelectItem key={type} value={type}>
                  {editor.labels[type]}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
      </Label>
      <Label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={headers}
          onChange={(event) => setHeaders(event.target.checked)}
        />
        {editor.labels.headers}
      </Label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {editor.labels.invalidRange}
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" type="button" onClick={onClose}>
          {editor.labels.cancel}
        </Button>
        <Button type="submit">{editor.labels.apply}</Button>
      </DialogFooter>
    </form>
  );
};
