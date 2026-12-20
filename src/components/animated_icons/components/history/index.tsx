"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/history

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import {
  ARROW_TRANSITION,
  ARROW_VARIANTS,
  HAND_TRANSITION,
  HAND_VARIANTS,
  MINUTE_HAND_TRANSITION,
  MINUTE_HAND_VARIANTS,
} from "./constants";

export const HistoryIcon = createAnimatedSvgIcon(
  "HistoryIcon",
  <>
    <motion.g transition={ARROW_TRANSITION} variants={ARROW_VARIANTS}>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </motion.g>
    <motion.line
      transition={HAND_TRANSITION}
      variants={HAND_VARIANTS}
      x1="12"
      x2="12"
      y1="12"
      y2="7"
    />
    <motion.line
      transition={MINUTE_HAND_TRANSITION}
      variants={MINUTE_HAND_VARIANTS}
      x1="12"
      x2="16"
      y1="12"
      y2="14"
    />
  </>,
);
