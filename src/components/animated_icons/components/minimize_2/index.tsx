"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/minimize-2

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const Minimize2Icon = createAnimatedSvgIcon(
  "Minimize2Icon",
  <>
    <motion.path
      d="m14 10 7-7"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, -1.6, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M20 10h-6V4"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, -1.6, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="m3 21 7-7"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, 1.6, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M4 14h6v6"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, 1.6, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
