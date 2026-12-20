"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/book-text

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const BookTextIcon = createAnimatedSvgIcon(
  "BookTextIcon",
  <>
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    <path d="M8 11h8" />
    <path d="M8 7h6" />
  </>,
  {
    variants: {
      animate: {
        scale: [1, 1.04, 1],
        rotate: [0, -8, 8, -8, 0],
        y: [0, -2, 0],
        transition: {
          duration: 0.6,
          ease: "easeInOut",
          times: [0, 0.2, 0.5, 0.8, 1],
        },
      },
      normal: {
        scale: 1,
        rotate: 0,
        y: 0,
      },
    },
  },
);
