"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/list-checks

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const ListChecksIcon = createAnimatedSvgIcon(
  "ListChecksIcon",
  <>
    <motion.path
      d="m3 17 2 2 4-4"
      variants={{
        normal: { pathLength: 1 },
        animate: {
          pathLength: [1, 0.15, 1],
          transition: { duration: 0.42, delay: 0.12, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="m3 7 2 2 4-4"
      variants={{
        normal: { pathLength: 1 },
        animate: {
          pathLength: [1, 0.15, 1],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M13 6h8"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, -1, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M13 12h8"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, -1, 0],
          transition: { duration: 0.42, delay: 0.06, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M13 18h8"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, -1, 0],
          transition: { duration: 0.42, delay: 0.12, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
