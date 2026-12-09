import type { FileXlsxDocumentEditorProps } from "../../types/editing";
import type {
  SpreadsheetBatch,
  SpreadsheetSynchronization,
} from "../../types/collaboration";
import type {
  SpreadsheetEngineClient,
  SpreadsheetEngineCommand,
  SpreadsheetEngineResult,
} from "../../types/engine";
import { SpreadsheetWorkerClient } from "../../worker/client";
import { SpreadsheetEditorStore } from "./store";

export class SpreadsheetEditorBridge {
  private client?: SpreadsheetEngineClient;
  private closed = false;
  private opening = 0;
  private unsubscribe?: () => void;
  private outgoing = Promise.resolve();
  private blocked = false;
  private failure?: Error;
  private draftDirty = false;
  private readonly requests = new Set<Promise<unknown>>();
  private readonly callbacks: () => FileXlsxDocumentEditorProps;
  private readonly store: SpreadsheetEditorStore;

  constructor(
    callbacks: () => FileXlsxDocumentEditorProps,
    store: SpreadsheetEditorStore,
  ) {
    this.callbacks = callbacks;
    this.store = store;
  }
  canEdit(): boolean {
    return Boolean(
      this.client &&
      this.store.snapshot().ready &&
      !this.closed &&
      !this.blocked &&
      !this.callbacks().readOnly,
    );
  }
  async open(signal: AbortSignal): Promise<void> {
    const props = this.callbacks(),
      opening = ++this.opening;
    this.closed = false;
    this.blocked = false;
    this.failure = undefined;
    this.store.activate();
    try {
      if (
        !props.collaboration?.initial.snapshot &&
        (!props.file.size || props.file.size > 20 * 1024 * 1024)
      )
        throw new Error("SPREADSHEET_FILE_UNSUPPORTED");
      const client = await SpreadsheetWorkerClient.create();
      if (this.closed || signal.aborted || opening !== this.opening) {
        client.destroy();
        return;
      }
      this.client = client;
      const bytes = Uint8Array.from(
        new Uint8Array(await props.file.arrayBuffer()),
      );
      const result = await client.request({
        kind: "open",
        bytes,
        collaboration: props.collaboration?.initial,
      });
      if (this.closed || signal.aborted || opening !== this.opening) return;
      this.receive(result);
      this.unsubscribe = props.collaboration?.subscribe((state) => {
        void this.synchronize(state).catch((error: unknown) =>
          this.block(error),
        );
      });
      this.store.publish({ ready: true });
      this.store.notify(() => this.callbacks().onReady?.(true));
    } catch (error) {
      if (!this.closed && !signal.aborted && opening === this.opening)
        this.store.fail(error);
    }
  }
  private receive(result: SpreadsheetEngineResult): void {
    this.store.receive(result);
    if (
      result.kind === "view" &&
      result.batch &&
      this.callbacks().collaboration
    )
      this.submit(result.batch);
  }
  private submit(batch: SpreadsheetBatch): void {
    this.outgoing = this.outgoing.then(async () => {
      if (this.blocked || this.closed) return;
      try {
        await this.synchronize(
          await this.callbacks().collaboration!.submit(batch),
        );
      } catch (cause) {
        this.block(cause);
      }
    });
  }
  private async synchronize(state: SpreadsheetSynchronization): Promise<void> {
    if (!this.client || this.closed) return;
    this.receive(await this.client.request({ kind: "synchronize", state }));
  }
  private block(error: unknown): void {
    this.blocked = true;
    this.failure =
      error instanceof Error ? error : new Error("SPREADSHEET_SYNC_FAILED");
    this.store.reportError(error);
    this.store.notify(() => this.callbacks().collaboration?.onError?.(error));
  }
  setDraft(dirty: boolean): void {
    this.draftDirty = dirty;
    this.notifyBusy();
  }
  private notifyBusy(): void {
    this.store.notify(() =>
      this.callbacks().collaboration?.onBusyChange?.(
        this.draftDirty || this.requests.size > 0,
      ),
    );
  }
  execute(command: SpreadsheetEngineCommand): Promise<boolean> {
    if (!this.canEdit()) return Promise.resolve(false);
    const opening = this.opening;
    this.store.changed();
    let accepted = false;
    const request = this.client!.request(command)
      .then((result) => {
        if (this.closed || opening !== this.opening) return false;
        accepted = true;
        this.receive(result);
        return true;
      })
      .catch(async (cause: unknown) => {
        if (this.closed || opening !== this.opening) return false;
        this.store.reportError(cause);
        if (accepted) this.block(cause);
        if (this.client) {
          try {
            this.receive(await this.client.request({ kind: "capture" }));
          } catch (failure) {
            this.store.fail(failure);
          }
        }
        return accepted;
      });
    this.requests.add(request);
    this.notifyBusy();
    const finished = () => {
      this.requests.delete(request);
      this.notifyBusy();
    };
    void request.then(finished, finished);
    return request;
  }
  async save(recovery: boolean): Promise<Uint8Array<ArrayBuffer>> {
    await Promise.all(this.requests);
    if (!recovery && this.failure) throw this.failure;
    if (!this.client || !this.store.snapshot().ready)
      throw new Error("SPREADSHEET_NOT_READY");
    const result = await this.client.request({
      kind: recovery ? "exportRecovery" : "export",
    });
    if (result.kind !== "export") throw new Error("SPREADSHEET_EXPORT_FAILED");
    return result.bytes;
  }
  async flush(): Promise<void> {
    await Promise.all(this.requests);
    await this.outgoing;
    if (this.failure) throw this.failure;
    if (this.draftDirty || this.store.snapshot().pending.length)
      throw new Error("SPREADSHEET_CHANGES_PENDING");
  }
  destroy(): void {
    this.closed = true;
    this.opening++;
    this.unsubscribe?.();
    this.client?.destroy();
    this.store.close();
  }
}
