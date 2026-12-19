"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/pin

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const PinIcon = createAnimatedSvgIcon(
  "PinIcon",
  <>
    <motion.path
      d="M12 17v5"
      variants={{
        normal: { y: 0 },
        animate: {
          y: [0, -2, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
      variants={{
        normal: { y: 0 },
        animate: {
          y: [0, -2, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
