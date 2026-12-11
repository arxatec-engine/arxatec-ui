import { useRef, useState } from "react";
import { useSpreadsheetNavigation } from "../../contexts/navigation";
import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSheet } from "../../types";

export const useSheetActions = (sheet: SpreadsheetSheet) => {
  const editor = useSpreadsheetAdvanced();
  const navigation = useSpreadsheetNavigation();
  const [action, setAction] = useState<
    "add" | "rename" | "duplicate" | "delete" | null
  >(null);
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const identity = editor?.identities.find(
    (identity) => identity.id === sheet.id,
  );
  const request = (next: NonNullable<typeof action>) => {
    if (inFlight.current) return;
    let value = sheet.name;
    if (next === "add" || next === "duplicate") {
      const base =
        next === "add"
          ? (editor?.labels.sheet ?? "Sheet")
          : sheet.name.slice(0, 20);
      let count = 1;
      while (
        editor?.identities.some(
          (sheet) =>
            sheet.name.toLowerCase() === `${base}${count}`.toLowerCase(),
        )
      )
        count++;
      value = `${base}${count}`;
    }
    setName(value);
    setAction(next);
  };
  const submit = async () => {
    if (!editor || !identity || editor.readOnly || !action || inFlight.current)
      return;
    inFlight.current = true;
    setSubmitting(true);
    const id = crypto.randomUUID();
    const operation =
      action === "add"
        ? {
            kind: "sheet_add" as const,
            sheetId: id,
            name,
            afterId: identity.id,
          }
        : action === "duplicate"
          ? {
              kind: "sheet_duplicate" as const,
              sheetId: identity.id,
              newId: id,
              name,
            }
          : action === "delete"
            ? { kind: "sheet_remove" as const, sheetId: identity.id }
            : { kind: "sheet_rename" as const, sheetId: identity.id, name };
    try {
      if (await editor.apply({ operations: [operation] })) {
        if (action === "add" || action === "duplicate")
          navigation?.navigate(id, undefined, undefined, {
            allowPending: true,
          });
        setAction(null);
      }
    } catch (error) {
      editor.reportError(error);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };
  const move = (direction: -1 | 1) => {
    if (!editor || !identity || editor.readOnly || inFlight.current) return;
    const index = editor.identities.findIndex(
      (sheet) => sheet.id === identity.id,
    );
    const target = direction < 0 ? index - 2 : index + 1;
    if (index + direction < 0 || index + direction >= editor.identities.length)
      return;
    void editor.apply({
      operations: [
        {
          kind: "sheet_move",
          sheetId: identity.id,
          afterId: target < 0 ? null : editor.identities[target].id,
        },
      ],
    });
  };
  return {
    editor,
    identity,
    action,
    request,
    setAction: (next: typeof action) => {
      if (!inFlight.current) setAction(next);
    },
    submitting,
    canMoveLeft: Boolean(
      identity &&
      editor &&
      editor.identities.findIndex((entry) => entry.id === identity.id) > 0,
    ),
    canMoveRight: Boolean(
      identity &&
      editor &&
      editor.identities.findIndex((entry) => entry.id === identity.id) <
        editor.identities.length - 1,
    ),
    name,
    setName,
    submit,
    move,
  };
};
