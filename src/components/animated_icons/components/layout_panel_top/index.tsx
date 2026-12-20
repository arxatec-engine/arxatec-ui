"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/layout-panel-top

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const LayoutPanelTopIcon = createAnimatedSvgIcon(
  "LayoutPanelTopIcon",
  <>
    <motion.rect
      height="7"
      rx="1"
      variants={{
        normal: { opacity: 1, translateY: 0 },
        animate: {
          opacity: [0, 1],
          translateY: [-5, 0],
          transition: {
            opacity: { duration: 0.5, times: [0.2, 1] },
            duration: 0.5,
          },
        },
      }}
      width="18"
      x="3"
      y="3"
    />
    <motion.rect
      height="7"
      rx="1"
      variants={{
        normal: { opacity: 1, translateX: 0 },
        animate: {
          opacity: [0, 1],
          translateX: [-10, 0],
          transition: {
            opacity: { duration: 0.7, times: [0.5, 1] },
            translateX: { delay: 0.3 },
            duration: 0.5,
          },
        },
      }}
      width="7"
      x="3"
      y="14"
    />
    <motion.rect
      height="7"
      rx="1"
      variants={{
        normal: { opacity: 1, translateX: 0 },
        animate: {
          opacity: [0, 1],
          translateX: [10, 0],
          transition: {
            opacity: { duration: 0.8, times: [0.5, 1] },
            translateX: { delay: 0.4 },
            duration: 0.5,
          },
        },
      }}
      width="7"
      x="14"
      y="14"
    />
  </>,
);
