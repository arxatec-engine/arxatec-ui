import type { EngineState } from "../domain/state.js";
import type {
  WorkbookOperation,
  WorkbookTransaction,
} from "../domain/operations.js";
import type {
  CellAddress,
  SheetIdentity,
  WorkbookMedia,
  WorkbookRevision,
} from "../domain/types.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import { parseWorkbookTransaction } from "../domain/validation.js";
import { resolveWorkbookOperation } from "../commands/normalize.js";
import { anchorWorkbookRange } from "./range.js";
import { applySortOperation } from "../commands/sort.js";
import { applyCellOperation } from "../commands/cells.js";
import { applySheetOperation } from "../commands/sheets.js";
import { applyAxisOperation } from "../commands/axes.js";
import { applyObjectOperation } from "../commands/objects.js";
import { exportWorkbook } from "../package/export.js";
import { encodeBytes } from "./base64.js";
import { captureWorkbookView } from "./view.js";
import { readCell } from "./cell.js";
import { extendAxis, resolveAddress, resolveSheet } from "./identity.js";
import { WorkbookJournal } from "./journal.js";
import { workbookCellCount, workbookFormulaCount } from "./budget.js";
import { assertWorkbookMedia } from "./media.js";

import { anchorWorkbookInputOperation } from "../commands/intent.js";

export class SpreadsheetEngine {
  private calculation?: import("../formulas/runtime.js").WorkbookFormulaRuntime;
  private calculationWork?: Promise<void>;

  private readonly state: EngineState;

  constructor(state: EngineState) {
    this.state = state;
  }

  prepareOperation(operation: WorkbookOperation): WorkbookOperation {
    return anchorWorkbookInputOperation(operation, this.state.sheets);
  }

  get revision(): number {
    return this.state.revision;
  }
  get sheets(): SheetIdentity[] {
    return this.state.sheets.map(({ id, name, state, rows, columns }) => ({
      id,
      name,
      state,
      rows: [...rows],
      columns: [...columns],
    }));
  }
  get objects() {
    return structuredClone(this.state.objects);
  }

  address(sheetId: string, row: number, column: number): CellAddress {
    if (
      !Number.isInteger(row) ||
      row < 0 ||
      row >= WORKBOOK_LIMITS.rows ||
      !Number.isInteger(column) ||
      column < 0 ||
      column >= WORKBOOK_LIMITS.columns
    )
      throw new Error("SPREADSHEET_ADDRESS_INVALID");
    const { identity } = resolveSheet(
      this.state.workbook,
      this.state.sheets,
      sheetId,
    );
    if (row >= identity.rows.length || column >= identity.columns.length)
      this.state.viewStructure = true;
    extendAxis(identity, "row", Math.max(identity.rows.length, row + 1));
    extendAxis(
      identity,
      "column",
      Math.max(identity.columns.length, column + 1),
    );
    return {
      sheetId,
      rowId: identity.rows[row],
      columnId: identity.columns[column],
    };
  }

  range(
    sheetId: string,
    startRow: number,
    endRow: number,
    startColumn: number,
    endColumn: number,
  ) {
    const { identity } = resolveSheet(
      this.state.workbook,
      this.state.sheets,
      sheetId,
    );
    return anchorWorkbookRange(identity, {
      sheetId,
      startRow,
      endRow,
      startColumn,
      endColumn,
    });
  }

  getCell(address: CellAddress) {
    return readCell(
      resolveAddress(this.state.workbook, this.state.sheets, address).cell,
      this.state.theme,
      Boolean(this.state.workbook.properties.date1904),
    );
  }
  captureView(full = false) {
    if (full) this.state.viewStructure = true;
    return captureWorkbookView(this.state);
  }
  getMedia(id: string): WorkbookMedia | undefined {
    const media = this.state.media.get(id);
    return media ? { ...media, bytes: media.bytes.slice() } : undefined;
  }

  addMedia(media: WorkbookMedia): void {
    assertWorkbookMedia(media);
    const previous = this.state.media.get(media.id);
    if (
      previous &&
      (previous.extension !== media.extension ||
        previous.bytes.length !== media.bytes.length ||
        previous.bytes.some((value, index) => value !== media.bytes[index]))
    )
      throw new Error("SPREADSHEET_MEDIA_CONFLICT");
    if (!previous && this.state.media.size >= WORKBOOK_LIMITS.objects)
      throw new Error("SPREADSHEET_OBJECT_LIMIT");
    this.state.media.set(media.id, { ...media, bytes: media.bytes.slice() });
  }

