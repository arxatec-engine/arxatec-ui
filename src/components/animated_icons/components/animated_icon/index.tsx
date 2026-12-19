"use client";

import { motion } from "motion/react";
import { forwardRef, type ReactNode } from "react";

import type { AnimatedIconHandle } from "../../hooks/use_animated_icon";
import type { AnimatedIconProps } from "../../types";
import { AnimatedIconFrame } from "../animated_icon_frame";

import { ICON_VARIANTS } from "./constants";

interface Props extends AnimatedIconProps {
  children: ReactNode;
}

export const AnimatedIcon = forwardRef<AnimatedIconHandle, Props>(
  ({ children, ...props }, ref) => (
    <AnimatedIconFrame
      {...props}
      iconRef={ref}
      renderGraphic={(controls, size) => (
        <motion.span
          className="inline-flex items-center justify-center [&>svg]:size-full"
          style={{ width: size, height: size }}
          aria-hidden="true"
          animate={controls}
          initial="normal"
          variants={ICON_VARIANTS}
        >
          {children}
        </motion.span>
      )}
    />
  ),
);

AnimatedIcon.displayName = "AnimatedIcon";
