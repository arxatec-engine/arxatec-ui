import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { ScrollArea } from "./index";

const viewport = () =>
  document.querySelectorAll<HTMLElement>("[data-radix-scroll-area-viewport]");

describe("ScrollArea", () => {
  it("scrolls an element of its own by default", () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <ScrollArea viewportRef={ref}>
        <ul>
          <li>Case</li>
        </ul>
      </ScrollArea>,
    );

    expect(viewport()).toHaveLength(1);
    expect(ref.current).toBe(viewport()[0]);
    expect(ref.current).toContainElement(screen.getByRole("list"));
    expect(ref.current).not.toBe(screen.getByRole("list"));
  });

  it("scrolls the only child itself with viewportAsChild", () => {
    const ref = createRef<HTMLDivElement>();
    const onScroll = vi.fn();
    render(
      <ScrollArea viewportAsChild viewportRef={ref}>
        <ul className="bg-card" onScroll={onScroll}>
          <li>Case</li>
          <li>Task</li>
        </ul>
      </ScrollArea>,
    );

    const list = screen.getByRole("list");
    expect(viewport()).toHaveLength(1);
    expect(viewport()[0]).toBe(list);
    expect(ref.current).toBe(list);
    expect(list).toHaveAttribute("data-slot", "scroll-area-viewport");
    expect(list).toHaveClass("bg-card", "size-full");
    expect(list).toHaveStyle({ overflowY: "scroll" });
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    fireEvent.scroll(list);
    expect(onScroll).toHaveBeenCalledOnce();
  });

  it.each([
    ["text", "Case"],
    ["several elements", [<p key="1">Case</p>, <p key="2">Task</p>]],
  ])("keeps its own element when it receives %s", (_, children) => {
    render(<ScrollArea viewportAsChild>{children}</ScrollArea>);

    expect(viewport()).toHaveLength(1);
    expect(viewport()[0]).toHaveTextContent("Case");
  });
});