  applyWithMedia(
    transaction: WorkbookTransaction,
    media: WorkbookMedia[],
  ): WorkbookRevision {
    const previous = new Map(this.state.media);
    try {
      for (const descriptor of media) this.addMedia(descriptor);
      return this.apply(transaction);
    } catch (error) {
      this.state.media = previous;
      throw error;
    }
  }

  apply(input: WorkbookTransaction): WorkbookRevision {
    if (this.calculationWork) throw new Error("SPREADSHEET_CALCULATION_BUSY");
    const transaction = parseWorkbookTransaction(input);
    const fingerprint = JSON.stringify(transaction);
    const previous = this.state.receipts.get(transaction.id);
    if (previous) {
      if (previous.fingerprint !== fingerprint)
        throw new Error("SPREADSHEET_TRANSACTION_CONFLICT");
      return {
        revision: previous.revision,
        transactionId: transaction.id,
        changedSheets: [],
        calculationPending: this.state.calculationPending,
      };
    }
    const state = this.state;
    const journal = new WorkbookJournal(state.workbook);
    const structural = transaction.operations.some((operation) =>
      /^(?:sheet_|axis_)/.test(operation.kind),
    );
    if (
      transaction.operations.some(
        (operation) =>
          /^(?:sheet_|axis_)/.test(operation.kind) ||
          ["merge", "filter", "freeze", "dimension"].includes(operation.kind),
      )
    )
      journal.structure();
    const sheets = structural ? structuredClone(state.sheets) : undefined;
    const lengths = state.sheets.map((sheet) => ({
      sheet,
      rows: sheet.rows.length,
      columns: sheet.columns.length,
      nextRow: sheet.nextRow,
      nextColumn: sheet.nextColumn,
    }));
    const objects = structuredClone(state.objects);
    const pending = state.calculationPending;
    const pivotRanges = structuredClone(state.pivotRanges);
    const pivotReports = new Map(state.pivotReports);
    const pivotCaches = new Map(state.pivotCaches);
    const cellCount = state.cellCount;
    const formulaCount = state.formulaCount;
    const context = state.calculationContext;
    try {
      if (transaction.calculationContext) {
        state.calculationContext = transaction.calculationContext;
        state.calculationPending = true;
      }
      let cost = 0;
      for (const source of transaction.operations) {
        const operation = resolveWorkbookOperation(state, source);
        const range =
          "range" in operation
            ? operation.range
            : operation.kind === "chart_set"
              ? operation.chart.source
              : operation.kind === "pivot_set"
                ? operation.pivot.source
                : undefined;
        if (range)
          cost +=
            (range.endRow - range.startRow + 1) *
            (range.endColumn - range.startColumn + 1);
        else if (operation.kind === "paste")
          cost +=
            operation.values.length *
            Math.max(...operation.values.map((row) => row.length));
        else if (operation.kind === "cell" || operation.kind === "hyperlink")
          cost++;
        if (cost > WORKBOOK_LIMITS.cells)
          throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
        if (
          !applySortOperation(state, operation, journal) &&
          !applyCellOperation(state, operation, journal) &&
          !applySheetOperation(state, operation, journal) &&
          !applyAxisOperation(state, operation, journal) &&
          !applyObjectOperation(state, operation, journal)
        )
          throw new Error("SPREADSHEET_OPERATION_UNSUPPORTED");
      }
      state.formulaCount = journal.structural
        ? workbookFormulaCount(state.workbook)
        : formulaCount + journal.formulaDelta();
      state.cellCount = journal.structural
        ? workbookCellCount(state.workbook)
        : cellCount + journal.cellDelta();
      if (state.cellCount > WORKBOOK_LIMITS.cells)
        throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
    } catch (error) {
      journal.rollback();
      if (sheets) state.sheets = sheets;
      else
        for (const length of lengths) {
          length.sheet.rows.length = length.rows;
          length.sheet.columns.length = length.columns;
          length.sheet.nextRow = length.nextRow;
          length.sheet.nextColumn = length.nextColumn;
        }
      state.objects = objects;
      state.pivotRanges = pivotRanges;
      state.pivotReports = pivotReports;
      state.pivotCaches = pivotCaches;
      state.calculationPending = pending;
      state.cellCount = cellCount;
      state.formulaCount = formulaCount;
      state.calculationContext = context;
      throw error;
    }
    if (journal.structural) {
      state.structuralRevision++;
      state.viewStructure = true;
    }
    if (
      lengths.some(
        ({ sheet, rows, columns }) =>
          sheet.rows.length !== rows || sheet.columns.length !== columns,
      )
    )
      state.viewStructure = true;
    if (!state.viewStructure)
      for (const location of journal.locations)
        state.viewChanges.add(
          `${location.sheetId}:${location.row}:${location.column}`,
        );
    for (const location of journal.locations)
      state.dirtyCells.add(
        `${location.sheetId}:${location.row}:${location.column}`,
      );
    state.revision++;
    state.transactions.push(transaction);
    state.receipts.set(transaction.id, {
      fingerprint,
      revision: state.revision,
    });
    return {
      revision: state.revision,
      transactionId: transaction.id,
      changedSheets: state.sheets.map((sheet) => sheet.id),
      calculationPending: state.calculationPending,
    };
  }

