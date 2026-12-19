"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/pencil

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const PencilIcon = createAnimatedSvgIcon(
  "PencilIcon",
  <>
    <motion.path
      d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
      variants={{
        normal: { x: 0, y: 0 },
        animate: {
          x: [0, -2, 0],
          y: [0, 2, 0],
          transition: { duration: 0.4, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="m15 5 4 4"
      variants={{
        normal: { x: 0, y: 0 },
        animate: {
          x: [0, -2, 0],
          y: [0, 2, 0],
          transition: { duration: 0.4, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
