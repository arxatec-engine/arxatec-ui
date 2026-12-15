import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { SPREADSHEET_EDITOR_LABELS } from "../../constants/editor";
import { SPREADSHEET_ADVANCED_LABELS } from "../../constants/advanced";
import type {
  FileXlsxDocumentEditorProps,
  SpreadsheetEditorHandle,
} from "../../types/editing";
import type { SpreadsheetEditorController } from "../../types/interaction";
import type { SpreadsheetAdvancedController } from "../../contexts/advanced";
import { SpreadsheetEditorSession } from "../../utilities/editor/session";
import { spreadsheetAddress } from "../../utilities/editor/address";
import { downloadSpreadsheetCopy } from "../../utilities/editor/download";

export const useSpreadsheetEditor = (props: FileXlsxDocumentEditorProps) => {
  const callbacks = useRef(props);
  useLayoutEffect(() => {
    callbacks.current = props;
  }, [props]);
  const [attempt, setAttempt] = useState(0);
  const session = useMemo(
    () => new SpreadsheetEditorSession(props),
    [props.file, attempt],
  );
  useLayoutEffect(() => {
    session.update(props);
  }, [props, session]);
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const draft = useRef<{
    commit: (() => boolean | void | Promise<boolean | void>) | null;
    dirty: boolean;
    owner?: object;
  }>({
    commit: null,
    dirty: false,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const labels = { ...SPREADSHEET_EDITOR_LABELS, ...props.labels };

  useEffect(() => {
    const abort = new AbortController();
    draft.current = { commit: null, dirty: false };
    session.notify(() => callbacks.current.onReady?.(false));
    session.notify(() => callbacks.current.onChange?.(0));
    void session.open(abort.signal);
    return () => {
      abort.abort();
      session.destroy();
    };
  }, [session]);

  const controller: SpreadsheetEditorController = {
    beginCell: (sheet, row, column) => {
      if (draft.current.dirty) {
        void draft.current.commit?.();
        return null;
      }
      return session.beginCell(sheet, row, column);
    },
    currencyFormat: props.currencyFormat,
    labels,
    canRegisterDraft: (owner) =>
      !draft.current.dirty || draft.current.owner === owner,
    registerDraft: (commit, dirty, owner) => {
      if (draft.current.dirty && draft.current.owner !== owner) return false;
      draft.current = { commit, dirty, owner };
      session.setDraft(dirty);
      session.notify(() =>
        callbacks.current.onChange?.(
          session.getSnapshot().revision + Number(dirty),
        ),
      );
      return true;
    },
    apply: (edit) => session.applyLegacy(edit),
    applyAsync: (edit) => session.applyLegacyAsync(edit),
    retainDraft: true,
  };
  const advanced: SpreadsheetAdvancedController | null = state.projection
    ? {
        ...state.projection,
        readOnly: Boolean(props.readOnly),
        media: state.media,
        peers: props.peers ?? [],
        labels: { ...SPREADSHEET_ADVANCED_LABELS, ...props.advancedLabels },
        reportError: session.reportError,
        address: spreadsheetAddress,
        apply: (request) => session.apply(request),
        onSelectionChange: props.collaboration?.onSelectionChange,
      }
    : null;
  const save = async (recovery = false) => {
    if (!recovery) {
      await draft.current.commit?.();
      if (draft.current.dirty) throw new Error("SPREADSHEET_NOT_READY");
    }
    return session.save(recovery);
  };
  const handle: SpreadsheetEditorHandle = {
    getRevision: () => {
      draft.current.commit?.();
      return state.ready ? session.getSnapshot().revision : null;
    },
    focus: () =>
      containerRef.current
        ?.querySelector<HTMLElement>('[role="grid"]')
        ?.focus(),
    save: () => save(),
    saveRecovery: () => save(true),
    flush: async () => {
      await draft.current.commit?.();
      if (draft.current.dirty) throw new Error("SPREADSHEET_CHANGES_PENDING");
      await session.flush();
    },
  };
  return {
    containerRef,
    controller: props.readOnly ? null : controller,
    advanced,
    handle,
    labels,
    workbook: state.projection?.workbook,
    error: state.error,
    editError: state.editError,
    calculationError: state.calculationError,
    download: async (recovery = false) => {
      try {
        if (!recovery && props.onDownload) await props.onDownload();
        else await downloadSpreadsheetCopy(handle, props.file.name, recovery);
      } catch (error) {
        session.reportError(error);
      }
    },
    retry: () => setAttempt((value) => value + 1),
  };
};
