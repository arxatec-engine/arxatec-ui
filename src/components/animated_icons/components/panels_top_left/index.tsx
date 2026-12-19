"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/panels-top-left

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const PanelsTopLeftIcon = createAnimatedSvgIcon(
  "PanelsTopLeftIcon",
  <>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M3 9h18" />
    <motion.path
      d="M9 21V9"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, 3, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
