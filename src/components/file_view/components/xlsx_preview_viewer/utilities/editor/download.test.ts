import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadSpreadsheetCopy } from "./download";

afterEach(() => vi.restoreAllMocks());

describe("spreadsheet recovery downloads", () => {
  it("does not substitute a recovery file when normal export fails", async () => {
    const failure = new Error("CALCULATION_FAILED");
    const editor = {
      save: vi.fn().mockRejectedValue(failure),
      saveRecovery: vi.fn(),
      getRevision: () => 0,
      focus: () => {},
    };
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    await expect(downloadSpreadsheetCopy(editor, "Report.xlsx")).rejects.toBe(
      failure,
    );
    expect(editor.saveRecovery).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it("identifies an explicitly requested recovery in the filename", async () => {
    const editor = {
      save: vi.fn(),
      saveRecovery: vi.fn().mockResolvedValue(new Uint8Array([1])),
      getRevision: () => 0,
      focus: () => {},
    };
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:recovery");
    let filename = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      function () {
        filename = this.download;
      },
    );
    await downloadSpreadsheetCopy(editor, "Report.XLSX", true);
    expect(filename).toBe("Report.recovery.xlsx");
    expect(editor.save).not.toHaveBeenCalled();
    expect(editor.saveRecovery).toHaveBeenCalledOnce();
  });
});
