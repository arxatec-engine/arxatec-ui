import {
  useImperativeHandle,
  type ForwardedRef,
  type HTMLAttributes,
} from "react";

import type { AnimatedIconHandle } from "../use_animated_icon";

interface Params {
  ref: ForwardedRef<AnimatedIconHandle>;
  start: () => void;
  stop: () => void;
  onMouseEnter?: HTMLAttributes<HTMLDivElement>["onMouseEnter"];
  onMouseLeave?: HTMLAttributes<HTMLDivElement>["onMouseLeave"];
}

type HoverHandlers = Pick<
  HTMLAttributes<HTMLDivElement>,
  "onMouseEnter" | "onMouseLeave"
>;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Un ref permite que el elemento interactivo contenedor controle la animación.
 */
export const useAnimatedIconHandle = ({
  ref,
  start,
  stop,
  onMouseEnter,
  onMouseLeave,
}: Params): HoverHandlers => {
  const startAnimation = () => {
    if (!prefersReducedMotion()) start();
  };
  const stopAnimation = () => {
    if (!prefersReducedMotion()) stop();
  };

  useImperativeHandle(ref, () => ({ startAnimation, stopAnimation }));

  return {
    onMouseEnter: (event) => {
      if (ref) onMouseEnter?.(event);
      else startAnimation();
    },
    onMouseLeave: (event) => {
      if (ref) onMouseLeave?.(event);
      else stopAnimation();
    },
  };
};
