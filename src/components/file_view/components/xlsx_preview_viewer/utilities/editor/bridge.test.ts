import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  SpreadsheetBatch,
  SpreadsheetCollaboration,
  SpreadsheetSynchronization,
} from "../../types/collaboration";
import type { FileXlsxDocumentEditorProps } from "../../types/editing";
import type {
  SpreadsheetEngineCommand,
  SpreadsheetEngineResult,
} from "../../types/engine";
import { SpreadsheetWorkerClient } from "../../worker/client";
import { SpreadsheetEditorBridge } from "./bridge";
import { SpreadsheetEditorStore } from "./store";

const initial: SpreadsheetSynchronization = {
  generation: "generation-one",
  sequence: 0,
  snapshotSequence: 0,
  updates: [],
};

const batch: SpreadsheetBatch = {
  transaction: { id: "local-edit", operations: [] },
  media: [],
};

const workbookView = (
  pending: string[],
  outgoing?: SpreadsheetBatch,
): SpreadsheetEngineResult => {
  const objects = { charts: [], images: [], pivots: [] };
  return {
    kind: "view",
    media: [],
    pending,
    ...(outgoing ? { batch: outgoing } : {}),
    view: {
      revision: 0,
      cells: [],
      objects,
      calculationPending: false,
      protectedRanges: [],
      full: {
        sheets: [],
        objects,
        calculationPending: false,
        protectedRanges: [],
      },
    },
  };
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
};

