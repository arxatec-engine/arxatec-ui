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
  const draft = useRef<{ commit: (() => void) | null; dirty: boolean }>({
    commit: null,
    dirty: false,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const labels = { ...SPREADSHEET_EDITOR_LABELS, ...props.labels };

  useEffect(() => {
    const abort = new AbortController();
    draft.current = { commit: null, dirty: false };
    callbacks.current.onReady?.(false);
    callbacks.current.onChange?.(0);
    void session.open(abort.signal);
    return () => {
      abort.abort();
      session.destroy();
    };
  }, [session]);

  const controller: SpreadsheetEditorController = {
    beginCell: session.beginCell,
    currencyFormat: props.currencyFormat,
    labels,
    registerDraft: (commit, dirty) => {
      draft.current = { commit, dirty };
      session.setDraft(dirty);
      callbacks.current.onChange?.(
        session.getSnapshot().revision + Number(dirty),
      );
    },
    apply: (edit) => session.applyLegacy(edit),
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
    draft.current.commit?.();
    if (draft.current.dirty) throw new Error("SPREADSHEET_NOT_READY");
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
      draft.current.commit?.();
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
    retry: () => setAttempt((value) => value + 1),
  };
};
