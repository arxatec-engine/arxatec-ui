"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/bell

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { SVG_VARIANTS } from "./constants";

export const BellIcon = createAnimatedSvgIcon(
  "BellIcon",
  <>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </>,
  {
    transition: {
      duration: 0.5,
      ease: "easeInOut",
    },
    variants: SVG_VARIANTS,
  },
);
