"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/maximize-2

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { DEFAULT_TRANSITION } from "./constants";

export const Maximize2Icon = createAnimatedSvgIcon(
  "Maximize2Icon",
  <>
    <motion.path
      d="M3 16.2V21m0 0h4.8M3 21l6-6"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { translateX: "0%", translateY: "0%" },
        animate: { translateX: "-2px", translateY: "2px" },
      }}
    />
    <motion.path
      d="M21 7.8V3m0 0h-4.8M21 3l-6 6"
      transition={DEFAULT_TRANSITION}
      variants={{
        normal: { translateX: "0%", translateY: "0%" },
        animate: { translateX: "2px", translateY: "-2px" },
      }}
    />
  </>,
);
