"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/blocks

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { VARIANTS } from "./constants";

export const BlocksIcon = createAnimatedSvgIcon(
  "BlocksIcon",
  <>
    <path d="M10 21V8a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H3" />
    <motion.path d="M14 3h7v7h-7z" variants={VARIANTS} />
  </>,
);
