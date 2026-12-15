import { useMemo, useState } from "react";
import type { SpreadsheetSheet } from "../../types";
export const useSheetSearch = (sheet: SpreadsheetSheet) => {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(-1);
  const matches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return [];
    return Object.entries(sheet.cells)
      .flatMap(([key, cell]) => {
        const [row, column] = key.split(":").map(Number);
        return !sheet.rows[row]?.hidden &&
          !sheet.columns[column]?.hidden &&
          cell.text.toLocaleLowerCase().includes(term)
          ? [{ row, column }]
          : [];
      })
      .sort((a, b) => a.row - b.row || a.column - b.column);
  }, [sheet, query]);
  const current = matches.length ? Math.min(index, matches.length - 1) : -1;
  return {
    query,
    matches,
    current,
    change: (value: string) => {
      setQuery(value);
      setIndex(-1);
    },
    move: (direction: -1 | 1) => {
      if (!matches.length) return null;
      const next =
        ((current < 0 ? (direction === 1 ? -1 : 0) : current) +
          direction +
          matches.length) %
        matches.length;
      setIndex(next);
      return matches[next];
    },
    first: () => {
      setIndex(0);
      return matches[0] ?? null;
    },
  };
};
