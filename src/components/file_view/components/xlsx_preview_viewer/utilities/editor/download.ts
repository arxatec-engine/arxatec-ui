import type { SpreadsheetEditorHandle } from "../../types/editing";

export async function downloadSpreadsheetCopy(
  editor: SpreadsheetEditorHandle,
  name: string,
  recovery = false,
): Promise<void> {
  if (recovery && !editor.saveRecovery)
    throw new Error("SPREADSHEET_RECOVERY_UNAVAILABLE");
  const bytes = recovery ? await editor.saveRecovery!() : await editor.save();
  const url = URL.createObjectURL(
    new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = recovery
    ? name.replace(/(?:\.xlsx)?$/i, ".recovery.xlsx")
    : name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
