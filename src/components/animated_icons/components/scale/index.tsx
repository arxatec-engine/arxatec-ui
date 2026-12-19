"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/scale

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const ScaleIcon = createAnimatedSvgIcon(
  "ScaleIcon",
  <>
    <motion.path
      d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"
      variants={{
        normal: { y: 0 },
        animate: {
          y: [0, 1.5, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"
      variants={{
        normal: { y: 0 },
        animate: {
          y: [0, -1.5, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <path d="M7 21h10" />
    <path d="M12 3v18" />
    <motion.path
      d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"
      variants={{
        normal: { rotate: 0 },
        animate: {
          rotate: [0, 7, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
