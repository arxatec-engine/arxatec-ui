import { useCallback, useRef, type FocusEvent } from "react";

export interface AnimatedIconHandle {
  startAnimation: () => void;
  stopAnimation: () => void;
}

export const useAnimatedIcon = () => {
  const iconRef = useRef<AnimatedIconHandle>(null);

  const startAnimation = useCallback(() => {
    iconRef.current?.startAnimation?.();
  }, []);

  const stopAnimation = useCallback(() => {
    iconRef.current?.stopAnimation?.();
  }, []);

  const handleFocus = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      if (
        event.target === event.currentTarget &&
        event.currentTarget.matches(":focus-visible")
      ) {
        startAnimation();
      }
    },
    [startAnimation],
  );

  const handleBlur = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      if (event.target === event.currentTarget) stopAnimation();
    },
    [stopAnimation],
  );

  return {
    iconRef,
    onMouseEnter: startAnimation,
    onMouseLeave: stopAnimation,
    onFocus: handleFocus,
    onBlur: handleBlur,
  };
};