  async calculate(): Promise<void> {
    if (!this.state.calculationPending) return;
    if (this.calculationWork) return this.calculationWork;
    this.calculationWork = this.runCalculation().finally(() => {
      this.calculationWork = undefined;
    });
    return this.calculationWork;
  }

  confirm(input: WorkbookTransaction): void {
    if (this.calculationWork) throw new Error("SPREADSHEET_CALCULATION_BUSY");
    const transaction = parseWorkbookTransaction(input);
    const receipt = this.state.receipts.get(transaction.id);
    const index = this.state.transactions.findIndex(
      (previous) => previous.id === transaction.id,
    );
    const previous = this.state.transactions[index];
    if (
      !receipt ||
      !previous ||
      JSON.stringify(previous.operations) !==
        JSON.stringify(transaction.operations)
    )
      throw new Error("SPREADSHEET_TRANSACTION_CONFLICT");
    this.state.transactions[index] = transaction;
    receipt.fingerprint = JSON.stringify(transaction);
    if (transaction.calculationContext) {
      this.state.calculationContext = transaction.calculationContext;
      this.state.calculationPending = true;
    }
  }

  private async runCalculation(): Promise<void> {
    const journal = new WorkbookJournal(this.state.workbook);
    const cellCount = this.state.cellCount;
    const ranges = structuredClone(this.state.pivotRanges);
    const reports = new Map(this.state.pivotReports);
    const caches = new Map(this.state.pivotCaches);
    const lengths = this.state.sheets.map((sheet) => ({
      sheet,
      rows: sheet.rows.length,
      columns: sheet.columns.length,
      nextRow: sheet.nextRow,
      nextColumn: sheet.nextColumn,
    }));
    try {
      if (this.state.formulaCount) {
        const { WorkbookFormulaRuntime } =
          await import("../formulas/runtime.js");
        this.calculation ??= new WorkbookFormulaRuntime(this.state);
      }
      const { refreshWorkbookPivots } = await import("../pivots/report.js");
      for (let pass = 0; pass < 8; pass++) {
        if (this.state.formulaCount) await this.calculation!.calculate(journal);
        if (!refreshWorkbookPivots(this.state, journal)) {
          this.state.cellCount += journal.cellDelta();
          if (this.state.cellCount > WORKBOOK_LIMITS.cells)
            throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
          if (!this.state.viewStructure)
            for (const location of journal.locations)
              this.state.viewChanges.add(
                `${location.sheetId}:${location.row}:${location.column}`,
              );
          this.state.calculationPending = false;
          return;
        }
        for (const location of journal.locations)
          this.state.dirtyCells.add(
            `${location.sheetId}:${location.row}:${location.column}`,
          );
      }
      throw new Error("SPREADSHEET_PIVOT_CALCULATION_CYCLE");
    } catch (error) {
      journal.rollback();
      this.state.cellCount = cellCount;
      this.state.pivotRanges = ranges;
      this.state.pivotReports = reports;
      this.state.pivotCaches = caches;
      for (const length of lengths) {
        length.sheet.rows.length = length.rows;
        length.sheet.columns.length = length.columns;
        length.sheet.nextRow = length.nextRow;
        length.sheet.nextColumn = length.nextColumn;
      }
      this.calculation?.destroy();
      this.calculation = undefined;
      this.state.calculationPending = true;
      throw error;
    }
  }

  async export(
    options: { calculate?: boolean } = {},
  ): Promise<Uint8Array<ArrayBuffer>> {
    if (options.calculate !== false) await this.calculate();
    return exportWorkbook(this.state);
  }

  snapshot(): Uint8Array<ArrayBuffer> {
    const bytes = new TextEncoder().encode(
      JSON.stringify({
        protocol: "arxatec-xlsx/1",
        source: encodeBytes(this.state.source),
        transactions: this.state.transactions,
        calculationContext: this.state.calculationContext,
        media: [...this.state.media.values()].map((media) => ({
          ...media,
          bytes: encodeBytes(media.bytes),
        })),
      }),
    );
    if (bytes.length > 64 * 1024 * 1024)
      throw new Error("SPREADSHEET_STATE_LIMIT");
    return bytes;
  }

  destroy(): void {
    this.calculation?.destroy();
  }
}
