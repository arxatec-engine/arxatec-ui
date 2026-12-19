"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/plus

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const PlusIcon = createAnimatedSvgIcon(
  "PlusIcon",
  <>
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </>,
  {
    transition: { type: "spring", stiffness: 100, damping: 15 },
    variants: {
      normal: {
        rotate: 0,
      },
      animate: {
        rotate: 180,
      },
    },
  },
);
