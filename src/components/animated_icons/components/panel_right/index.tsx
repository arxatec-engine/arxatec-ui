"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/panel-right

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const PanelRightIcon = createAnimatedSvgIcon(
  "PanelRightIcon",
  <>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <motion.path
      d="M15 3v18"
      variants={{
        normal: { x: 0 },
        animate: {
          x: [0, -3, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
