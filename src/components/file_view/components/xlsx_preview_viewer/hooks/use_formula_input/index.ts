import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSpreadsheetEditing } from "../../contexts/editing";
import { spreadsheetInput } from "../../utilities/editing/value";
import type { SpreadsheetCellDraft } from "../../types/interaction";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";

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
  const value = spreadsheetInput(sheet.cells[`${row}:${column}`]);
  const [input, setInput] = useState(value);
  const draft = useRef(value),
    original = useRef(value),
    dirty = useRef(false),
    focused = useRef(false);
  const cell = useRef<SpreadsheetCellDraft | null>(null);
  const commit = () => {
    if (!editor || !dirty.current) {
      editor?.registerDraft(null, false);
      return;
    }
    const accepted = cell.current
      ? cell.current.commit(draft.current)
      : editor.apply({
          kind: "cell",
          sheet: sheet.name,
          row,
          column,
          input: draft.current,
        });
    if (accepted) {
      dirty.current = false;
      original.current = draft.current;
      cell.current = null;
      editor.registerDraft(null, false);
    }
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
      if (focused.current) latestEditor.current?.registerDraft(null, false);
    },
    [],
  );
  return {
    editor,
    input,
    value,
    row,
    column,
    commit,
    focus: () => {
      focused.current = true;
      cell.current = editor?.beginCell?.(sheet.name, row, column) ?? null;
    },
    blur: () => {
      commit();
      focused.current = false;
    },
    change: (value: string) => {
      if (!dirty.current && !cell.current)
        cell.current = editor?.beginCell?.(sheet.name, row, column) ?? null;
      draft.current = value;
      dirty.current = value !== original.current;
      setInput(value);
      editor?.registerDraft(commit, dirty.current);
    },
  };
};
