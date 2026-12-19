import type { Variants } from "motion/react";

export const ICON_VARIANTS: Variants = {
  normal: { rotate: 0, scale: 1 },
  animate: {
    rotate: [0, -8, 5, 0],
    scale: [1, 1.13, 1.06, 1],
    transition: { duration: 0.42, ease: "easeOut" },
  },
};
