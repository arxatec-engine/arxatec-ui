"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/folder

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const AnimatedFolderIcon = createAnimatedSvgIcon(
  "AnimatedFolderIcon",
  <>
    <motion.path
      d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"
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
