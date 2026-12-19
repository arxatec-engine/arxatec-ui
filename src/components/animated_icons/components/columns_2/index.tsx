"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/columns-2

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const Columns2Icon = createAnimatedSvgIcon(
  "Columns2Icon",
  <>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <motion.path
      d="M12 3v18"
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
