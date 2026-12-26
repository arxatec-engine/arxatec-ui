import * as React from "react";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";

import { cn } from "@/utilities/index";

function ScrollArea({
  className,
  children,
  viewportRef,
  horizontal = false,
  viewportAsChild = false,
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.Root> & {
  viewportRef?: React.Ref<HTMLDivElement>;
  horizontal?: boolean;
  /** Scrolls the only child itself instead of an element around it. */
  viewportAsChild?: boolean;
}) {
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  const sentinel = (
    <div ref={sentinelRef} aria-hidden style={{ display: "none" }} />
  );
  const ownViewport =
    viewportAsChild && React.isValidElement<React.PropsWithChildren>(children)
      ? children
      : null;

  React.useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(
    viewportRef,
    () =>
      sentinelRef.current?.closest<HTMLDivElement>(
        '[data-slot="scroll-area-viewport"]',
      ) ?? null,
    [],
  );

  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("relative", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        className="focus-visible:ring-ring/50 size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:outline-1"
        asChild={ownViewport !== null}
      >
        {ownViewport ? (
          React.cloneElement(
            ownViewport,
            undefined,
            sentinel,
            ownViewport.props.children,
          )
        ) : (
          <>
            {sentinel}
            {children}
          </>
        )}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar />
      {horizontal && <ScrollBar orientation="horizontal" />}
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>) {
  return (
    <ScrollAreaPrimitive.ScrollAreaScrollbar
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      className={cn(
        "flex touch-none p-px transition-colors select-none",
        orientation === "vertical" &&
          "h-full w-2.5 border-l border-l-transparent",
        orientation === "horizontal" &&
          "h-2.5 flex-col border-t border-t-transparent",
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.ScrollAreaThumb
        data-slot="scroll-area-thumb"
        className="bg-border relative flex-1 rounded-sm"
      />
    </ScrollAreaPrimitive.ScrollAreaScrollbar>
  );
}

export { ScrollArea, ScrollBar };
