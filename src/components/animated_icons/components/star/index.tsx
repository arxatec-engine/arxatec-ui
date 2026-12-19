"use client";

// Lucide glyph with an Arxatec animation.
// https://lucide.dev/icons/star

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

export const StarIcon = createAnimatedSvgIcon(
  "StarIcon",
  <>
    <motion.path
      d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"
      variants={{
        normal: { scale: 1 },
        animate: {
          scale: [1, 1.16, 1],
          transition: { duration: 0.42, delay: 0, ease: "easeInOut" },
        },
      }}
    />
  </>,
);
