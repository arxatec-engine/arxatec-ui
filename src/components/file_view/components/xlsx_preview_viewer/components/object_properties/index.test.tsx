import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SPREADSHEET_ADVANCED_LABELS } from "../../constants/advanced";
import {
  SpreadsheetAdvancedContext,
  type SpreadsheetAdvancedController,
} from "../../contexts/advanced";
import type { WorkbookImage } from "../../engine/domain/types.js";
import { spreadsheetAddress } from "../../utilities/editor/address";
import { SpreadsheetObjectProperties } from ".";

const image: WorkbookImage = {
  id: "image-1",
  sheetId: "data",
  mediaId: "media-1",
  rowId: "r2",
  columnId: "b",
  offsetX: 12,
  offsetY: 3,
  width: 120,
  height: 60,
  description: "Original picture",
  crop: { left: 0.1, top: 0, right: 0, bottom: 0.1 },
};

function deferred() {
  let settle: (value: boolean) => void = () => {
    throw new Error("The deferred apply was not initialized");
  };
  const pending = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  return { pending, settle };
}

describe("picture properties after resizing", () => {
  it("refreshes fractional dimensions on opening and closes only after an accepted submission", async () => {
    const rejected = deferred();
    const accepted = deferred();
    const apply = vi.fn<SpreadsheetAdvancedController["apply"]>()
      .mockReturnValueOnce(rejected.pending)
      .mockReturnValueOnce(accepted.pending);
    const view = (picture: WorkbookImage) => {
      const editor: SpreadsheetAdvancedController = {
        identities: [],
        workbook: { basic: false, sheets: [] },
        objects: { images: [picture], charts: [], pivots: [] },
        protectedRanges: [],
        labels: SPREADSHEET_ADVANCED_LABELS,
        readOnly: false,
        media: {},
        peers: [],
        address: spreadsheetAddress,
        reportError: vi.fn(),
        apply,
      };
      return (
        <SpreadsheetAdvancedContext.Provider value={editor}>
          <SpreadsheetObjectProperties object={picture} />
        </SpreadsheetAdvancedContext.Provider>
      );
    };
    const rendered = render(view(image));
    const trigger = screen.getByRole("button", { name: "Edit object" });
    fireEvent.click(trigger);
    expect(screen.getByRole("spinbutton", { name: "Width" })).toHaveValue(120);
    expect(screen.getByRole("spinbutton", { name: "Height" })).toHaveValue(60);
    fireEvent.click(trigger);
    expect(screen.queryByRole("spinbutton", { name: "Width" })).not.toBeInTheDocument();

    const resized: WorkbookImage = { ...image, width: 145.5, height: 75.25 };
    rendered.rerender(view(resized));
    fireEvent.click(trigger);
    const width = screen.getByRole("spinbutton", { name: "Width" });
    const height = screen.getByRole("spinbutton", { name: "Height" });
    expect(width).toHaveValue(145.5);
    expect(height).toHaveValue(75.25);
    fireEvent.change(width, { target: { value: "152.75" } });
    fireEvent.change(height, { target: { value: "84.5" } });
    const submit = screen.getByRole("button", { name: "Apply" });
    const form = submit.closest("form");
    if (!form) throw new Error("The picture properties form was not rendered");
    const request = {
      operations: [{
        kind: "image_set",
        image: { ...resized, width: 152.75, height: 84.5 },
        requireExisting: true,
      }],
    };

    fireEvent.click(submit);
    expect(apply).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenLastCalledWith(request);
    expect(width).toBeInTheDocument();
    expect(submit).toBeDisabled();
    fireEvent.submit(form);
    expect(apply).toHaveBeenCalledOnce();

    await act(async () => {
      rejected.settle(false);
      await rejected.pending;
    });
    expect(screen.getByRole("spinbutton", { name: "Width" })).toBe(width);
    expect(width).toHaveValue(152.75);
    expect(height).toHaveValue(84.5);
    expect(submit).toBeEnabled();

    fireEvent.click(submit);
    expect(apply).toHaveBeenCalledTimes(2);
    expect(apply).toHaveBeenLastCalledWith(request);
    expect(submit).toBeDisabled();
    expect(width).toBeInTheDocument();
    fireEvent.submit(form);
    expect(apply).toHaveBeenCalledTimes(2);
    await act(async () => {
      accepted.settle(true);
      await accepted.pending;
    });
    expect(screen.queryByRole("spinbutton", { name: "Width" })).not.toBeInTheDocument();
  });
});
