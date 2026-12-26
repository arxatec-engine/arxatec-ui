import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CloseLabelProvider } from "@/components/close_label";
import { Dialog, DialogContent, DialogTitle } from "@/components/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/sheet";

const dialog = (
  <Dialog open>
    <DialogContent aria-describedby={undefined}>
      <DialogTitle>Dialog</DialogTitle>
    </DialogContent>
  </Dialog>
);

const sheet = (
  <Sheet open>
    <SheetContent aria-describedby={undefined}>
      <SheetTitle>Sheet</SheetTitle>
    </SheetContent>
  </Sheet>
);

describe("CloseLabelProvider", () => {
  it.each([
    ["dialog", dialog],
    ["sheet", sheet],
  ])("names the close button of a %s with the consumer label", (_, overlay) => {
    render(<CloseLabelProvider label="Cerrar">{overlay}</CloseLabelProvider>);

    expect(screen.getByRole("button")).toHaveAccessibleName("Cerrar");
  });

  it.each([
    ["dialog", dialog],
    ["sheet", sheet],
  ])("keeps the English name of a %s without a provider", (_, overlay) => {
    render(overlay);

    expect(screen.getByRole("button")).toHaveAccessibleName("Close");
  });
});
