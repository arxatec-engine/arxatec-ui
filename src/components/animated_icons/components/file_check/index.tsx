"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/file-check

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { CHECK_VARIANTS } from "./constants";

export const FileCheckIcon = createAnimatedSvgIcon(
  "FileCheckIcon",
  <>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <motion.path
      d="m9 15 2 2 4-4"
      style={{ transformOrigin: "center" }}
      variants={CHECK_VARIANTS}
    />
  </>,
);
