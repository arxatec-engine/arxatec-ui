import { useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import type { SpreadsheetInputChange } from "../../types/interaction";
import { useSpreadsheetFormulaReference } from "../../contexts/formula_reference";
import {
  spreadsheetReferenceAllowed,
  spreadsheetSelectionAddress,
} from "../../utilities/formula_reference";
import { completeSpreadsheetFunction } from "../../utilities/formula_functions";

interface Options {
  input: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  value: string;
  sheet: string;
  enabled: boolean;
  change: (value: string, change?: SpreadsheetInputChange) => void;
  captureReference?: (input: string, start: number, end: number) => void;
}

export const useFormulaReference = (options: Options) => {
  const context = useSpreadsheetFormulaReference();
  const latest = useRef(options);
  const owner = useRef({});
  const before = useRef<{
    value: string;
    start: number;
    end: number;
    type: string;
  } | null>(null);
  const picking = useRef<{ value: string; start: number; end: number } | null>(
    null,
  );
  const last = useRef<{ value: string; start: number; end: number } | null>(
    null,
  );
  useLayoutEffect(() => {
    latest.current = options;
  }, [options]);
  useLayoutEffect(() => {
    const node = options.input.current;
    if (!node) return;
    const record = (event: Event) => {
      before.current = {
        value: node.value,
        start: node.selectionStart ?? 0,
        end: node.selectionEnd ?? 0,
        type:
          "inputType" in event && typeof event.inputType === "string"
            ? event.inputType
            : "",
      };
    };
    node.addEventListener("beforeinput", record);
    return () => node.removeEventListener("beforeinput", record);
  }, [options.input]);
  const release = () => {
    picking.current = null;
    last.current = null;
    context?.release(owner.current);
  };
  useLayoutEffect(() => () => context?.release(owner.current), [context]);
  const focus = () => {
    if (!context) return;
    context.register({
      owner: owner.current,
      begin: () => {
        const { input, enabled } = latest.current;
        const node = input.current;
        if (!enabled || !node || document.activeElement !== node) return false;
        let value = node.value;
        let start = node.selectionStart ?? value.length;
        let end = node.selectionEnd ?? start;
        const completed =
          start === end ? completeSpreadsheetFunction(value, start) : null;
        if (completed) {
          latest.current.change(completed, { start, end });
          value = completed;
          start++;
          end++;
          node.value = value;
          node.setSelectionRange(start, end);
        }
        const previous = last.current;
        if (
          previous?.value === value &&
          start === end &&
          end === previous.end
        ) {
          start = previous.start;
          end = previous.end;
        }
        if (!spreadsheetReferenceAllowed(value, start)) return false;
        picking.current = { value, start, end };
        return true;
      },
      select: (sheet, selection) => {
        const picked = picking.current;
        const current = latest.current;
        if (!picked || !current.enabled) return false;
        const prefix =
          sheet === current.sheet ? "" : `'${sheet.replace(/'/g, "''")}'!`;
        const reference = prefix + spreadsheetSelectionAddress(selection);
        const value =
          picked.value.slice(0, picked.start) +
          reference +
          picked.value.slice(picked.end);
        const end = picked.start + reference.length;
        const replacedEnd =
          last.current?.start === picked.start &&
          last.current.value === current.input.current?.value
            ? last.current.end
            : picked.end;
        last.current = { value, start: picked.start, end };
        current.change(value, { start: picked.start, end: replacedEnd });
        current.captureReference?.(value, picked.start, end);
        const node = current.input.current;
        if (node) {
          node.value = value;
          node.setSelectionRange(end, end);
        }
        return true;
      },
      end: () => {
        picking.current = null;
      },
    });
  };
  return {
    focus,
    release,
    change: (value: string) => {
      const previous = before.current;
      before.current = null;
      let edit: SpreadsheetInputChange | undefined;
      if (previous && previous.value === latest.current.value) {
        edit = { start: previous.start, end: previous.end };
        if (edit.start === edit.end && value.length < previous.value.length) {
          const count = previous.value.length - value.length;
          if (previous.type.includes("Backward"))
            edit.start = Math.max(0, edit.start - count);
          else edit.end += count;
        }
      }
      picking.current = null;
      last.current = null;
      context?.clear(owner.current);
      return edit;
    },
  };
};
