import type { FormulaReference } from "../../engine/formulas/intent.js";
import type { SpreadsheetInputChange } from "../../types/interaction";

export function moveDraftReferences(
  previous: string,
  next: string,
  references: FormulaReference[],
  change?: SpreadsheetInputChange,
): FormulaReference[] {
  if (
    change &&
    change.start >= 0 &&
    change.end >= change.start &&
    change.end <= previous.length
  ) {
    const nextEnd = next.length - previous.length + change.end;
    if (
      nextEnd >= change.start &&
      previous.slice(0, change.start) === next.slice(0, change.start) &&
      previous.slice(change.end) === next.slice(nextEnd)
    )
      return references.flatMap((reference) => {
        if (reference.start + reference.token.length <= change.start)
          return [reference];
        if (reference.start >= change.end)
          return [
            {
              ...reference,
              start: reference.start + next.length - previous.length,
            },
          ];
        return [];
      });
  }
  let start = 0;
  while (
    start < previous.length &&
    start < next.length &&
    previous[start] === next[start]
  )
    start++;
  let oldEnd = previous.length,
    newEnd = next.length;
  while (
    oldEnd > start &&
    newEnd > start &&
    previous[oldEnd - 1] === next[newEnd - 1]
  ) {
    oldEnd--;
    newEnd--;
  }
  const moved = references
    .flatMap((reference) => {
      if (reference.start + reference.token.length <= start) return [reference];
      if (reference.start >= oldEnd)
        return [{ ...reference, start: reference.start + newEnd - oldEnd }];
      return [];
    })
    .filter(
      (reference) =>
        next.slice(
          reference.start,
          reference.start + reference.token.length,
        ) === reference.token,
    );
  let suffix = 0;
  while (
    suffix < previous.length &&
    suffix < next.length &&
    previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
  )
    suffix++;
  let prefix = 0;
  while (
    prefix < previous.length - suffix &&
    prefix < next.length - suffix &&
    previous[prefix] === next[prefix]
  )
    prefix++;
  const alternate = references.flatMap((reference) => {
    if (reference.start + reference.token.length <= prefix) return [reference];
    if (reference.start >= previous.length - suffix)
      return [
        {
          ...reference,
          start: reference.start + next.length - previous.length,
        },
      ];
    return [];
  });
  if (JSON.stringify(moved) !== JSON.stringify(alternate))
    throw new Error("SPREADSHEET_FORMULA_REFERENCE_INVALID");
  return moved;
}
