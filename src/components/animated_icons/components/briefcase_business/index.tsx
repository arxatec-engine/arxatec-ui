"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/briefcase-business

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { SWAY_VARIANTS } from "./constants";

export const BriefcaseBusinessIcon = createAnimatedSvgIcon(
  "BriefcaseBusinessIcon",
  <>
    <path d="M12 12h.01" />
    <path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
    <path d="M22 13a18.15 18.15 0 0 1-20 0" />
    <rect height="14" rx="2" width="20" x="2" y="6" />
  </>,
  { style: { transformOrigin: "12px 4px" }, variants: SWAY_VARIANTS },
);
