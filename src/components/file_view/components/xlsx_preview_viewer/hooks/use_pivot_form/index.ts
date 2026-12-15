import { useMemo, useRef, useState } from "react";
import { useSpreadsheetNavigation } from "../../contexts/navigation";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import type { WorkbookPivot } from "../../engine/domain/types.js";
import {
  editorRangeText,
  parseEditorRange,
} from "../../utilities/advanced/range";
import {
  buildPivotOperations,
  pivotFilterChoices,
  pivotTargetText,
} from "../../utilities/advanced/pivot";
import { selectionRange } from "../../utilities/selection";
import {
  remapPivotFields,
  type PivotFieldSelection,
} from "../../utilities/advanced/pivot_fields";

export const usePivotForm = (
  sheet: SpreadsheetSheet,
  selection: SpreadsheetSelection | null,
  pivot?: WorkbookPivot,
) => {
  const editor = useSpreadsheetAdvanced();
  const navigation = useSpreadsheetNavigation();
  const [baseline] = useState(() => ({ editor, sheet, pivot, selection }));
  const identity = baseline.editor?.identities.find(
    (entry) => entry.id === baseline.sheet.id,
  );
  const initialRange =
    pivot?.source ??
    (selection && identity
      ? { ...selectionRange(selection, sheet.merges), sheetId: identity.id }
      : undefined);
  const [source, setSource] = useState(
    initialRange && baseline.editor
      ? editorRangeText(initialRange, baseline.editor.identities)
      : "",
  );
  const [name, setName] = useState(
    pivot?.name ?? `Pivot${(editor?.objects.pivots.length ?? 0) + 1}`,
  );
  const [fields, setFields] = useState<PivotFieldSelection>(() => ({
    rows: pivot?.rows ?? [0],
    columns: pivot?.columns ?? [],
    values: pivot?.values ?? [{ field: 1, name: "", aggregation: "sum" }],
    filters: pivot?.filters ?? [],
  }));
  const { rows, columns, values, filters } = fields;
  const referenceRange = useRef(initialRange);
  const [newSheet, setNewSheet] = useState(!pivot);
  const [target, setTarget] = useState(() =>
    pivotTargetText(pivot, baseline.editor?.identities ?? []),
  );
  const [error, setError] = useState(false);
  const parsed = useMemo(() => {
    try {
      return identity && baseline.editor
        ? parseEditorRange(source, identity, baseline.editor.identities)
        : null;
    } catch {
      return null;
    }
  }, [source, identity, baseline]);
  const sourceSheet = baseline.editor?.workbook.sheets.find(
    (sheet) => sheet.id === parsed?.sheetId,
  );
  const headers = parsed
    ? Array.from(
        { length: parsed.endColumn - parsed.startColumn + 1 },
        (_, index) =>
          sourceSheet?.cells[`${parsed.startRow}:${parsed.startColumn + index}`]
            ?.text || `${editor?.labels.column ?? "Column"} ${index + 1}`,
      )
    : [];
  const filterChoices = useMemo(
    () =>
      pivotFilterChoices(
        sourceSheet,
        parsed,
        filters.map((filter) => filter.field),
      ),
    [sourceSheet, parsed, filters],
  );
  const toggle = (current: number[], field: number) =>
    current.includes(field)
      ? current.filter((value) => value !== field)
      : [...current, field];
  const submit = async () => {
    if (!editor || !identity || !parsed || !baseline.editor) {
      setError(true);
      return false;
    }
    try {
      const { operations, targetSheetId } = buildPivotOperations({
        editor,
        baseline: baseline.editor,
        identity,
        range: parsed,
        headers,
        pivot,
        name,
        rows,
        columns,
        values,
        filters,
        newSheet,
        target,
      });
      const ok = await editor.apply({ operations });
      if (ok) navigation?.navigate(targetSheetId);
      setError(!ok);
      return ok;
    } catch (cause) {
      editor.reportError(cause);
      setError(true);
      return false;
    }
  };
  return {
    editor,
    source,
    setSource: (value: string) => {
      setSource(value);
      try {
        if (!identity || !baseline.editor) return;
        const next = parseEditorRange(
          value,
          identity,
          baseline.editor.identities,
        );
        const previous = referenceRange.current;
        referenceRange.current = next;
        setFields((current) => remapPivotFields(previous, next, current));
      } catch {
        return;
      }
    },
    name,
    setName,
    rows,
    columns,
    values,
    filters,
    filterChoices,
    headers,
    newSheet,
    setNewSheet,
    target,
    setTarget,
    error,
    toggleRow: (field: number) => {
      setFields((current) => ({
        ...current,
        rows: toggle(current.rows, field),
        columns: current.columns.filter((value) => value !== field),
        filters: current.filters.filter((filter) => filter.field !== field),
      }));
    },
    toggleColumn: (field: number) => {
      setFields((current) => ({
        ...current,
        columns: toggle(current.columns, field),
        rows: current.rows.filter((value) => value !== field),
        filters: current.filters.filter((filter) => filter.field !== field),
      }));
    },
    toggleFilter: (field: number) => {
      setFields((current) => ({
        ...current,
        filters: current.filters.some((filter) => filter.field === field)
          ? current.filters.filter((filter) => filter.field !== field)
          : [...current.filters, { field, values: [] }],
        rows: current.rows.filter((value) => value !== field),
        columns: current.columns.filter((value) => value !== field),
      }));
    },
    setFilterValues: (
      field: number,
      selected: WorkbookPivot["filters"][number]["values"],
    ) =>
      setFields((current) => ({
        ...current,
        filters: current.filters.map((filter) =>
          filter.field === field ? { ...filter, values: selected } : filter,
        ),
      })),
    toggleValue: (field: number) =>
      setFields((current) => ({
        ...current,
        values: current.values.some((value) => value.field === field)
          ? current.values.filter((value) => value.field !== field)
          : [...current.values, { field, name: "", aggregation: "sum" }],
      })),
    setMeasure: (
      field: number,
      aggregation: WorkbookPivot["values"][number]["aggregation"],
    ) =>
      setFields((current) => ({
        ...current,
        values: current.values.map((value) =>
          value.field === field ? { ...value, aggregation } : value,
        ),
      })),
    submit,
  };
};
