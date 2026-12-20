"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/message-square-more

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { DOT_VARIANTS } from "./constants";

export const MessageSquareMoreIcon = createAnimatedSvgIcon(
  "MessageSquareMoreIcon",
  <>
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    <motion.path custom={0} d="M8 10h.01" variants={DOT_VARIANTS} />
    <motion.path custom={1} d="M12 10h.01" variants={DOT_VARIANTS} />
    <motion.path custom={2} d="M16 10h.01" variants={DOT_VARIANTS} />
  </>,
);
