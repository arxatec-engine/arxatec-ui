"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/x

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { PATH_VARIANTS } from "./constants";

export const XIcon = createAnimatedSvgIcon(
  "XIcon",
  <>
    <motion.path d="M18 6 6 18" variants={PATH_VARIANTS} />
    <motion.path
      d="m6 6 12 12"
      transition={{ delay: 0.2 }}
      variants={PATH_VARIANTS}
    />
  </>,
);
