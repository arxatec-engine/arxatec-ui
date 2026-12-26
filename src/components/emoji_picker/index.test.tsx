import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScrollArea } from "@/components/scroll_area";
import { EmojiPicker, EmojiPickerContent } from "./index";

const find = (selector: string) =>
  document.querySelector<HTMLElement>(selector);

describe("EmojiPickerContent", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
  });

  it("shares one scrolling element with ScrollArea", () => {
    render(
      <EmojiPicker>
        <ScrollArea viewportAsChild>
          <EmojiPickerContent contentAsChild className="bg-card" />
        </ScrollArea>
      </EmojiPicker>,
    );

    const viewport = find("[frimousse-viewport]");
    const loading = find('[data-slot="emoji-picker-loading"]');
    expect(viewport).toBe(find("[data-radix-scroll-area-viewport]"));
    expect(viewport).toHaveClass("bg-card");
    expect(viewport).toContainElement(loading);
    // The element in between is the one ScrollArea measures.
    expect(loading?.parentElement?.parentElement).toBe(viewport);
  });

  it("draws its content directly by default", () => {
    render(
      <EmojiPicker>
        <EmojiPickerContent />
      </EmojiPicker>,
    );

    const viewport = find("[frimousse-viewport]");
    expect(viewport).toHaveAttribute("data-slot", "emoji-picker-viewport");
    expect(find('[data-slot="emoji-picker-loading"]')?.parentElement).toBe(
      viewport,
    );
  });
});
