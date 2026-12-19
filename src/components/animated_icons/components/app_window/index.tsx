"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/app-window

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const AppWindowIcon = createAnimatedSvgIcon(
  "AppWindowIcon",
  <>
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <motion.path
      d="M10 4v4"
      variants={{
        normal: { pathLength: 1 },
        animate: {
          pathLength: [1, 0.35, 1],
          transition: { duration: 0.42, delay: 0.05, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M2 8h20"
      variants={{
        normal: { pathLength: 1 },
        animate: {
          pathLength: [1, 0.78, 1],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M6 4v4"
      variants={{
        normal: { pathLength: 1 },
        animate: {
          pathLength: [1, 0.35, 1],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
