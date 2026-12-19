"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/menu

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { LINE_VARIANTS } from "./constants";

export const MenuIcon = createAnimatedSvgIcon(
  "MenuIcon",
  <>
    <motion.line
      custom={1}
      variants={LINE_VARIANTS}
      x1="4"
      x2="20"
      y1="6"
      y2="6"
    />
    <motion.line
      custom={2}
      variants={LINE_VARIANTS}
      x1="4"
      x2="20"
      y1="12"
      y2="12"
    />
    <motion.line
      custom={3}
      variants={LINE_VARIANTS}
      x1="4"
      x2="20"
      y1="18"
      y2="18"
    />
  </>,
);
