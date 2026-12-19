"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/chevron-right

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { DEFAULT_TRANSITION } from "./constants";

export const ChevronRightIcon = createAnimatedSvgIcon(
  "ChevronRightIcon",
  <>
    <motion.path
      d="m9 18 6-6-6-6"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { x: 0 },
        animate: { x: [0, 2, 0] },
      }}
    />
  </>,
);
