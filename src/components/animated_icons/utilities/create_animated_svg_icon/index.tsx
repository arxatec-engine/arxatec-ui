"use client";

import { motion, type SVGMotionProps } from "motion/react";
import { forwardRef, type ReactNode } from "react";

import { AnimatedIconFrame } from "../../components/animated_icon_frame";
import type { AnimatedIconHandle } from "../../hooks/use_animated_icon";
import type { AnimatedIconProps } from "../../types";

export const createAnimatedSvgIcon = (
  name: string,
  geometry: ReactNode,
  motionProps?: Pick<
    SVGMotionProps<SVGSVGElement>,
    "style" | "transition" | "variants"
  >,
) => {
  const Icon = forwardRef<AnimatedIconHandle, AnimatedIconProps>(
    (props, ref) => (
      <AnimatedIconFrame
        {...props}
        iconRef={ref}
        renderGraphic={(controls, size) => (
          <motion.svg
            {...motionProps}
            animate={controls}
            initial="normal"
            style={{ overflow: "visible", ...motionProps?.style }}
            data-slot="animated-icon-svg"
            aria-hidden="true"
            focusable="false"
            fill="none"
            height={size}
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            viewBox="0 0 24 24"
            width={size}
            xmlns="http://www.w3.org/2000/svg"
          >
            {geometry}
          </motion.svg>
        )}
      />
    ),
  );

  Icon.displayName = name;

  return Icon;
};
