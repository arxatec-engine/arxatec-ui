import type { Variants } from "motion/react";

export const LINE_VARIANTS: Variants = {
  normal: { pathLength: 1, opacity: 1 },
  animate: (lineIndex: number) => ({
    pathLength: [1, 0, 0, 1],
    opacity: [1, 0, 0, 1],
    transition: {
      delay: lineIndex * 0.1,
      duration: 0.8,
      times: [0, 0.375, 0.625, 1],
    },
  }),
};
