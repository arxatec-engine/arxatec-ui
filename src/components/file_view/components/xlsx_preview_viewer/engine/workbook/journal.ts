import type { Workbook } from "exceljs";

export class WorkbookJournal {
  private readonly undo: (() => void)[] = [];
  private readonly cells = new Set<string>();
  private readonly occupied = new Map<string, boolean>();
  private readonly formulas = new Map<string, boolean>();
  readonly locations: { sheetId: number; row: number; column: number }[] = [];
  structural = false;

  private readonly workbook: Workbook;

  constructor(workbook: Workbook) {
    this.workbook = workbook;
  }

  cell(sheetId: number, row: number, column: number): void {
    const key = `${sheetId}:${row}:${column}`;
    if (this.cells.has(key)) return;
    this.cells.add(key);
    this.locations.push({ sheetId, row, column });
    const cell = this.workbook
      .getWorksheet(sheetId)!
      .getCell(row + 1, column + 1);
    const previous = structuredClone(cell.model);
    this.formulas.set(key, Boolean(cell.formula));
    this.occupied.set(
      key,
      previous.type !== 0 || Object.keys(previous.style ?? {}).length > 0,
    );
    if (!this.structural)
      this.undo.push(() => {
        this.workbook
          .getWorksheet(sheetId)!
          .getCell(row + 1, column + 1).model = previous;
      });
  }

  structure(): void {
    if (this.structural) return;
    this.structural = true;
    const previous = structuredClone(this.workbook.model);
    this.undo.push(() => {
      this.workbook.model = previous;
    });
    this.cells.clear();
  }

  rollback(): void {
    for (const undo of [...this.undo].reverse()) undo();
  }

  formulaDelta(): number {
    let delta = 0;
    for (const { sheetId, row, column } of this.locations) {
      const key = `${sheetId}:${row}:${column}`;
      const cell = this.workbook
        .getWorksheet(sheetId)!
        .getCell(row + 1, column + 1);
      delta += Number(Boolean(cell.formula)) - Number(this.formulas.get(key));
    }
    return delta;
  }

  cellDelta(): number {
    let delta = 0;
    for (const { sheetId, row, column } of this.locations) {
      const key = `${sheetId}:${row}:${column}`;
      if (!this.occupied.has(key)) continue;
      const cell = this.workbook
        .getWorksheet(sheetId)!
        .getCell(row + 1, column + 1);
      const occupied = cell.type !== 0 || Object.keys(cell.style).length > 0;
      delta += Number(occupied) - Number(this.occupied.get(key));
    }
    return delta;
  }
}
