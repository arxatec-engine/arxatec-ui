import type { ComponentProps } from "react";
import type { Content } from "@radix-ui/react-dialog";

export type OverlayHandlers = Pick<
  ComponentProps<typeof Content>,
  | "onPointerDownOutside"
  | "onInteractOutside"
  | "onEscapeKeyDown"
  | "onOpenAutoFocus"
  | "onCloseAutoFocus"
>;
