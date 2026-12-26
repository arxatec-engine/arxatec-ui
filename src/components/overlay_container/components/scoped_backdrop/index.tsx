import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Close } from "@radix-ui/react-dialog";

export const ScopedBackdrop = forwardRef<
  HTMLDivElement,
  ComponentPropsWithoutRef<"div">
>((props, ref) => (
  <div
    ref={ref}
    aria-hidden
    data-scoped-overlay=""
    className="absolute inset-0 z-50 bg-black/50"
    onContextMenu={(event) => event.stopPropagation()}
    {...props}
  >
    <Close hidden tabIndex={-1} />
  </div>
));

ScopedBackdrop.displayName = "ScopedBackdrop";
