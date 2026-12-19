"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/messages-square

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const MessagesSquareIcon = createAnimatedSvgIcon(
  "MessagesSquareIcon",
  <>
    <motion.path
      d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, 2, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
    <motion.path
      d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, -2, 0],
          transition: { duration: 0.42, delay: 0.05, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
