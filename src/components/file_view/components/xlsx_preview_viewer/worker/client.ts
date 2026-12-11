import type {
  SpreadsheetEngineClient,
  SpreadsheetEngineCommand,
  SpreadsheetEngineReply,
  SpreadsheetEngineResult,
} from "../types/engine";
import {
  SpreadsheetFeatureError,
  workbookCapabilitiesSchema,
} from "../engine/capabilities/types.js";

export class SpreadsheetWorkerClient {
  private id = 0;
  private closed = false;
  private readonly requests = new Map<
    number,
    {
      resolve: (result: SpreadsheetEngineResult) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();

  private readonly worker: Worker;

  private constructor(worker: Worker) {
    this.worker = worker;
    worker.onmessage = (event: MessageEvent<SpreadsheetEngineReply>) => {
      const request = this.requests.get(event.data.id);
      if (!request) return;
      clearTimeout(request.timer);
      this.requests.delete(event.data.id);
      if (event.data.result) request.resolve(event.data.result);
      else {
        const capabilities = workbookCapabilitiesSchema.safeParse(
          event.data.capabilities,
        );
        request.reject(
          capabilities.success
            ? new SpreadsheetFeatureError(capabilities.data)
            : new Error(event.data.error),
        );
      }
    };
    worker.onerror = () => this.destroy(new Error("SPREADSHEET_ENGINE_FAILED"));
    worker.onmessageerror = () =>
      this.destroy(new Error("SPREADSHEET_ENGINE_FAILED"));
  }

  static async create(): Promise<SpreadsheetEngineClient> {
    const { default: SpreadsheetWorker } =
      await import("../utilities/engine.worker?worker&inline");
    return new SpreadsheetWorkerClient(new SpreadsheetWorker());
  }

  request(command: SpreadsheetEngineCommand): Promise<SpreadsheetEngineResult> {
    if (this.closed)
      return Promise.reject(new Error("SPREADSHEET_ENGINE_CLOSED"));
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => this.destroy(new Error("SPREADSHEET_ENGINE_TIMEOUT")),
        30000,
      );
      this.requests.set(id, { resolve, reject, timer });
      try {
        this.worker.postMessage({ id, command });
      } catch (cause) {
        clearTimeout(timer);
        this.requests.delete(id);
        reject(
          cause instanceof Error
            ? cause
            : new Error("SPREADSHEET_ENGINE_FAILED"),
        );
      }
    });
  }

  destroy(error = new Error("SPREADSHEET_ENGINE_CLOSED")): void {
    this.closed = true;
    this.worker.terminate();
    for (const request of this.requests.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    this.requests.clear();
  }
}
