"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/users-round

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { PATH_VARIANTS } from "./constants";

export const UsersRoundIcon = createAnimatedSvgIcon(
  "UsersRoundIcon",
  <>
    <path d="M18 21a8 8 0 0 0-16 0" />
    <circle cx="10" cy="8" r="5" />
    <motion.path
      d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3"
      variants={PATH_VARIANTS}
    />
  </>,
);
