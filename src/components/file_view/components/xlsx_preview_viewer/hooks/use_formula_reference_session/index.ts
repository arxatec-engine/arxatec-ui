import { useMemo, useRef, useState } from "react";
import type { SpreadsheetFormulaReference } from "../../contexts/formula_reference";
import type { SpreadsheetSelection } from "../../types";

export const useFormulaReferenceSession = () => {
  const active = useRef<SpreadsheetFormulaReference | null>(null);
  const [selection, setSelection] = useState<SpreadsheetSelection | null>(null);
  const context = useMemo(
    () => ({
      register: (reference: SpreadsheetFormulaReference) => {
        active.current = reference;
      },
      release: (owner: object) => {
        if (active.current?.owner !== owner) return;
        active.current = null;
        setSelection(null);
      },
      clear: (owner: object) => {
        if (active.current?.owner === owner) setSelection(null);
      },
      begin: () => active.current?.begin() ?? false,
      end: () => active.current?.end(),
    }),
    [],
  );
  return {
    context,
    selection,
    select: (sheet: string, next: SpreadsheetSelection | null) => {
      if (next && active.current?.select(sheet, next)) {
        setSelection(next);
        return true;
      }
      setSelection(null);
      return false;
    },
  };
};
