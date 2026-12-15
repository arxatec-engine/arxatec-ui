import type { FileXlsxDocumentEditorProps } from "../../types/editing";
import type { SpreadsheetEngineResult } from "../../types/engine";
import { spreadsheetFeatureFailure } from "../../engine/capabilities/types.js";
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
  draftDirty: boolean;
  error?: Error;
  editError: boolean;
  editFailure?: Error;
  calculationError?: string;
}

export class SpreadsheetEditorStore {
  private readonly listeners = new Set<() => void>();
  private state: SpreadsheetEditorSnapshot = {
    media: {},
    ready: false,
    revision: 0,
    pending: [],
    draftDirty: false,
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
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (error) {
        this.state = {
          ...this.state,
          editError: true,
          editFailure:
            error instanceof Error
              ? error
              : new Error("SPREADSHEET_OBSERVER_FAILED"),
        };
      }
    }
  }
  notify(observer: () => void): void {
    try {
      observer();
    } catch (error) {
      this.reportError(error);
    }
  }
  changed(): void {
    const revision = this.state.revision + 1;
    this.publish({ revision, editError: false, editFailure: undefined });
    this.notify(() => this.callbacks().onChange?.(revision));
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
    this.notify(() =>
      this.callbacks().collaboration?.onPendingChange?.(result.pending),
    );
  }
  reportError = (error: unknown): void => {
    const capabilities = spreadsheetFeatureFailure(error);
    if (capabilities) {
      this.notify(() => this.callbacks().onUnsupportedFeature?.(capabilities));
      return;
    }
    this.publish({
      editError: true,
      editFailure:
        error instanceof Error ? error : new Error("SPREADSHEET_EDIT_FAILED"),
    });
  };
  fail(cause: unknown): void {
    const error =
      cause instanceof Error ? cause : new Error("SPREADSHEET_ENGINE_FAILED");
    this.publish({ error, ready: false });
    this.notify(() => this.callbacks().onError?.(error));
  }
  close(): void {
    this.active = false;
    for (const url of Object.values(this.state.media)) URL.revokeObjectURL(url);
    this.listeners.clear();
  }
}
