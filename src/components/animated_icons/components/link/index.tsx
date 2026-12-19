"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/link

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { PATH_VARIANTS } from "./constants";

export const LinkIcon = createAnimatedSvgIcon(
  "LinkIcon",
  <>
    <motion.path
      d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"
      variants={PATH_VARIANTS}
    />
    <motion.path
      d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
      variants={PATH_VARIANTS}
    />
  </>,
);
