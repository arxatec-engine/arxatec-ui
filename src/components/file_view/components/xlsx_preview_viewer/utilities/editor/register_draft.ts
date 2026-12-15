import type { SpreadsheetEditorController } from "../../types/interaction";

export function registerSpreadsheetDraft(
  controller: SpreadsheetEditorController,
  owner: object,
  commit: (() => boolean | void | Promise<boolean | void>) | null,
  dirty: boolean,
): boolean {
  return (
    (controller.retainDraft
      ? controller.registerDraft(commit, dirty, owner)
      : controller.registerDraft(commit, dirty)) !== false
  );
}
