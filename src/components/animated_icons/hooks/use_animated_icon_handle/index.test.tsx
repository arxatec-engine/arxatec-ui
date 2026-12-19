import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { createRef, type RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AnimatedIconHandle } from "../use_animated_icon";
import { useAnimatedIconHandle } from "./index";

const renderIcon = (
  ref: RefObject<AnimatedIconHandle | null> | null = null,
) => {
  const start = vi.fn();
  const stop = vi.fn();
  const onMouseEnter = vi.fn();
  const { result } = renderHook(() =>
    useAnimatedIconHandle({ ref, start, stop, onMouseEnter }),
  );

  render(<div role="img" aria-label="Icon" {...result.current} />);

  return {
    icon: screen.getByRole("img", { name: "Icon" }),
    start,
    stop,
    onMouseEnter,
  };
};

afterEach(() => vi.unstubAllGlobals());

describe("useAnimatedIconHandle", () => {
  it("should play and reset when the pointer enters and leaves a standalone icon", () => {
    const { icon, start, stop } = renderIcon();

    fireEvent.mouseEnter(icon);
    fireEvent.mouseLeave(icon);

    expect(start).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("should delegate playback to the holder of the ref and forward pointer events", () => {
    const ref = createRef<AnimatedIconHandle>();
    const { icon, start, stop, onMouseEnter } = renderIcon(ref);

    fireEvent.mouseEnter(icon);
    expect(onMouseEnter).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();

    ref.current?.startAnimation();
    ref.current?.stopAnimation();

    expect(start).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("should read the current reduced-motion preference for imperative playback", () => {
    let reducedMotion = true;
    vi.stubGlobal("matchMedia", () => ({ matches: reducedMotion }));
    const ref = createRef<AnimatedIconHandle>();
    const { start, stop } = renderIcon(ref);

    ref.current?.startAnimation();
    ref.current?.stopAnimation();
    expect(start).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();

    reducedMotion = false;
    ref.current?.startAnimation();
    expect(start).toHaveBeenCalledOnce();
  });
});
