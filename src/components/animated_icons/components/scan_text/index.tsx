"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/scan-text

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { LINE_VARIANTS } from "./constants";

export const ScanTextIcon = createAnimatedSvgIcon(
  "ScanTextIcon",
  <>
    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
    <motion.path custom={0} d="M7 8h8" variants={LINE_VARIANTS} />
    <motion.path custom={1} d="M7 12h10" variants={LINE_VARIANTS} />
    <motion.path custom={2} d="M7 16h6" variants={LINE_VARIANTS} />
  </>,
);
