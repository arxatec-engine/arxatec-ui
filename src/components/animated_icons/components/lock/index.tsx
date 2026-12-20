"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/lock

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const LockIcon = createAnimatedSvgIcon(
  "LockIcon",
  <>
    <rect height="11" rx="2" ry="2" width="18" x="3" y="11" />
    <motion.path
      d="M7 11V7a5 5 0 0 1 10 0v4"
      transition={{
        duration: 0.3,
        ease: [0.4, 0, 0.2, 1],
      }}
      variants={{
        normal: {
          pathLength: 1,
        },
        animate: {
          pathLength: 0.7,
        },
      }}
    />
  </>,
  {
    transition: {
      duration: 1,
      ease: [0.4, 0, 0.2, 1],
    },
    variants: {
      normal: {
        rotate: 0,
        scale: 1,
      },
      animate: {
        rotate: [-3, 1, -2, 0],
        scale: [0.95, 1.05, 0.98, 1],
      },
    },
  },
);
