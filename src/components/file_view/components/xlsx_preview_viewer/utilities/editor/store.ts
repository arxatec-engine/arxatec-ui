import type { FileXlsxDocumentEditorProps } from "../../types/editing";
import type { SpreadsheetEngineResult } from "../../types/engine";
import {
  projectSpreadsheetView,
  type SpreadsheetProjection,
} from "./projection";

export interface SpreadsheetEditorSnapshot {
  projection?: SpreadsheetProjection;
  media: Record<string, string>;
  ready: boolean;
  revision: number;
  pending: string[];
  error?: Error;
  editError: boolean;
  calculationError?: string;
}

export class SpreadsheetEditorStore {
  private readonly listeners = new Set<() => void>();
  private state: SpreadsheetEditorSnapshot = {
    media: {},
    ready: false,
    revision: 0,
    pending: [],
    editError: false,
  };
  private active = true;
  private readonly callbacks: () => FileXlsxDocumentEditorProps;

  constructor(callbacks: () => FileXlsxDocumentEditorProps) {
    this.callbacks = callbacks;
  }
  snapshot = (): SpreadsheetEditorSnapshot => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  activate(): void {
    this.active = true;
  }
  publish(patch: Partial<SpreadsheetEditorSnapshot>): void {
    if (!this.active) return;
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
  changed(): void {
    const revision = this.state.revision + 1;
    this.publish({ revision, editError: false });
    this.callbacks().onChange?.(revision);
  }
  receive(result: SpreadsheetEngineResult): void {
    if (result.kind !== "view" || !this.active) return;
    const media = { ...this.state.media };
    for (const descriptor of result.media) {
      if (media[descriptor.id]) URL.revokeObjectURL(media[descriptor.id]);
      media[descriptor.id] = URL.createObjectURL(
        new Blob([descriptor.bytes], { type: `image/${descriptor.extension}` }),
      );
    }
    this.publish({
      projection: projectSpreadsheetView(this.state.projection, result.view),
      media,
      pending: result.pending,
      calculationError: result.calculationError,
    });
    this.callbacks().collaboration?.onPendingChange?.(result.pending);
  }
  reportError: (error: unknown) => void = (): void =>
    this.publish({ editError: true });
  fail(cause: unknown): void {
    const error =
      cause instanceof Error ? cause : new Error("SPREADSHEET_ENGINE_FAILED");
    this.publish({ error, ready: false });
    this.callbacks().onError?.(error);
  }
  close(): void {
    this.active = false;
    for (const url of Object.values(this.state.media)) URL.revokeObjectURL(url);
    this.listeners.clear();
  }
}
