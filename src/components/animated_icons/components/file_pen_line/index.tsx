"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/file-pen-line

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { PEN_VARIANTS } from "./constants";

export const FilePenLineIcon = createAnimatedSvgIcon(
  "FilePenLineIcon",
  <>
    <path d="m18 5-2.414-2.414A2 2 0 0 0 14.172 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2" />
    <motion.path
      d="M21.378 12.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"
      variants={PEN_VARIANTS}
    />
    <motion.path
      d="M8 18h1"
      transition={{ duration: 0.5 }}
      variants={{
        normal: { d: "M8 18h1" },
        animate: { d: "M8 18h5" },
      }}
    />
  </>,
);
