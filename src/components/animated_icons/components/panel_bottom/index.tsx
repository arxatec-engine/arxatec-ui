"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/panel-bottom

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const PanelBottomIcon = createAnimatedSvgIcon(
  "PanelBottomIcon",
  <>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <motion.path
      d="M3 15h18"
      variants={{
        normal: { y: 0 },
        animate: {
          y: [0, -3, 0],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
