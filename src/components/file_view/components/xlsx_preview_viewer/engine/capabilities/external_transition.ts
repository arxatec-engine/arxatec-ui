import type { EngineState } from "../domain/state.js";
import { cachedExternalFormulaCells } from "./external_calculation.js";
import { unsupportedWorkbookFeature } from "./types.js";

function stableKey(
  state: EngineState,
  nativeId: number,
  row: number,
  column: number,
): string {
  const identity = state.sheets.find((sheet) => sheet.nativeId === nativeId);
  return JSON.stringify([
    identity?.id,
    identity?.rows[row],
    identity?.columns[column],
  ]);
}

export class ExternalCalculationTransition {
  private readonly frozen: Set<string>;
  private readonly formulas = new Set<string>();

  constructor(state: EngineState) {
    this.frozen = new Set(
      [...cachedExternalFormulaCells(state)].map((key) => {
        const [sheet, row, column] = key.split(":").map(Number);
        return stableKey(state, sheet, row, column);
      }),
    );
    state.workbook.eachSheet((sheet) =>
      sheet.eachRow((row) =>
        row.eachCell((cell) => {
          if (cell.formula)
            this.formulas.add(
              stableKey(state, sheet.id, row.number - 1, Number(cell.col) - 1),
            );
        }),
      ),
    );
  }

  assertStable(state: EngineState): void {
    for (const key of cachedExternalFormulaCells(state)) {
      const [sheet, row, column] = key.split(":").map(Number);
      const identity = stableKey(state, sheet, row, column);
      if (!this.frozen.has(identity) && this.formulas.has(identity))
        throw unsupportedWorkbookFeature("external_calculation");
    }
  }
}
