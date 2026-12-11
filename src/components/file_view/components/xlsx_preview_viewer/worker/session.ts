import {
  openSpreadsheet,
  restoreSpreadsheet,
  type SpreadsheetEngine,
} from "../engine/index.js";
import type {
  SpreadsheetBatch,
  SpreadsheetSynchronization,
} from "../types/collaboration";
import type {
  SpreadsheetEngineCommand,
  SpreadsheetEngineResult,
} from "../types/engine";
import { legacySpreadsheetOperation } from "./legacy";

export class SpreadsheetWorkerSession {
  private engine?: SpreadsheetEngine;
  private base?: Uint8Array<ArrayBuffer>;
  private generation?: string;
  private sequence = 0;
  private confirmed: SpreadsheetSynchronization["updates"] = [];
  private pending: SpreadsheetBatch[] = [];
  private calculationError?: string;
  private sentMedia = new Set<string>();

  private apply(engine: SpreadsheetEngine, batch: SpreadsheetBatch): void {
    engine.applyWithMedia(batch.transaction, batch.media);
  }

  private async rebuild(
    base = this.base,
    confirmed = this.confirmed,
    pending = this.pending,
  ): Promise<{ engine: SpreadsheetEngine; calculationError?: string }> {
    if (!base) throw new Error("SPREADSHEET_NOT_READY");
    const engine = await restoreSpreadsheet(base);
    try {
      for (const entry of confirmed) this.apply(engine, entry.batch);
      for (const batch of pending) this.apply(engine, batch);
      return { engine, calculationError: await this.calculateEngine(engine) };
    } catch (error) {
      engine.destroy();
      throw error;
    }
  }

  private async synchronize(state: SpreadsheetSynchronization): Promise<void> {
    if (state.generation !== this.generation)
      throw new Error("SPREADSHEET_GENERATION_CONFLICT");
    if (state.sequence < this.sequence) return;
    const acknowledged = new Set(state.confirmed ?? []);
    const base = state.snapshot ?? this.base;
    let sequence = state.snapshot ? state.snapshotSequence : this.sequence;
    const confirmed = state.snapshot ? [] : [...this.confirmed];
    const incoming: SpreadsheetSynchronization["updates"] = [];
    for (const entry of state.updates) {
      if (entry.sequence <= sequence) continue;
      if (entry.sequence !== sequence + 1)
        throw new Error("SPREADSHEET_SEQUENCE_GAP");
      confirmed.push(entry);
      incoming.push(entry);
      sequence = entry.sequence;
      acknowledged.add(entry.batch.transaction.id);
    }
    if (sequence !== state.sequence)
      throw new Error("SPREADSHEET_SEQUENCE_GAP");
    const pending = this.pending.filter(
      (batch) => !acknowledged.has(batch.transaction.id),
    );
    if (
      !state.snapshot &&
      this.pending.some(
        (batch) =>
          acknowledged.has(batch.transaction.id) &&
          !confirmed.some(
            (entry) => entry.batch.transaction.id === batch.transaction.id,
          ),
      )
    )
      throw new Error("SPREADSHEET_SEQUENCE_GAP");
    const entry = incoming[0];
    const single = !state.snapshot && incoming.length === 1;
    const own =
      single && this.pending[0]?.transaction.id === entry.batch.transaction.id;
    if (own || (single && !this.pending.length)) {
      if (own) this.engine!.confirm(entry.batch.transaction);
      else this.apply(this.engine!, entry.batch);
      this.calculationError = await this.calculateEngine(this.engine!);
    } else if (
      state.snapshot ||
      incoming.length ||
      pending.length !== this.pending.length
    ) {
      const next = await this.rebuild(base, confirmed, pending);
      this.engine?.destroy();
      this.engine = next.engine;
      this.calculationError = next.calculationError;
      this.sentMedia.clear();
    } else if (this.calculationError) await this.calculate();
    this.base = base;
    this.sequence = sequence;
    this.confirmed = confirmed;
    this.pending = pending;
  }

  async execute(
    command: SpreadsheetEngineCommand,
  ): Promise<SpreadsheetEngineResult> {
    if (command.kind === "open") {
      this.engine?.destroy();
      this.sentMedia.clear();
      this.pending = [];
      this.confirmed = [];
      const initial = command.collaboration;
      this.generation = initial?.generation;
      this.sequence = initial?.snapshotSequence ?? 0;
      if (initial) {
        const source = initial.snapshot
          ? undefined
          : await openSpreadsheet(command.bytes);
        this.base = initial.snapshot ?? source!.snapshot();
        source?.destroy();
        this.confirmed = initial.updates;
        for (const entry of initial.updates) {
          if (entry.sequence !== this.sequence + 1)
            throw new Error("SPREADSHEET_SEQUENCE_GAP");
          this.sequence = entry.sequence;
        }
        if (this.sequence !== initial.sequence)
          throw new Error("SPREADSHEET_SEQUENCE_GAP");
        const next = await this.rebuild();
        this.engine = next.engine;
        this.calculationError = next.calculationError;
      } else {
        this.engine = await openSpreadsheet(command.bytes);
        this.base = this.engine.snapshot();
        await this.calculate();
      }
    } else {
      if (!this.engine) throw new Error("SPREADSHEET_NOT_READY");
      if (command.kind === "capture") return this.view(undefined, true);
      if (command.kind === "exportRecovery")
        return {
          kind: "export",
          bytes: await this.engine.export({ calculate: false }),
        };
      if (command.kind === "export")
        return { kind: "export", bytes: await this.engine.export() };
      if (command.kind === "synchronize") await this.synchronize(command.state);
      else if (command.kind === "discard") {
        const next = await this.rebuild(this.base, this.confirmed, []);
        this.engine.destroy();
        this.engine = next.engine;
        this.calculationError = next.calculationError;
        this.pending = [];
        this.sentMedia.clear();
      } else {
        const batch: SpreadsheetBatch =
          command.kind === "edit"
            ? {
                transaction: {
                  id: command.id,
                  operations: [
                    legacySpreadsheetOperation(this.engine, command.edit),
                  ],
                },
                media: [],
              }
            : command.batch;
        this.apply(this.engine, batch);
        if (command.shared) {
          batch.after = this.sequence;
          this.pending.push(batch);
        }
        await this.calculate();
        return this.view(batch);
      }
    }
    return this.view();
  }

  private async calculate(): Promise<void> {
    this.calculationError = await this.calculateEngine(this.engine!);
  }

  private async calculateEngine(
    engine: SpreadsheetEngine,
  ): Promise<string | undefined> {
    try {
      await engine.calculate();
      return undefined;
    } catch (cause) {
      return cause instanceof Error
        ? cause.message
        : "SPREADSHEET_CALCULATION_FAILED";
    }
  }

  private view(
    batch?: SpreadsheetBatch,
    full = false,
  ): SpreadsheetEngineResult {
    const view = this.engine!.captureView(full);
    const media = [];
    for (const image of view.objects.images)
      if (!this.sentMedia.has(image.mediaId)) {
        const descriptor = this.engine!.getMedia(image.mediaId);
        if (descriptor) {
          media.push(descriptor);
          this.sentMedia.add(image.mediaId);
        }
      }
    return {
      kind: "view",
      view,
      media,
      pending: this.pending.map((entry) => entry.transaction.id),
      calculationError: this.calculationError,
      ...(batch ? { batch } : {}),
    };
  }
}
