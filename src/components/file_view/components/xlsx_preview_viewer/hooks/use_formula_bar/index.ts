import { useRef, type KeyboardEvent } from "react";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useSpreadsheetNavigation } from "../../contexts/navigation";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { spreadsheetAutoSum } from "../../utilities/autosum";
import {
  completeSpreadsheetFunction,
  spreadsheetCircularReference,
  spreadsheetFormulaIncomplete,
} from "../../utilities/formula_functions";
import { useFormulaInput } from "../use_formula_input";
import { useFormulaReference } from "../use_formula_reference";

export const useFormulaBar = (
  sheet: SpreadsheetSheet,
  selection: SpreadsheetSelection | null,
  sheetKey?: string,
) => {
  const advanced = useSpreadsheetAdvanced();
  const navigation = useSpreadsheetNavigation();
  const form = useFormulaInput(sheet, selection);
  const input = useRef<HTMLInputElement>(null);
  const reference = useFormulaReference({
    input,
    value: form.input,
    sheet: form.sheet,
    enabled: form.canEdit,
    change: form.change,
    captureReference: form.captureReference,
  });
  const circular =
    form.editing &&
    spreadsheetCircularReference(
      form.input,
      { name: form.sheet },
      form.row,
      form.column,
    );
  const incomplete = spreadsheetFormulaIncomplete(form.input);
  const commit = async () => {
    if (await form.commit()) reference.release();
  };
  const cancel = () => {
    if (!form.cancel()) return false;
    reference.release();
    return true;
  };
  const prepare = (
    value: string,
    position = { row: form.row, column: form.column },
  ) => {
    if (!form.prepare(value, position)) return;
    reference.release();
    navigation?.navigate(
      sheetKey ?? sheet.id ?? "0",
      position.row,
      position.column,
    );
    const node = input.current;
    if (node) {
      node.value = value;
      node.focus();
      node.setSelectionRange(value.length, value.length);
    }
    reference.focus();
  };
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const caret = event.currentTarget.selectionStart ?? form.input.length;
    const completed = completeSpreadsheetFunction(form.input, caret);
    if ((event.key === "Tab" || event.key === "Enter") && completed) {
      event.preventDefault();
      event.stopPropagation();
      form.change(completed, { start: caret, end: caret });
      event.currentTarget.value = completed;
      event.currentTarget.setSelectionRange(caret + 1, caret + 1);
    }
  };
  return {
    advanced,
    form,
    input,
    reference,
    circular,
    incomplete,
    drafting: form.dirty,
    sum: spreadsheetAutoSum(sheet, selection),
    commit,
    cancel,
    prepare,
    onInputKeyDown,
  };
};
