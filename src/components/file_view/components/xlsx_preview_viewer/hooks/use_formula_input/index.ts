import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSpreadsheetEditing } from "../../contexts/editing";
import { spreadsheetFormulaInput } from "../../utilities/formula_input";
import type {
  SpreadsheetCellDraft,
  SpreadsheetInputChange,
} from "../../types/interaction";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { registerSpreadsheetDraft } from "../../utilities/editor/register_draft";
import {
  spreadsheetCircularReference,
  spreadsheetFormulaIncomplete,
} from "../../utilities/formula_functions";

export const useFormulaInput = (
  sheet: SpreadsheetSheet,
  selection: SpreadsheetSelection | null,
) => {
  const editor = useSpreadsheetEditing();
  const latestEditor = useRef(editor);
  useLayoutEffect(() => {
    latestEditor.current = editor;
  }, [editor]);
  const selectedRow = selection?.anchor.row ?? 0,
    selectedColumn = selection?.anchor.column ?? 0;
  const [target, setTarget] = useState<{
    sheet: string;
    row: number;
    column: number;
    draft?: SpreadsheetCellDraft | null;
  } | null>(null);
  const position = target?.draft?.position() ?? target;
  const row = position?.row ?? selectedRow,
    column = position?.column ?? selectedColumn;
  const host = position?.sheet ?? sheet.name;
  const value = spreadsheetFormulaInput(
    sheet.cells[`${selectedRow}:${selectedColumn}`],
  );
  const latestValue = useRef(value);
  useLayoutEffect(() => {
    latestValue.current = value;
  }, [value]);
  const [input, setInput] = useState(value);
  const [isDirty, setDirty] = useState(false);
  const draft = useRef(value),
    original = useRef(value),
    dirty = useRef(false),
    focused = useRef(false);
  const cell = useRef<SpreadsheetCellDraft | null>(null);
  const preparedTarget = useRef<{
    sheet: string;
    row: number;
    column: number;
  } | null>(null);
  const working = useRef<Promise<boolean> | null>(null);
  const explicit = useRef(false);
  const [owner] = useState(() => ({}));
  const markDirty = (value: boolean) => {
    dirty.current = value;
    setDirty(value);
  };
  const clear = () => {
    markDirty(false);
    cell.current = null;
    preparedTarget.current = null;
    setTarget(null);
    explicit.current = false;
    if (editor) registerSpreadsheetDraft(editor, owner, null, false);
  };
  const commit = () => {
    if (working.current) return working.current;
    if (!dirty.current) {
      if (editor) registerSpreadsheetDraft(editor, owner, null, false);
      return true;
    }
    if (!editor) return false;
    const submitted = draft.current;
    if (spreadsheetFormulaIncomplete(submitted)) return false;
    const destination = cell.current?.position() ??
      preparedTarget.current ?? { sheet: host, row, column };
    if (
      spreadsheetCircularReference(
        submitted,
        { name: destination.sheet },
        destination.row,
        destination.column,
      )
    )
      return false;
    const target = cell.current;
    const edit = {
      kind: "cell",
      sheet: destination.sheet,
      row: destination.row,
      column: destination.column,
      input: submitted,
    } as const;
    const accepted = target?.commitAsync
      ? target.commitAsync(submitted)
      : target
        ? target.commit(submitted)
        : editor.applyAsync
          ? editor.applyAsync(edit)
          : editor.apply(edit);
    const complete = (accepted: boolean) => {
      if (!accepted) {
        if (
          target?.canEdit?.() !== false &&
          draft.current === original.current
        ) {
          clear();
          original.current = latestValue.current;
          draft.current = latestValue.current;
          setInput(latestValue.current);
        }
        return false;
      }
      if (cell.current !== target) return false;
      original.current = submitted;
      if (draft.current !== submitted) {
        markDirty(true);
        registerSpreadsheetDraft(editor, owner, commit, true);
        return false;
      }
      clear();
      return true;
    };
    if (typeof accepted === "boolean") return complete(accepted);
    const request = accepted
      .then(complete, () => false)
      .finally(() => {
        working.current = null;
      });
    working.current = request;
    return request;
  };
  useEffect(() => {
    if (dirty.current) return;
    setTarget(null);
    draft.current = value;
    original.current = value;
    setInput(value);
    if (focused.current)
      cell.current =
        editor?.beginCell?.(sheet.name, selectedRow, selectedColumn) ?? null;
  }, [value, selectedRow, selectedColumn, sheet.id]);
  useEffect(
    () => () => {
      if (focused.current && !latestEditor.current?.retainDraft)
        if (latestEditor.current)
          registerSpreadsheetDraft(latestEditor.current, owner, null, false);
    },
    [],
  );
  return {
    editor,
    canEdit: Boolean(editor && editor.canRegisterDraft?.(owner) !== false),
    editing: target !== null,
    dirty: isDirty,
    input,
    value,
    sheet: host,
    row,
    column,
    commit,
    captureReference: (input: string, start: number, end: number) =>
      cell.current?.captureReference?.(input, start, end),
    prepare: (input: string, next: { row: number; column: number }) => {
      if (
        !editor ||
        dirty.current ||
        working.current ||
        editor.canRegisterDraft?.(owner) === false
      )
        return false;
      cell.current =
        editor.beginCell?.(sheet.name, next.row, next.column) ?? null;
      preparedTarget.current = { ...next, sheet: sheet.name };
      setTarget({ ...next, sheet: sheet.name, draft: cell.current });
      original.current = spreadsheetFormulaInput(
        sheet.cells[`${next.row}:${next.column}`],
      );
      draft.current = input;
      cell.current?.updateInput?.(input);
      markDirty(input !== original.current);
      explicit.current = true;
      focused.current = true;
      setInput(input);
      registerSpreadsheetDraft(editor, owner, commit, dirty.current);
      return true;
    },
    cancel: () => {
      if (working.current || !editor) return false;
      clear();
      original.current = latestValue.current;
      draft.current = latestValue.current;
      setInput(latestValue.current);
      return true;
    },
    focus: () => {
      focused.current = true;
      if (!dirty.current)
        cell.current = editor?.beginCell?.(sheet.name, row, column) ?? null;
    },
    blur: () => {
      if (!explicit.current && !spreadsheetFormulaIncomplete(draft.current))
        commit();
      focused.current = false;
    },
    change: (value: string, change?: SpreadsheetInputChange) => {
      if (!editor || editor.canRegisterDraft?.(owner) === false) return;
      if (!dirty.current && !cell.current)
        cell.current = editor?.beginCell?.(sheet.name, row, column) ?? null;
      if (!dirty.current)
        setTarget({ row, column, sheet: sheet.name, draft: cell.current });
      draft.current = value;
      cell.current?.updateInput?.(value, change);
      markDirty(Boolean(working.current) || value !== original.current);
      setInput(value);
      registerSpreadsheetDraft(editor, owner, commit, dirty.current);
    },
  };
};
