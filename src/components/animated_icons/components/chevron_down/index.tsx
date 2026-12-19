"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/chevron-down

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { DEFAULT_TRANSITION } from "./constants";

export const ChevronDownIcon = createAnimatedSvgIcon(
  "ChevronDownIcon",
  <>
    <motion.path
      d="m6 9 6 6 6-6"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { y: 0 },
        animate: { y: [0, 2, 0] },
      }}
    />
  </>,
);
