"use client";

// Adapted from the MIT-licensed Lucide Animated registry.
// https://lucide-animated.com/icons/message-circle

import { createAnimatedSvgIcon } from "../../utilities/create_animated_svg_icon";

import { ICON_VARIANTS } from "./constants";

export const MessageCircleIcon = createAnimatedSvgIcon(
  "MessageCircleIcon",
  <>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
  </>,
  { variants: ICON_VARIANTS },
);
