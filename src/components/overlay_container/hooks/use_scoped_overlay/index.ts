import { useContext, useId } from "react";

import { OverlayContainerContext } from "../../context";
import type { OverlayHandlers } from "../../types";

const FOCUSED_OVERLAYS = '[data-overlay-focus="true"] > [data-scoped-overlay]';

const closeWithEscape = new WeakMap<Element, (event: KeyboardEvent) => void>();

/**
 * Keeps a dialog or a sheet inside the container of `OverlayContainerContext`.
 * It is not modal there, so the rest of the page can still be used, and these
 * handlers replace what a modal gives for free.
 */
export const useScopedOverlay = (handlers: OverlayHandlers) => {
  const container = useContext(OverlayContainerContext);
  const backdropId = useId();
  if (!container) return null;

  const page = container.ownerDocument;
  const isUnfocused = () => container.dataset.overlayFocus === "false";

  // A click elsewhere belongs to the page. Only its own backdrop closes it.
  const fromBackdrop =
    <E extends Event>(handler?: (event: E) => void) =>
    (event: E) => {
      if (event.target === page.getElementById(backdropId)) handler?.(event);
      else event.preventDefault();
    };

  return {
    container,
    backdrop: {
      id: backdropId,
      ref: (backdrop: HTMLDivElement | null) => {
        if (!backdrop) return;
        closeWithEscape.set(backdrop, (event) => {
          handlers.onEscapeKeyDown?.(event);
          if (!event.defaultPrevented)
            backdrop.querySelector("button")?.click();
        });
      },
    },
    content: {
      onPointerDownOutside: fromBackdrop(handlers.onPointerDownOutside),
      onInteractOutside: fromBackdrop(handlers.onInteractOutside),
      onEscapeKeyDown: (event: KeyboardEvent) => {
        if (!isUnfocused()) return handlers.onEscapeKeyDown?.(event);

        // Radix gives Escape to the last overlay that opened, even if the
        // person is working in another container.
        const focused = [...page.querySelectorAll(FOCUSED_OVERLAYS)].at(-1);
        if (focused) closeWithEscape.get(focused)?.(event);
        event.preventDefault();
      },
      onOpenAutoFocus: (event: Event) => {
        if (isUnfocused()) event.preventDefault();
        else handlers.onOpenAutoFocus?.(event);
      },
      onCloseAutoFocus: (event: Event) => {
        const isHidden = container.getClientRects().length === 0;
        if (isUnfocused() || isHidden) event.preventDefault();
        else handlers.onCloseAutoFocus?.(event);
      },
    },
  };
};
