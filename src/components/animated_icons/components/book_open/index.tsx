"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/book-open

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const BookOpenIcon = createAnimatedSvgIcon(
  "BookOpenIcon",
  <>
    <path d="M12 7v14" />
    <motion.path
      d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"
      variants={{
        normal: { scaleX: 1 },
        animate: {
          scaleX: [1, 0.88, 1],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
