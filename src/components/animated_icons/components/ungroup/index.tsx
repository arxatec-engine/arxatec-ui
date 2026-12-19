"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/ungroup

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const UngroupIcon = createAnimatedSvgIcon(
  "UngroupIcon",
  <>
    <motion.rect
      width="8"
      height="6"
      x="5"
      y="4"
      rx="1"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, -2, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.rect
      width="8"
      height="6"
      x="11"
      y="14"
      rx="1"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, 2, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
