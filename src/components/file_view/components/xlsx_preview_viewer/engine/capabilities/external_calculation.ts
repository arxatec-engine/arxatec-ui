import type { EngineState } from "../domain/state.js";
import { referencePattern } from "../formulas/references.js";
import {
  externalWorkbookGraph,
  formulaUsesExternalName,
} from "./external_graph.js";

interface FormulaLocation {
  key: string;
  sheet: number;
  row: number;
  column: number;
  formula: string;
  dependencies: {
    sheet: number;
    firstRow: number;
    lastRow: number;
    firstColumn: number;
    lastColumn: number;
  }[];
}

function point(address: string): { row: number; column: number } {
  const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(address)!;
  return {
    row: Number(match[2]) - 1,
    column:
      [...match[1].toUpperCase()].reduce(
        (result, letter) => result * 26 + letter.charCodeAt(0) - 64,
        0,
      ) - 1,
  };
}

export function cachedExternalFormulaCells(state: EngineState): Set<string> {
  if (state.features.capabilities.calculation !== "cached_external")
    return new Set();
  const names = externalWorkbookGraph(state.features.context).names.map(
    (node) => node.getAttribute("name") ?? "",
  );
  const formulas: FormulaLocation[] = [];
  state.workbook.eachSheet((sheet) =>
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        if (cell.formula)
          formulas.push({
            key: `${sheet.id}:${row.number - 1}:${Number(cell.col) - 1}`,
            sheet: sheet.id,
            row: row.number - 1,
            column: Number(cell.col) - 1,
            formula: cell.formula,
            dependencies: [],
          });
      }),
    ),
  );
  const frozen = new Set(
    formulas
      .filter((cell) => formulaUsesExternalName(cell.formula, names))
      .map((cell) => cell.key),
  );
  if (!frozen.size) return frozen;
  const all = () => new Set(formulas.map((cell) => cell.key));
  const internalNames = state.workbook.definedNames.model;
  for (const cell of formulas) {
    if (frozen.has(cell.key)) continue;
    let expression = cell.formula.replace(/"(?:[^"]|"")*"/g, '""');
    if (
      /\b(?:INDIRECT|OFFSET)\s*\(|\$?[A-Z]{1,3}:\$?[A-Z]{1,3}|\$?\d+:\$?\d+|(?:'(?:[^']|'')*:[^']*'|[\w.\u00c0-\uffff]+:[\w.\u00c0-\uffff]+)!/i.test(
        expression,
      )
    )
      return all();
    for (const name of internalNames)
      if (formulaUsesExternalName(expression, [name.name]))
        expression += `,${name.ranges.join(",")}`;
    for (const match of expression.matchAll(new RegExp(referencePattern))) {
      const named = match[2]?.startsWith("'")
        ? match[2].slice(1, -1).replace(/''/g, "'")
        : match[2];
      const sheet = named
        ? state.sheets.find(
            (identity) => identity.name.toLowerCase() === named.toLowerCase(),
          )?.nativeId
        : cell.sheet;
      if (sheet === undefined) return all();
      const start = point(match[3]),
        end = point(match[4] ?? match[3]);
      cell.dependencies.push({
        sheet,
        firstRow: start.row,
        lastRow: end.row,
        firstColumn: start.column,
        lastColumn: end.column,
      });
    }
  }
  let comparisons = 0;
  for (let changed = true; changed;) {
    changed = false;
    const sources = formulas.filter((cell) => frozen.has(cell.key));
    for (const cell of formulas) {
      if (frozen.has(cell.key)) continue;
      const depends = cell.dependencies.some((range) =>
        sources.some((source) => {
          if (++comparisons > 250_000) return true;
          return (
            source.sheet === range.sheet &&
            source.row >= range.firstRow &&
            source.row <= range.lastRow &&
            source.column >= range.firstColumn &&
            source.column <= range.lastColumn
          );
        }),
      );
      if (comparisons > 250_000) return all();
      if (depends) {
        frozen.add(cell.key);
        changed = true;
      }
    }
  }
  return frozen;
}
