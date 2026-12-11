import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import type {
  SpreadsheetCellEditing,
  SpreadsheetInputChange,
} from "../../types/interaction";
import { registerSpreadsheetDraft } from "../../utilities/editor/register_draft";

export const useCellInput = (
  editing: SpreadsheetCellEditing,
  sheet: string,
) => {
  const [value, setValue] = useState(editing.initialValue);
  const valueRef = useRef(value);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  const working = useRef<Promise<boolean> | null>(null);
  const owner = useRef({});
  const original = useRef(editing.originalValue);
  const latest = useRef(editing);
  useLayoutEffect(() => {
    latest.current = editing;
  }, [editing]);
  const commit = (movement?: "next" | "down"): boolean | Promise<boolean> => {
    if (finished.current) return true;
    if (working.current) return working.current;
    const current = latest.current;
    if (current.readOnly) return false;
    const submitted = valueRef.current;
    if (submitted === original.current) {
      finished.current = true;
      registerSpreadsheetDraft(current.controller, owner.current, null, false);
      current.close(movement);
      return true;
    }
    const complete = (accepted: boolean) => {
      if (!accepted) {
        if (
          current.draft?.canEdit?.() !== false &&
          valueRef.current === original.current
        )
          registerSpreadsheetDraft(
            current.controller,
            owner.current,
            () => commit(),
            false,
          );
        return false;
      }
      original.current = submitted;
      if (valueRef.current !== submitted) {
        registerSpreadsheetDraft(
          current.controller,
          owner.current,
          () => commit(),
          true,
        );
        return false;
      }
      finished.current = true;
      registerSpreadsheetDraft(current.controller, owner.current, null, false);
      current.close(movement);
      return true;
    };
    const edit = {
      kind: "cell" as const,
      sheet,
      row: current.row,
      column: current.column,
      input: submitted,
    };
    const result = current.draft?.commitAsync
      ? current.draft.commitAsync(submitted)
      : current.controller.applyAsync && !current.draft
        ? current.controller.applyAsync(edit)
        : current.draft
          ? current.draft.commit(submitted)
          : current.controller.apply(edit);
    if (typeof result === "boolean") return complete(result);
    const request = result
      .then(complete, () => false)
      .finally(() => {
        working.current = null;
      });
    working.current = request;
    return request;
  };
  const change = (next: string, change?: SpreadsheetInputChange) => {
    valueRef.current = next;
    setValue(next);
    latest.current.change?.(next);
    latest.current.draft?.updateInput?.(next, change);
    registerSpreadsheetDraft(
      latest.current.controller,
      owner.current,
      () => commit(),
      Boolean(working.current) || next !== original.current,
    );
  };
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.setSelectionRange(
      valueRef.current.length,
      valueRef.current.length,
    );
    registerSpreadsheetDraft(
      editing.controller,
      owner.current,
      () => commit(),
      valueRef.current !== editing.originalValue,
    );
    return () => {
      if (!editing.controller.retainDraft)
        registerSpreadsheetDraft(
          editing.controller,
          owner.current,
          null,
          false,
        );
    };
  }, []);
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    const grid = event.currentTarget.closest<HTMLElement>('[role="grid"]');
    if ((event.key === "Enter" && !event.altKey) || event.key === "Tab") {
      event.preventDefault();
      const accepted = commit(event.key === "Tab" ? "next" : "down");
      if (typeof accepted === "boolean") {
        if (accepted) grid?.focus();
      } else
        void accepted.then((saved) => {
          if (saved) grid?.focus();
        });
    } else if (event.key === "Escape" && !working.current) {
      event.preventDefault();
      finished.current = true;
      registerSpreadsheetDraft(editing.controller, owner.current, null, false);
      editing.close();
      grid?.focus();
    }
  };
  return {
    value,
    inputRef,
    change,
    commit: () => commit(),
    onKeyDown,
    captureReference: (input: string, start: number, end: number) =>
      latest.current.draft?.captureReference?.(input, start, end),
  };
};
