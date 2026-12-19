"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/pin-off

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const PinOffIcon = createAnimatedSvgIcon(
  "PinOffIcon",
  <>
    <path d="M12 17v5" />
    <path d="M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89" />
    <motion.path
      d="m2 2 20 20"
      variants={{
        normal: { pathLength: 1 },
        animate: {
          pathLength: [1, 0.65, 1],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11" />
  </>,
);
