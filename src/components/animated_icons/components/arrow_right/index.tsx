"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/arrow-right

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { PATH_VARIANTS, SECONDARY_PATH_VARIANTS } from "./constants";

export const ArrowRightIcon = createAnimatedSvgIcon(
  "ArrowRightIcon",
  <>
    <motion.path d="M5 12h14" variants={PATH_VARIANTS} />
    <motion.path d="m12 5 7 7-7 7" variants={SECONDARY_PATH_VARIANTS} />
  </>,
);