function setup(
  submit: SpreadsheetCollaboration["submit"],
  synchronize?: Promise<void>,
) {
  let accepted = false;
  const request = vi.fn(async (command: SpreadsheetEngineCommand) => {
    if (command.kind === "apply") {
      accepted = true;
      return workbookView([batch.transaction.id], batch);
    }
    if (command.kind === "export")
      return { kind: "export", bytes: Uint8Array.from([21]) } as const;
    if (command.kind === "exportRecovery")
      return { kind: "export", bytes: Uint8Array.from([42]) } as const;
    if (command.kind === "capture")
      return workbookView(accepted ? [batch.transaction.id] : []);
    if (command.kind === "synchronize") {
      await synchronize;
      if (command.state.sequence === 0)
        return workbookView([batch.transaction.id]);
    }
    return workbookView([]);
  });
  const destroy = vi.fn();
  vi.spyOn(SpreadsheetWorkerClient, "create").mockResolvedValue({
    request,
    destroy,
  });
  const onError = vi.fn();
  const onPendingChange = vi.fn();
  const onBusyChange = vi.fn();
  const file = new File(["xlsx"], "test.xlsx");
  Object.defineProperty(file, "arrayBuffer", {
    value: async () => new Uint8Array([1]).buffer,
  });
  const props: FileXlsxDocumentEditorProps = {
    file,
    collaboration: {
      initial,
      submit,
      subscribe: () => () => {},
      onError,
      onPendingChange,
      onBusyChange,
    },
  };
  const store = new SpreadsheetEditorStore(() => props);
  const bridge = new SpreadsheetEditorBridge(() => props, store);
  return {
    bridge,
    store,
    request,
    destroy,
    onError,
    onPendingChange,
    onBusyChange,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("spreadsheet collaboration flush", () => {
  it("waits for the submission and its local synchronization", async () => {
    const submitted = deferred<SpreadsheetSynchronization>();
    const synchronized = deferred<void>();
    const submit = vi.fn(() => submitted.promise);
    const { bridge, request } = setup(submit, synchronized.promise);
    try {
      await bridge.open(new AbortController().signal);
      expect(await bridge.execute({ kind: "apply", batch, shared: true })).toBe(
        true,
      );
      const flushed = vi.fn();
      const flushing = bridge.flush().then(flushed);
      await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
      expect(flushed).not.toHaveBeenCalled();
      submitted.resolve({
        ...initial,
        sequence: 1,
        updates: [{ sequence: 1, batch }],
      });
      await vi.waitFor(() =>
        expect(request).toHaveBeenCalledWith(
          expect.objectContaining({ kind: "synchronize" }),
        ),
      );
      expect(flushed).not.toHaveBeenCalled();
      synchronized.resolve();
      await flushing;
      expect(flushed).toHaveBeenCalledOnce();
    } finally {
      synchronized.resolve();
      bridge.destroy();
    }
  });

  it("rejects flush when submission fails and retains the pending edit", async () => {
    const submitted = deferred<SpreadsheetSynchronization>();
    const submit = vi.fn(() => submitted.promise);
    const { bridge, store, onError } = setup(submit);
    try {
      await bridge.open(new AbortController().signal);
      expect(await bridge.execute({ kind: "apply", batch, shared: true })).toBe(
        true,
      );
      const flushing = bridge.flush();
      const outcome = flushing.then(
        () => null,
        (error: unknown) => error,
      );
      await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce());
      const failure = new Error("SUBMIT_REJECTED");
      submitted.reject(failure);

      expect(await outcome).toBe(failure);
      expect(
        await bridge.flush().then(
          () => null,
          (error: unknown) => error,
        ),
      ).toBe(failure);
      expect(onError).toHaveBeenCalledWith(failure);
      expect(store.snapshot().pending).toEqual(["local-edit"]);
      expect(store.snapshot().editError).toBe(true);
      expect(bridge.canEdit()).toBe(false);
    } finally {
      bridge.destroy();
    }
  });

  it("rejects flush when the submission response leaves the edit pending", async () => {
    const submit = vi.fn(async () => initial);
    const { bridge, store } = setup(submit);
    try {
      await bridge.open(new AbortController().signal);
      expect(await bridge.execute({ kind: "apply", batch, shared: true })).toBe(
        true,
      );
      const outcome = await bridge.flush().then(
        () => null,
        (error: unknown) => error,
      );
      expect(outcome).toBeInstanceOf(Error);
      expect(store.snapshot().pending).toEqual(["local-edit"]);
    } finally {
      bridge.destroy();
    }
  });

  it("rejects normal export after submission fails while retaining local recovery", async () => {
    const failure = new Error("SUBMIT_REJECTED");
    const submit = vi.fn(async () => {
      throw failure;
    });
    const { bridge, store, request, destroy, onError } = setup(submit);
    try {
      await bridge.open(new AbortController().signal);
      expect(await bridge.execute({ kind: "apply", batch, shared: true })).toBe(
        true,
      );
      await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(failure));
      expect(store.snapshot().pending).toEqual(["local-edit"]);
      expect(destroy).not.toHaveBeenCalled();

      await expect(bridge.save(false)).rejects.toBe(failure);
      expect(request).not.toHaveBeenCalledWith({ kind: "export" });
      await expect(bridge.save(true)).resolves.toEqual(Uint8Array.from([42]));
      expect(request).toHaveBeenCalledWith({ kind: "exportRecovery" });
      expect(destroy).not.toHaveBeenCalled();
    } finally {
      bridge.destroy();
    }
  });

  it("preserves local acceptance and blocks when projection fails after the worker reply", async () => {
    const submit = vi.fn(async () => initial);
    const { bridge, store, request, onError } = setup(submit);
    try {
      await bridge.open(new AbortController().signal);
      const failure = new Error("FAILED_PROJECTION");
      vi.spyOn(store, "receive").mockImplementationOnce(() => {
        throw failure;
      });

      expect(await bridge.execute({ kind: "apply", batch, shared: true })).toBe(
        true,
      );
      expect(request).toHaveBeenCalledWith({ kind: "capture" });
      expect(store.snapshot().pending).toEqual(["local-edit"]);
      expect(store.snapshot().editError).toBe(true);
      expect(bridge.canEdit()).toBe(false);
      expect(onError).toHaveBeenCalledWith(failure);
      expect(
        await bridge.flush().then(
          () => null,
          (error: unknown) => error,
        ),
      ).toBe(failure);
      expect(submit).not.toHaveBeenCalled();
    } finally {
      bridge.destroy();
    }
  });

  it("submits, acknowledges and exports recovery when the pending observer keeps throwing", async () => {
    const submit = vi.fn(async () => ({
      ...initial,
      sequence: 1,
      updates: [{ sequence: 1, batch }],
    }));
    const { bridge, store, request, destroy, onPendingChange } = setup(submit);
    try {
      await bridge.open(new AbortController().signal);
      const failure = new Error("PENDING_OBSERVER_FAILED");
      onPendingChange.mockImplementation(() => {
        throw failure;
      });

      expect(await bridge.execute({ kind: "apply", batch, shared: true })).toBe(
        true,
      );
      await expect(bridge.flush()).resolves.toBeUndefined();
      expect(submit).toHaveBeenCalledOnce();
      expect(submit).toHaveBeenCalledWith(batch);
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "synchronize" }),
      );
      expect(onPendingChange).toHaveBeenCalledWith(["local-edit"]);
      expect(onPendingChange).toHaveBeenCalledWith([]);
      expect(store.snapshot().pending).toEqual([]);
      expect(store.snapshot().editFailure).toBe(failure);
      expect(bridge.canEdit()).toBe(true);
      expect(await bridge.save(true)).toEqual(Uint8Array.from([42]));
      expect(destroy).not.toHaveBeenCalled();
    } finally {
      bridge.destroy();
    }
  });

  it("retains worker acceptance when the busy observer throws after the request is sent", async () => {
    const submit = vi.fn(async () => ({
      ...initial,
      sequence: 1,
      updates: [{ sequence: 1, batch }],
    }));
    const { bridge, store, request, destroy, onBusyChange } = setup(submit);
    try {
      await bridge.open(new AbortController().signal);
      const failure = new Error("BUSY_OBSERVER_FAILED");
      let applyWasSent = false;
      onBusyChange.mockImplementation(() => {
        applyWasSent = request.mock.calls.some(
          ([command]) => command.kind === "apply",
        );
        throw failure;
      });

      expect(await bridge.execute({ kind: "apply", batch, shared: true })).toBe(
        true,
      );
      await expect(bridge.flush()).resolves.toBeUndefined();
      expect(applyWasSent).toBe(true);
      expect(onBusyChange).toHaveBeenCalledWith(true);
      expect(submit).toHaveBeenCalledOnce();
      expect(store.snapshot().editFailure).toBe(failure);
      expect(bridge.canEdit()).toBe(true);
      expect(await bridge.save(true)).toEqual(Uint8Array.from([42]));
      expect(destroy).not.toHaveBeenCalled();
    } finally {
      bridge.destroy();
    }
  });
});
