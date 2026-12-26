import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { XIcon } from "lucide-react";
import { cn } from "@/utilities/index";

import { CloseLabelContext } from "../../../close_label/context";
import { ScopedBackdrop } from "../../../overlay_container/components";
import { useScopedOverlay } from "../../../overlay_container/hooks";
import { DialogOverlay } from "../dialog_overlay";
import { DialogPortal } from "../dialog_portal";

const DialogContent = ({
  className,
  children,
  showCloseButton = true,
  onContextMenu,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean;
}) => {
  const closeLabel = React.useContext(CloseLabelContext);
  const scope = useScopedOverlay(props);

  return (
    <DialogPortal data-slot="dialog-portal" container={scope?.container}>
      {scope ? (
        <ScopedBackdrop data-slot="dialog-overlay" {...scope.backdrop} />
      ) : (
        <DialogOverlay />
      )}
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          "bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-md border p-4 shadow-lg duration-200 sm:max-w-md",
          className,
        )}
        onContextMenu={(e) => {
          e.stopPropagation();
          onContextMenu?.(e);
        }}
        {...props}
        {...scope?.content}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="ring-offset-background focus:ring-ring data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
};

export { DialogContent };
