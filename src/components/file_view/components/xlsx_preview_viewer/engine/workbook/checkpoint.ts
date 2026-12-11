import type { EngineState } from "../domain/state.js";
import { WorkbookJournal } from "./journal.js";

export class WorkbookCheckpoint {
  readonly journal: WorkbookJournal;
  private readonly state: EngineState;
  private readonly previous: EngineState;
  readonly lengths: {
    sheet: EngineState["sheets"][number];
    rows: number;
    columns: number;
    nextRow: number;
    nextColumn: number;
  }[];

  constructor(state: EngineState, structural = false) {
    this.state = state;
    this.journal = new WorkbookJournal(state.workbook);
    this.lengths = state.sheets.map((sheet) => ({
      sheet,
      rows: sheet.rows.length,
      columns: sheet.columns.length,
      nextRow: sheet.nextRow,
      nextColumn: sheet.nextColumn,
    }));
    this.previous = {
      ...state,
      sheets: structural ? structuredClone(state.sheets) : state.sheets,
      objects: structuredClone(state.objects),
      pivotRanges: structuredClone(state.pivotRanges),
      pivotReports: new Map(state.pivotReports),
      pivotCaches: new Map(state.pivotCaches),
      dirtyCells: new Set(state.dirtyCells),
      viewChanges: new Set(state.viewChanges),
    };
  }

  rollback(): void {
    this.journal.rollback();
    for (const length of this.lengths) {
      length.sheet.rows.length = length.rows;
      length.sheet.columns.length = length.columns;
      length.sheet.nextRow = length.nextRow;
      length.sheet.nextColumn = length.nextColumn;
    }
    Object.assign(this.state, this.previous);
  }
}
