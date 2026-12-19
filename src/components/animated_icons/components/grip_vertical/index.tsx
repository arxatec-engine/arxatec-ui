"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/grip-vertical

import { motion } from "motion/react";

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { CIRCLES, VARIANTS } from "./constants";

export const GripVerticalIcon = createAnimatedSvgIcon(
  "GripVerticalIcon",
  <>
    {CIRCLES.map((circle, index) => (
      <motion.circle
        custom={{ index }}
        cx={circle.cx}
        cy={circle.cy}
        key={`${circle.cx}-${circle.cy}`}
        r="1"
        variants={VARIANTS}
      />
    ))}
  </>,
);
