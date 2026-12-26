import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ComponentProps, type ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/dialog";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/sheet";
import { OverlayContainerContext } from "./index";

type ContentProps = Omit<ComponentProps<typeof DialogContent>, "title">;
type OverlayProps = ComponentProps<typeof Dialog> & {
  name: string;
  content?: ContentProps;
};

const overlays = [
  [
    "dialog",
    ({ name, content, ...root }: OverlayProps) => (
      <Dialog {...root}>
        <DialogTrigger>{`Open ${name}`}</DialogTrigger>
        <DialogContent aria-describedby={undefined} {...content}>
          <DialogTitle>{name}</DialogTitle>
        </DialogContent>
      </Dialog>
    ),
  ],
  [
    "sheet",
    ({ name, content, ...root }: OverlayProps) => (
      <Sheet {...root}>
        <SheetTrigger>{`Open ${name}`}</SheetTrigger>
        <SheetContent aria-describedby={undefined} {...content}>
          <SheetTitle>{name}</SheetTitle>
        </SheetContent>
      </Sheet>
    ),
  ],
] as const;

const Pane = ({
  name,
  focused = true,
  children,
}: {
  name: string;
  focused?: boolean;
  children: ReactNode;
}) => {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  return (
    <section>
      <input aria-label={`Field of ${name}`} />
      {container && (
        <OverlayContainerContext.Provider value={container}>
          {children}
        </OverlayContainerContext.Provider>
      )}
      <div
        ref={(node) => {
          // jsdom draws nothing, so a visible container needs a size.
          if (node) node.getClientRects = () => [{}] as unknown as DOMRectList;
          setContainer(node);
        }}
        data-testid={name}
        data-overlay-focus={focused}
      />
    </section>
  );
};

const backdropOf = (name: string) =>
  screen
    .getByTestId(name)
    .querySelector<HTMLElement>(":scope > [data-scoped-overlay]")!;

// Radix starts to listen for clicks outside one tick after opening.
const settle = () => act(() => new Promise((done) => setTimeout(done)));

const pressEscape = () => fireEvent.keyDown(document, { key: "Escape" });

describe.each(overlays)("a %s with a container", (slot, Overlay) => {
  it("is drawn inside and leaves the page usable", () => {
    render(
      <Pane name="left">
        <Overlay name="Case" open />
      </Pane>,
    );

    const overlay = screen.getByRole("dialog", { name: "Case" });
    expect(overlay.parentElement).toBe(screen.getByTestId("left"));
    expect(backdropOf("left")).toHaveAttribute("data-slot", `${slot}-overlay`);
    expect(screen.getByLabelText("Field of left")).toBeVisible();
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(document.body.style.pointerEvents).not.toBe("none");
  });

  it("closes from its own backdrop, not from the page", async () => {
    const onOpenChange = vi.fn();
    render(
      <Pane name="left">
        <Overlay name="Case" open onOpenChange={onOpenChange} />
      </Pane>,
    );
    await settle();

    fireEvent.pointerDown(screen.getByLabelText("Field of left"));
    fireEvent.focusIn(screen.getByLabelText("Field of left"));
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.pointerDown(backdropOf("left"));
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("lets the consumer keep it open from its backdrop", async () => {
    const onOpenChange = vi.fn();
    render(
      <Pane name="left">
        <Overlay
          name="Case"
          open
          onOpenChange={onOpenChange}
          content={{ onPointerDownOutside: (event) => event.preventDefault() }}
        />
      </Pane>,
    );
    await settle();

    fireEvent.pointerDown(backdropOf("left"));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes with Escape", () => {
    const onOpenChange = vi.fn();
    render(
      <Pane name="left">
        <Overlay name="Case" open onOpenChange={onOpenChange} />
      </Pane>,
    );

    pressEscape();
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("gives Escape to the container in use, not to the last one opened", () => {
    const left = vi.fn();
    const right = vi.fn();
    render(
      <>
        <Pane name="left">
          <Overlay name="Case" open onOpenChange={left} />
        </Pane>
        <Pane name="right" focused={false}>
          <Overlay name="Task" open onOpenChange={right} />
        </Pane>
      </>,
    );

    pressEscape();
    expect(left).toHaveBeenCalledExactlyOnceWith(false);
    expect(right).not.toHaveBeenCalled();
  });

  it("respects the Escape handler of the container in use", () => {
    const left = vi.fn();
    render(
      <>
        <Pane name="left">
          <Overlay
            name="Case"
            open
            onOpenChange={left}
            content={{ onEscapeKeyDown: (event) => event.preventDefault() }}
          />
        </Pane>
        <Pane name="right" focused={false}>
          <Overlay name="Task" open />
        </Pane>
      </>,
    );

    pressEscape();
    expect(left).not.toHaveBeenCalled();
  });

  it("does not move the focus from a container that is not in use", async () => {
    const pane = (open: boolean) => (
      <Pane name="right" focused={false}>
        <Overlay name="Task" open={open} />
      </Pane>
    );
    const { rerender } = render(pane(false));
    const field = screen.getByLabelText("Field of right");
    field.focus();

    rerender(pane(true));
    await settle();
    expect(screen.getByRole("dialog", { name: "Task" })).toBeInTheDocument();
    expect(field).toHaveFocus();

    rerender(pane(false));
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(field).toHaveFocus();
  });

  it("takes the focus and returns it in the container in use", async () => {
    render(
      <Pane name="left">
        <Overlay name="Case" />
      </Pane>,
    );
    const trigger = screen.getByRole("button", { name: "Open Case" });
    trigger.focus();
    fireEvent.click(trigger);
    await settle();
    expect(screen.getByRole("dialog")).toContainElement(
      document.activeElement as HTMLElement,
    );

    pressEscape();
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("does not return the focus to a container that is hidden", async () => {
    render(
      <Pane name="left">
        <Overlay name="Case" />
      </Pane>,
    );
    const trigger = screen.getByRole("button", { name: "Open Case" });
    fireEvent.click(trigger);
    await settle();

    screen.getByTestId("left").getClientRects = () =>
      [] as unknown as DOMRectList;
    pressEscape();
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).not.toHaveFocus();
  });

  it("still covers the whole window without a container", () => {
    render(
      <>
        <input aria-label="Field" />
        <Overlay name="Case" open />
      </>,
    );

    expect(screen.getByRole("dialog").parentElement).toBe(document.body);
    expect(document.querySelector("[data-scoped-overlay]")).toBeNull();
    expect(
      document.querySelector(`[data-slot="${slot}-overlay"]`),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(document.body.style.pointerEvents).toBe("none");
  });
});
