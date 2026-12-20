"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/layout-grid

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import {
  RECT_1_VARIANTS,
  RECT_2_VARIANTS,
  RECT_3_VARIANTS,
  RECT_4_VARIANTS,
} from "./constants";

export const LayoutGridIcon = createAnimatedSvgIcon(
  "LayoutGridIcon",
  <>
    <motion.rect
      height="7"
      rx="1"
      variants={RECT_1_VARIANTS}
      width="7"
      x="3"
      y="3"
    />
    <motion.rect
      height="7"
      rx="1"
      variants={RECT_2_VARIANTS}
      width="7"
      x="14"
      y="3"
    />
    <motion.rect
      height="7"
      rx="1"
      variants={RECT_3_VARIANTS}
      width="7"
      x="14"
      y="14"
    />
    <motion.rect
      height="7"
      rx="1"
      variants={RECT_4_VARIANTS}
      width="7"
      x="3"
      y="14"
    />
  </>,
);
