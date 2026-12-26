import { afterEach, describe, expect, it, vi } from "vitest";
import { getCroppedImg } from "@/utilities/image";

describe("getCroppedImg", () => {
  afterEach(() => vi.restoreAllMocks());

  it("fills the canvas with white before drawing, so transparency does not turn black", () => {
    const steps: string[] = [];
    const context = {
      fillStyle: "",
      fillRect: vi.fn((x: number, y: number, width: number, height: number) => {
        steps.push(`fill ${context.fillStyle} ${x},${y} ${width}x${height}`);
      }),
      drawImage: vi.fn(() => steps.push("draw")),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    const image = {
      width: 100,
      height: 100,
      naturalWidth: 200,
      naturalHeight: 200,
    } as HTMLImageElement;

    getCroppedImg(image, { unit: "px", x: 0, y: 0, width: 50, height: 40 });

    expect(steps).toEqual(["fill #fff 0,0 50x40", "draw"]);
  });
});
