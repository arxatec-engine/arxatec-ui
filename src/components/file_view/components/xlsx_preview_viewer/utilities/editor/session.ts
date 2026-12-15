import type {
  FileXlsxDocumentEditorProps,
  SpreadsheetEdit,
} from "../../types/editing";
import type { SpreadsheetCellDraft } from "../../types/interaction";
import type {
  SpreadsheetEngineCommand,
  SpreadsheetOperationRequest,
} from "../../types/engine";
import type { WorkbookOperation } from "../../engine/domain/operations.js";
import { anchorEditorOperation, legacyEditorOperation } from "./operation";
import { spreadsheetRangesOverlap } from "./address";
import { createSpreadsheetCellDraft } from "./draft";
import { SpreadsheetEditorStore } from "./store";
import { SpreadsheetEditorBridge } from "./bridge";

export type { SpreadsheetEditorSnapshot } from "./store";

export class SpreadsheetEditorSession {
  private readonly store: SpreadsheetEditorStore;
  private readonly bridge: SpreadsheetEditorBridge;
  private props: FileXlsxDocumentEditorProps;
  private readonly callbacks = () => this.props;

  constructor(props: FileXlsxDocumentEditorProps) {
    this.props = props;
    this.store = new SpreadsheetEditorStore(this.callbacks);
    this.bridge = new SpreadsheetEditorBridge(this.callbacks, this.store);
  }
  update(props: FileXlsxDocumentEditorProps): void {
    this.props = props;
  }
  getSnapshot = () => this.store.snapshot();
  subscribe = (listener: () => void) => this.store.subscribe(listener);
  open(signal: AbortSignal): Promise<void> {
    return this.bridge.open(signal);
  }
  reportError = (error: unknown): void => this.store.reportError(error);
  notify(observer: () => void): void {
    this.store.notify(observer);
  }
  setDraft(dirty: boolean): void {
    if (this.store.snapshot().draftDirty !== dirty)
      this.store.publish({ draftDirty: dirty });
    this.bridge.setDraft(dirty);
  }
  beginCell = (
    sheet: string,
    row: number,
    column: number,
  ): SpreadsheetCellDraft | null =>
    createSpreadsheetCellDraft({
      projection: () => this.store.snapshot().projection,
      sheet,
      row,
      column,
      apply: (edit, intent) => this.applyLegacy(edit, intent),
      applyAsync: (edit, intent) => this.applyLegacyAsync(edit, intent),
      reportError: this.reportError,
      canEdit: () => this.bridge.canEdit(),
    });
  applyLegacy(edit: SpreadsheetEdit, intent?: WorkbookOperation): boolean {
    try {
      const command = this.legacyCommand(edit, intent);
      if (!command) return false;
      void this.bridge.execute(command);
      return true;
    } catch (cause) {
      this.reportError(cause);
      return false;
    }
  }
  applyLegacyAsync(
    edit: SpreadsheetEdit,
    intent?: WorkbookOperation,
  ): Promise<boolean> {
    try {
      const command = this.legacyCommand(edit, intent);
      return command ? this.bridge.execute(command) : Promise.resolve(false);
    } catch (cause) {
      this.reportError(cause);
      return Promise.resolve(false);
    }
  }
  private legacyCommand(
    edit: SpreadsheetEdit,
    intent?: WorkbookOperation,
  ): SpreadsheetEngineCommand | null {
    const projection = this.store.snapshot().projection;
    if (!projection || !this.bridge.canEdit()) return null;
    const identity = projection.identities.find(
      (sheet) => sheet.name === edit.sheet,
    );
    if (!identity) throw new Error("SPREADSHEET_SHEET_MISSING");
    const range =
      "range" in edit
        ? { ...edit.range, sheetId: identity.id }
        : "row" in edit
          ? {
              sheetId: identity.id,
              startRow: edit.row,
              endRow:
                edit.row + (edit.kind === "paste" ? edit.values.length - 1 : 0),
              startColumn: edit.column,
              endColumn:
                edit.column +
                (edit.kind === "paste"
                  ? Math.max(...edit.values.map((row) => row.length)) - 1
                  : 0),
            }
          : undefined;
    if (
      range &&
      projection.protectedRanges.some((output) =>
        spreadsheetRangesOverlap(range, output),
      )
    )
      throw new Error("SPREADSHEET_PIVOT_OUTPUT_READONLY");
    return {
      kind: "apply",
      batch: {
        transaction: {
          id: crypto.randomUUID(),
          operations: [
            intent ?? legacyEditorOperation(edit, projection.identities),
          ],
        },
        media: [],
      },
      shared: Boolean(this.callbacks().collaboration),
    };
  }
  apply(request: SpreadsheetOperationRequest): Promise<boolean> {
    try {
      return this.bridge.execute({
        kind: "apply",
        shared: Boolean(this.callbacks().collaboration),
        batch: {
          transaction: {
            id: crypto.randomUUID(),
            operations: request.operations.map((operation) =>
              anchorEditorOperation(
                operation,
                this.store.snapshot().projection?.identities ?? [],
              ),
            ),
          },
          media: request.media ?? [],
        },
      });
    } catch (cause) {
      this.reportError(cause);
      return Promise.resolve(false);
    }
  }
  save(recovery = false): Promise<Uint8Array<ArrayBuffer>> {
    return this.bridge.save(recovery);
  }
  flush(): Promise<void> {
    return this.bridge.flush();
  }
  destroy(): void {
    this.bridge.destroy();
  }
}
