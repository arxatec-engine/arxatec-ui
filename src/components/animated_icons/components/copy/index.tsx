"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/copy

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { DEFAULT_TRANSITION } from "./constants";

export const CopyIcon = createAnimatedSvgIcon(
  "CopyIcon",
  <>
    <motion.rect
      height="14"
      rx="2"
      ry="2"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { translateY: 0, translateX: 0 },
        animate: { translateY: -3, translateX: -3 },
      }}
      width="14"
      x="8"
      y="8"
    />
    <motion.path
      d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { x: 0, y: 0 },
        animate: { x: 3, y: 3 },
      }}
    />
  </>,
);
