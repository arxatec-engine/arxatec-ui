"use client";

import { useAnimation } from "motion/react";
import type { ForwardedRef, ReactNode } from "react";

import { cn } from "@/utilities/index";

import type { AnimatedIconHandle } from "../../hooks/use_animated_icon";
import { useAnimatedIconHandle } from "../../hooks/use_animated_icon_handle";
import type { AnimatedIconProps } from "../../types";

interface Props extends AnimatedIconProps {
  iconRef: ForwardedRef<AnimatedIconHandle>;
  renderGraphic: (
    controls: ReturnType<typeof useAnimation>,
    size: number,
  ) => ReactNode;
}

export const AnimatedIconFrame = ({
  iconRef,
  renderGraphic,
  size = 28,
  className,
  onMouseEnter,
  onMouseLeave,
  ...props
}: Props) => {
  const controls = useAnimation();
  const hoverHandlers = useAnimatedIconHandle({
    ref: iconRef,
    start: () => controls.start("animate"),
    stop: () => controls.start("normal"),
    onMouseEnter,
    onMouseLeave,
  });

  return (
    <div
      data-slot="animated-icon"
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        className,
      )}
      {...hoverHandlers}
      {...props}
    >
      {renderGraphic(controls, size)}
    </div>
  );
};
