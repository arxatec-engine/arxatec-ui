"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/folder-plus

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { PATH_VARIANTS } from "./constants";

export const FolderPlusIcon = createAnimatedSvgIcon(
  "FolderPlusIcon",
  <>
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    <motion.path custom={1} d="M12 10v6" variants={PATH_VARIANTS} />
    <motion.path custom={0} d="M9 13h6" variants={PATH_VARIANTS} />
  </>,
);
