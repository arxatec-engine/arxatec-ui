"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/shrink

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { DEFAULT_TRANSITION } from "./constants";

export const ShrinkIcon = createAnimatedSvgIcon(
  "ShrinkIcon",
  <>
    <motion.path
      d="M9 4.2V9m0 0H4.2M9 9 3 3"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { translateX: "0%", translateY: "0%" },
        animate: { translateX: "1px", translateY: "1px" },
      }}
    />
    <motion.path
      d="M15 4.2V9m0 0h4.8M15 9l6-6"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { translateX: "0%", translateY: "0%" },
        animate: { translateX: "-1px", translateY: "1px" },
      }}
    />
    <motion.path
      d="M9 19.8V15m0 0H4.2M9 15l-6 6"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { translateX: "0%", translateY: "0%" },
        animate: { translateX: "1px", translateY: "-1px" },
      }}
    />
    <motion.path
      d="m15 15 6 6m-6-6v4.8m0-4.8h4.8"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { translateX: "0%", translateY: "0%" },
        animate: { translateX: "-1px", translateY: "-1px" },
      }}
    />
  </>,
);
