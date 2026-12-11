import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSpreadsheetEditing } from "../../contexts/editing";
import { spreadsheetFormulaInput } from "../../utilities/formula_input";
import type {
  SpreadsheetCellDraft,
  SpreadsheetInputChange,
} from "../../types/interaction";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { registerSpreadsheetDraft } from "../../utilities/editor/register_draft";

export const useFormulaInput = (
  sheet: SpreadsheetSheet,
  selection: SpreadsheetSelection | null,
) => {
  const editor = useSpreadsheetEditing();
  const latestEditor = useRef(editor);
  useLayoutEffect(() => {
    latestEditor.current = editor;
  }, [editor]);
  const row = selection?.focus.row ?? 0,
    column = selection?.focus.column ?? 0;
  const value = spreadsheetFormulaInput(sheet.cells[`${row}:${column}`]);
  const latestValue = useRef(value);
  useLayoutEffect(() => {
    latestValue.current = value;
  }, [value]);
  const [input, setInput] = useState(value);
  const draft = useRef(value),
    original = useRef(value),
    dirty = useRef(false),
    focused = useRef(false);
  const cell = useRef<SpreadsheetCellDraft | null>(null);
  const working = useRef<Promise<boolean> | null>(null);
  const [owner] = useState(() => ({}));
  const commit = () => {
    if (working.current) return working.current;
    if (!dirty.current) {
      if (editor) registerSpreadsheetDraft(editor, owner, null, false);
      return true;
    }
    if (!editor) return false;
    const submitted = draft.current;
    const target = cell.current;
    const edit = {
      kind: "cell",
      sheet: sheet.name,
      row,
      column,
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
          dirty.current = false;
          cell.current = null;
          original.current = latestValue.current;
          draft.current = latestValue.current;
          setInput(latestValue.current);
          registerSpreadsheetDraft(editor, owner, null, false);
        }
        return false;
      }
      if (cell.current !== target) return false;
      original.current = submitted;
      if (draft.current !== submitted) {
        dirty.current = true;
        registerSpreadsheetDraft(editor, owner, commit, true);
        return false;
      }
      dirty.current = false;
      original.current = submitted;
      cell.current = null;
      registerSpreadsheetDraft(editor, owner, null, false);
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
    draft.current = value;
    original.current = value;
    setInput(value);
    if (focused.current)
      cell.current = editor?.beginCell?.(sheet.name, row, column) ?? null;
  }, [value, row, column, sheet.id]);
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
    input,
    value,
    row,
    column,
    commit,
    captureReference: (input: string, start: number, end: number) =>
      cell.current?.captureReference?.(input, start, end),
    cancel: () => {
      if (working.current || !editor) return false;
      dirty.current = false;
      cell.current = null;
      original.current = latestValue.current;
      draft.current = latestValue.current;
      setInput(latestValue.current);
      registerSpreadsheetDraft(editor, owner, null, false);
      return true;
    },
    focus: () => {
      focused.current = true;
      if (!dirty.current)
        cell.current = editor?.beginCell?.(sheet.name, row, column) ?? null;
    },
    blur: () => {
      commit();
      focused.current = false;
    },
    change: (value: string, change?: SpreadsheetInputChange) => {
      if (!editor || editor.canRegisterDraft?.(owner) === false) return;
      if (!dirty.current && !cell.current)
        cell.current = editor?.beginCell?.(sheet.name, row, column) ?? null;
      draft.current = value;
      cell.current?.updateInput?.(value, change);
      dirty.current = Boolean(working.current) || value !== original.current;
      setInput(value);
      registerSpreadsheetDraft(editor, owner, commit, dirty.current);
    },
  };
};
