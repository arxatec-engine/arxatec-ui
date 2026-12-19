"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/arrow-left

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { PATH_VARIANTS, SECOND_PATH_VARIANTS } from "./constants";

export const ArrowLeftIcon = createAnimatedSvgIcon(
  "ArrowLeftIcon",
  <>
    <motion.path d="m12 19-7-7 7-7" variants={PATH_VARIANTS} />
    <motion.path d="M19 12H5" variants={SECOND_PATH_VARIANTS} />
  </>,
);
