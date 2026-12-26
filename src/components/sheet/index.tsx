import * as React from "react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { XIcon } from "lucide-react";

import { cn } from "@/utilities/index";
import { CloseLabelContext } from "../close_label/context";
import { ScopedBackdrop } from "../overlay_container/components";
import { OverlayContainerContext } from "../overlay_container/context";
import { useScopedOverlay } from "../overlay_container/hooks";

function isSonnerInteraction(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(target.closest("[data-sonner-toast], [data-sonner-toaster]"))
  );
}

function Sheet({
  modal,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Root>) {
  const container = React.useContext(OverlayContainerContext);

  return (
    <SheetPrimitive.Root
      data-slot="sheet"
      modal={container ? false : modal}
      {...props}
    />
  );
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  onContextMenu,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50",
        className
      )}
      onContextMenu={(e) => {
        e.stopPropagation();
        onContextMenu?.(e);
      }}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  onContextMenu,
  onPointerDownOutside,
  onInteractOutside,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left";
}) {
  const closeLabel = React.useContext(CloseLabelContext);
  const scope = useScopedOverlay({
    ...props,
    onPointerDownOutside,
    onInteractOutside,
  });

  return (
    <SheetPortal container={scope?.container}>
      {scope ? (
        <ScopedBackdrop data-slot="sheet-overlay" {...scope.backdrop} />
      ) : (
        <SheetOverlay />
      )}
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out fixed z-50 flex max-h-[calc(100%-1rem)] max-w-[calc(100%-1rem)] flex-col gap-4 rounded-md border shadow-lg transition ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500",
          side === "right" &&
            "data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right inset-y-2.5 right-2.5 w-3/4 sm:max-w-sm",
          side === "left" &&
            "data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left inset-y-2.5 left-2.5 w-3/4 sm:max-w-sm",
          side === "top" &&
            "data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top inset-x-2.5 top-2.5 h-auto",
          side === "bottom" &&
            "data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom inset-x-2.5 bottom-2.5 h-auto",
          className
        )}
        onContextMenu={(e) => {
          e.stopPropagation();
          onContextMenu?.(e);
        }}
        onPointerDownOutside={(e) => {
          if (isSonnerInteraction(e.target)) {
            e.preventDefault();
          }
          onPointerDownOutside?.(e);
        }}
        onInteractOutside={(e) => {
          if (isSonnerInteraction(e.target)) {
            e.preventDefault();
          }
          onInteractOutside?.(e);
        }}
        {...props}
        {...scope?.content}
      >
        {children}
        <SheetPrimitive.Close className="ring-offset-background focus:ring-ring data-[state=open]:bg-secondary absolute top-[13px] right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none z-50">
          <XIcon className="size-4" />
          <span className="sr-only">{closeLabel}</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        "flex border-b pb-2 flex-col gap-1.5 px-4 py-2 ",
        className
      )}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4 border-t", className)}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-base font-normal text-foreground", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
