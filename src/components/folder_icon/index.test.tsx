import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FOLDER_BACK, FOLDER_BODY, FOLDER_FRONT, FolderIcon } from "./index";

const renderPaths = () => {
  const { container } = render(<FolderIcon />);
  const paths = Array.from(container.querySelectorAll("svg > path"));
  const byShape = (d: string) =>
    paths.find((path) => path.getAttribute("d") === d);

  return {
    body: byShape(FOLDER_BODY),
    back: byShape(FOLDER_BACK),
    front: byShape(FOLDER_FRONT),
    order: paths.map((path) => path.getAttribute("d")),
  };
};

describe("FolderIcon", () => {
  it("should paint the body with the current color so it follows the theme", () => {
    expect(renderPaths().body?.getAttribute("fill")).toBe("currentColor");
  });

  it("should shade the back with black so a white folder still shows its fold", () => {
    const { back } = renderPaths();

    expect(back?.getAttribute("fill")).toBe("#000");
    expect(Number(back?.getAttribute("opacity"))).toBeGreaterThan(0);
  });

  it("should lighten the front with white so a black folder still shows its fold", () => {
    const { front } = renderPaths();

    expect(front?.getAttribute("fill")).toBe("#fff");
    expect(Number(front?.getAttribute("opacity"))).toBeGreaterThan(0);
  });

  it("should draw the body first so the shades sit above it", () => {
    expect(renderPaths().order).toEqual([
      FOLDER_BODY,
      FOLDER_BACK,
      FOLDER_FRONT,
    ]);
  });
});
