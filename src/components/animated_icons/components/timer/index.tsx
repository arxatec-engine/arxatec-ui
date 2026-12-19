"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/timer

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { HAND_VARIANTS, BUTTON_VARIANTS } from "./constants";

export const TimerIcon = createAnimatedSvgIcon(
  "TimerIcon",
  <>
    <motion.line variants={BUTTON_VARIANTS} x1="10" x2="14" y1="2" y2="2" />
    <motion.line variants={HAND_VARIANTS} x1="12" x2="15" y1="14" y2="11" />
    <circle cx="12" cy="14" r="8" />
  </>,
);
